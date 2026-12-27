"""Tests for build_lantern.py, written from the "lantern mesh" paragraph of
docs/adr/landing-and-waitlist.md section 11. Run: python3 -m unittest -v
from this directory.
"""
import json
import math
import os
import struct
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_lantern  # noqa: E402

PARTS = {"paper": "paper", "cap_top": "cap", "cap_bottom": "cap", "loop": "loop"}


def parse(glb):
    magic, version, length = struct.unpack_from("<4sII", glb, 0)
    assert magic == b"glTF" and version == 2 and length == len(glb)
    off = 12
    chunks = []
    while off < length:
        clen, ctype = struct.unpack_from("<I4s", glb, off)
        chunks.append((ctype, glb[off + 8: off + 8 + clen], clen))
        off += 8 + clen
    return chunks


class Mesh:
    """Reads one named part's accessors out of the GLB."""

    def __init__(self, doc, binary, name):
        node = next(n for n in doc["nodes"] if n.get("name") == name)
        prim = doc["meshes"][node["mesh"]]["primitives"][0]
        self.material = doc["materials"][prim["material"]]["name"]
        self.pos = self._read(doc, binary, prim["attributes"]["POSITION"], "f", 3)
        self.nor = self._read(doc, binary, prim["attributes"]["NORMAL"], "f", 3)
        self.uv = self._read(doc, binary, prim["attributes"]["TEXCOORD_0"], "f", 2)
        idx = doc["accessors"][prim["indices"]]
        code = {5123: "H", 5125: "I"}[idx["componentType"]]
        self.idx = [t[0] for t in self._read(doc, binary, prim["indices"], code, 1)]

    @staticmethod
    def _read(doc, binary, ai, code, n):
        acc = doc["accessors"][ai]
        view = doc["bufferViews"][acc["bufferView"]]
        base = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
        size = struct.calcsize(code)
        out = []
        for i in range(acc["count"]):
            out.append(struct.unpack_from("<" + code * n, binary, base + i * size * n))
        return out

    def triangles(self):
        return [tuple(self.idx[i:i + 3]) for i in range(0, len(self.idx), 3)]


class LanternGlbTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.glb = build_lantern.build()
        chunks = parse(cls.glb)
        cls.chunks = chunks
        cls.doc = json.loads(chunks[0][1].decode("utf-8"))
        cls.binary = chunks[1][1]
        cls.parts = {n: Mesh(cls.doc, cls.binary, n) for n in PARTS}

    def test_header_and_chunks(self):
        self.assertEqual([c[0] for c in self.chunks], [b"JSON", b"BIN\x00"])
        for _, _, clen in self.chunks:
            self.assertEqual(clen % 4, 0)
        self.assertEqual(self.doc["asset"]["version"], "2.0")
        self.assertEqual(self.doc["buffers"][0]["byteLength"], len(self.binary))

    def test_named_parts_with_their_own_materials(self):
        names = {n.get("name") for n in self.doc["nodes"]}
        self.assertTrue(set(PARTS) <= names)
        for name, material in PARTS.items():
            self.assertEqual(self.parts[name].material, material)
        # paper, cap and loop are three distinct materials, so three texture sets
        self.assertEqual({m["name"] for m in self.doc["materials"]},
                         {"paper", "cap", "loop"})

    def test_every_vertex_has_unit_normal_and_uv_in_range(self):
        for name, m in self.parts.items():
            self.assertEqual(len(m.pos), len(m.nor), name)
            self.assertEqual(len(m.pos), len(m.uv), name)
            for n in m.nor:
                self.assertAlmostEqual(math.sqrt(sum(c * c for c in n)), 1.0, 4, name)
            for u, v in m.uv:
                self.assertTrue(0.0 <= u <= 1.0 and 0.0 <= v <= 1.0, (name, u, v))

    def test_indices_in_range_and_winding_matches_normals(self):
        for name, m in self.parts.items():
            self.assertTrue(all(0 <= i < len(m.pos) for i in m.idx), name)
            bad = 0
            for a, b, c in m.triangles():
                pa, pb, pc = m.pos[a], m.pos[b], m.pos[c]
                e1 = [pb[i] - pa[i] for i in range(3)]
                e2 = [pc[i] - pa[i] for i in range(3)]
                fn = (e1[1] * e2[2] - e1[2] * e2[1],
                      e1[2] * e2[0] - e1[0] * e2[2],
                      e1[0] * e2[1] - e1[1] * e2[0])
                avg = [sum(m.nor[k][i] for k in (a, b, c)) for i in range(3)]
                if sum(f * g for f, g in zip(fn, avg)) < 0:
                    bad += 1
            self.assertEqual(bad, 0, name + " has triangles wound against their normals")

    def test_paper_uvs_do_not_overlap(self):
        # The paper's UV grid covers the tile exactly once: the triangle areas
        # sum to 1, all with the same orientation. Any overlap would push the
        # sum above 1 or flip an orientation.
        m = self.parts["paper"]
        total = 0.0
        signs = set()
        for a, b, c in m.triangles():
            ua, ub, uc = m.uv[a], m.uv[b], m.uv[c]
            area = ((ub[0] - ua[0]) * (uc[1] - ua[1])
                    - (uc[0] - ua[0]) * (ub[1] - ua[1])) / 2.0
            total += abs(area)
            signs.add(area > 0)
        self.assertEqual(len(signs), 1)
        self.assertAlmostEqual(total, 1.0, 3)

    def test_cap_uvs_do_not_overlap_each_other(self):
        # Both caps share one texture set, so together their UV triangles must
        # cover distinct ground: the summed areas equal the area of the union.
        # Checked on a 256 x 256 raster of the tile.
        n = 256
        seen = {}
        for name in ("cap_top", "cap_bottom"):
            m = self.parts[name]
            for a, b, c in m.triangles():
                pts = [m.uv[a], m.uv[b], m.uv[c]]
                xs = [p[0] for p in pts]
                ys = [p[1] for p in pts]
                for ix in range(int(min(xs) * n), int(max(xs) * n) + 1):
                    for iy in range(int(min(ys) * n), int(max(ys) * n) + 1):
                        px, py = (ix + 0.5) / n, (iy + 0.5) / n
                        d = []
                        for k in range(3):
                            x1, y1 = pts[k]
                            x2, y2 = pts[(k + 1) % 3]
                            d.append((x2 - x1) * (py - y1) - (y2 - y1) * (px - x1))
                        inside = all(v > 1e-9 for v in d) or all(v < -1e-9 for v in d)
                        if inside:
                            seen.setdefault((ix, iy), set()).add(name)
        self.assertGreater(len(seen), 1000)
        self.assertTrue(all(len(v) == 1 for v in seen.values()))

    def test_triangle_budget(self):
        tris = sum(len(m.idx) // 3 for m in self.parts.values())
        self.assertGreaterEqual(tris, 20000)
        self.assertLessEqual(tris, 60000)

    def test_bounds_match_stated_proportions(self):
        allpos = [p for m in self.parts.values() for p in m.pos]
        xs, ys, zs = zip(*allpos)
        # widest point is a rib at about 1.001 (1.0 sphere + 0.004 rib, less the drop of
        # the sphere between the equator and the rib)
        self.assertAlmostEqual(max(xs), 1.001, delta=0.001)
        self.assertAlmostEqual(min(xs), -1.001, delta=0.001)
        self.assertAlmostEqual(max(zs), 1.001, delta=0.001)
        self.assertAlmostEqual(min(ys), -1.045, delta=0.001)     # bottom ring's lip
        self.assertAlmostEqual(max(ys), 1.24, delta=0.001)       # loop crown

    def test_caps_and_loop_placement(self):
        radius = lambda p: math.hypot(p[0], p[2])
        for name, outer, low, high in (("cap_top", 0.375, 0.915, 1.065), ("cap_bottom", 0.355, -1.045, -0.925)):
            pos = self.parts[name].pos
            self.assertAlmostEqual(min(p[1] for p in pos), low, 4, name)
            self.assertAlmostEqual(max(p[1] for p in pos), high, 4, name)
            self.assertAlmostEqual(max(map(radius, pos)), outer, 4, name)
            self.assertAlmostEqual(min(map(radius, pos)), outer - 0.04, 4, name)   # open: no disc closes it
            # the wall covers the paper's cut edge, radius sqrt(1 - 0.94^2) at Y 0.94
            edge = math.sqrt(1 - build_lantern.CUT_Y ** 2) - build_lantern.SAG
            self.assertTrue(outer - 0.04 < edge < outer, name)
        loop = self.parts["loop"].pos
        self.assertTrue(all(abs(p[2]) <= 0.0121 for p in loop))  # stands in XY

    def test_rings_are_straight(self):
        """No flare: the wall keeps one outer radius up to the lip."""
        for name, outer, low, high in (("cap_top", 0.375, 0.915, 1.051), ("cap_bottom", 0.355, -1.031, -0.925)):
            wall = [math.hypot(p[0], p[2]) for p in self.parts[name].pos if low <= p[1] <= high + 1e-6]
            self.assertTrue(all(abs(r - outer) < 1e-4 or abs(r - (outer - 0.04)) < 1e-4 for r in wall), name)

    def test_ring_normals_face_out_of_the_wall(self):
        """The outer wall faces away from the axis, the inner wall toward it."""
        for name, outer in (("cap_top", 0.375), ("cap_bottom", 0.355)):
            part = self.parts[name]
            sides = set()
            for p, n in zip(part.pos, part.nor):
                if abs(n[1]) < 0.1:
                    away = n[0] * p[0] + n[2] * p[2] > 0
                    self.assertEqual(away, math.hypot(p[0], p[2]) > outer - 0.02, name)
                    sides.add(away)
            self.assertEqual(sides, {True, False}, name)

    def test_loop_stands_on_a_crossbar(self):
        loop = self.parts["loop"].pos
        bar = [p for p in loop if abs(p[0]) > 0.3]
        self.assertTrue(bar)
        self.assertAlmostEqual(max(p[0] for p in bar), 0.36, 4)      # ends inside the ring's wall
        self.assertAlmostEqual(min(p[0] for p in bar), -0.36, 4)
        self.assertAlmostEqual(max(p[1] for p in bar), 1.057, 4)     # its top meets the loop's foot at 1.056
        self.assertLess(max(p[1] for p in bar), 1.065)               # below the rim

    def test_paper_sags_between_ribs(self):
        # The widest radius at a rib exceeds the radius at mid-panel by about
        # rib height + sag = 0.008 near the equator: a smooth outline, not pleats.
        pos = self.parts["paper"].pos
        near_eq = [p for p in pos if abs(p[1]) < 0.02]
        radii = [math.hypot(p[0], p[2]) for p in near_eq]
        self.assertAlmostEqual(min(radii), 0.996, delta=0.001)  # mid-panel: 1 - 0.004

    def test_rib_and_seam_positions_for_the_painter(self):
        v = build_lantern.rib_v_positions()
        self.assertEqual(len(v), build_lantern.RIBS)
        self.assertEqual(v, sorted(v))
        self.assertAlmostEqual(v[0] + v[-1], 1.0, 4)   # symmetric about the equator
        self.assertEqual(build_lantern.PANELS, 8)

    def test_outline_is_smooth(self):
        """Every point's radius stays within 1% of the sphere's, so no pleats show in the silhouette."""
        for x, y, z in self.parts["paper"].pos:
            self.assertAlmostEqual(math.hypot(x, z), math.sqrt(max(1 - y * y, 0)), delta=0.01)

    def test_rebuild_is_byte_identical(self):
        self.assertEqual(build_lantern.build(), build_lantern.build())

    def test_committed_file_matches_a_rebuild(self):
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "lantern.glb")
        with open(path, "rb") as f:
            self.assertEqual(f.read(), build_lantern.build())


if __name__ == "__main__":
    unittest.main()
