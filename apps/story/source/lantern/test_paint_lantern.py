"""Tests for paint_lantern.py, from docs/adr/landing-and-waitlist.md, "The painted lantern (#914)".

    python3 -m unittest test_paint_lantern

Standard library only. The script runs twice in a temporary folder (about 20 seconds each), so the tests
share the two runs. They need texturecraft-cli 0.6.1 and materialcraft-cli 0.4.1 on PATH.
"""
import json
import shutil
import struct
import subprocess
import sys
import tempfile
import zlib
import unittest
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build_lantern  # noqa: E402

SCRIPT = HERE / "paint_lantern.py"

SETS = ("paper", "cap", "loop")
SIZE = {"paper": 2048, "cap": 2048, "loop": 512}
SET_MAPS = ("BaseColor", "Normal", "OcclusionRoughnessMetallic")
MESH_MAPS = ("ambientOcclusion", "curvature", "thickness")
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"


def png_size(data):
    """Width and height from a PNG's IHDR chunk. None when it is not a PNG."""
    if data[:8] != PNG_MAGIC or data[12:16] != b"IHDR":
        return None
    return struct.unpack(">II", data[16:24])


def read_glb(path):
    data = Path(path).read_bytes()
    magic, version, length = struct.unpack("<4sII", data[:12])
    assert magic == b"glTF" and version == 2 and length == len(data), "not a whole glTF 2.0 binary"
    chunks, pos = {}, 12
    while pos < length:
        n, kind = struct.unpack("<I4s", data[pos:pos + 8])
        chunks[kind] = data[pos + 8:pos + 8 + n]
        pos += 8 + n
    return json.loads(chunks[b"JSON"]), chunks.get(b"BIN\x00", b"")


class PaintLantern(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        for tool in ("texturecraft-cli", "materialcraft-cli"):
            if shutil.which(tool) is None:
                raise unittest.SkipTest(f"{tool} is not on PATH")
        cls.tmp = Path(tempfile.mkdtemp(prefix="paint_lantern_test_"))
        cls.runs = []
        for n in (1, 2):
            out = cls.tmp / f"run{n}"
            r = subprocess.run([sys.executable, str(SCRIPT), "--out", str(out)], capture_output=True, text=True)
            if r.returncode != 0:
                raise AssertionError(f"paint_lantern.py failed: {r.stderr or r.stdout}")
            cls.runs.append(out)
        cls.out = cls.runs[0]
        cls.gltf, cls.bin = read_glb(cls.out / "lantern_painted.glb")

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    # ---- the glb

    def image_bytes(self, i):
        img = self.gltf["images"][i]
        if "bufferView" in img:
            bv = self.gltf["bufferViews"][img["bufferView"]]
            off = bv.get("byteOffset", 0)
            self.assertLessEqual(off + bv["byteLength"], len(self.bin), "a texture runs past the BIN chunk")
            return self.bin[off:off + bv["byteLength"]]
        path = self.out / img["uri"]
        self.assertTrue(path.is_file(), f"texture {img['uri']} is referenced and missing")
        return path.read_bytes()

    def texture_image(self, tex_ref):
        return self.gltf["textures"][tex_ref["index"]]["source"]

    def test_glb_is_gltf_2(self):
        self.assertEqual(self.gltf["asset"]["version"], "2.0")
        self.assertTrue(self.gltf["meshes"])
        self.assertGreater(len(self.bin), 0)

    def test_mesh_is_the_one_from_build_lantern(self):
        """Painting must not change the mesh: same triangles, same three materials."""
        src, _ = read_glb(HERE / "lantern.glb")
        count = lambda g: sum(g["accessors"][p["indices"]]["count"] for m in g["meshes"] for p in m["primitives"])
        self.assertEqual(count(self.gltf), count(src))
        self.assertEqual(sorted(m["name"] for m in self.gltf["materials"]), sorted(SETS))

    def test_every_material_has_its_textures_embedded_or_referenced(self):
        for mat in self.gltf["materials"]:
            pbr = mat["pbrMetallicRoughness"]
            for ref in (pbr["baseColorTexture"], pbr["metallicRoughnessTexture"], mat["normalTexture"],
                        mat["occlusionTexture"]):
                data = self.image_bytes(self.texture_image(ref))
                self.assertIsNotNone(png_size(data), f"{mat['name']}: a texture is not a PNG")

    def test_glb_textures_are_the_chosen_size(self):
        for mat in self.gltf["materials"]:
            ref = mat["pbrMetallicRoughness"]["baseColorTexture"]
            w, h = png_size(self.image_bytes(self.texture_image(ref)))
            self.assertEqual((w, h), (SIZE[mat["name"]],) * 2, mat["name"])

    def test_lit_variant_glows_only_through_the_paper(self):
        """lantern_lit.glb is the painted one plus an emissive map on the paper. The cap and loop do not
        glow, and the unlit file has no emissive map at all."""
        lit, lit_bin = read_glb(self.out / "lantern_lit.glb")
        by_name = {m["name"]: m for m in lit["materials"]}
        self.assertIn("emissiveTexture", by_name["paper"])
        self.assertNotIn("emissiveTexture", by_name["cap"])
        self.assertNotIn("emissiveTexture", by_name["loop"])
        for m in self.gltf["materials"]:
            self.assertNotIn("emissiveTexture", m, f"{m['name']} glows in the unlit file")
        bv = lit["bufferViews"][lit["images"][lit["textures"][by_name["paper"]["emissiveTexture"]["index"]]["source"]]["bufferView"]]
        data = lit_bin[bv.get("byteOffset", 0):bv.get("byteOffset", 0) + bv["byteLength"]]
        self.assertEqual(png_size(data), (SIZE["paper"],) * 2)

    # ---- the texture sets

    def test_each_set_has_its_maps_at_the_chosen_size(self):
        for s in SETS:
            for m in SET_MAPS:
                f = self.out / "textures" / f"{s}_{m}.png"
                self.assertTrue(f.is_file(), f"{f.name} was not exported")
                self.assertEqual(png_size(f.read_bytes()), (SIZE[s],) * 2, f.name)

    def test_each_set_has_its_baked_mesh_maps(self):
        for s in SETS:
            for m in MESH_MAPS:
                f = self.out / "meshmaps" / f"{s}_{m}.png"
                self.assertTrue(f.is_file(), f"{f.name} was not baked")
                self.assertEqual(png_size(f.read_bytes()), (SIZE[s],) * 2, f.name)

    def test_thickness_map_marks_the_ribs(self):
        """The paper's thickness map is what the rib darkening is cut from, so it must vary: ribs thick,
        paper between them thin. A map of one flat value would mean the bake saw no ribs."""
        data = (self.out / "meshmaps" / "paper_thickness.png").read_bytes()
        self.assertGreater(len(data), 500_000, "paper_thickness.png is nearly flat")

    # ---- the thin-paper map

    def thin_map(self):
        data = (self.out / "textures_extra" / "paper_thin.png").read_bytes()
        self.assertEqual(png_size(data), (2048, 2048))
        pos, idat = 8, b""
        while pos < len(data):
            n, kind = struct.unpack(">I4s", data[pos:pos + 8])
            if kind == b"IDAT":
                idat += data[pos + 8:pos + 8 + n]
            pos += 12 + n
        raw = zlib.decompress(idat)
        stride = 2049
        return lambda x, y: raw[y * stride + 1 + x]

    def test_thin_map_has_thin_dark_ribs_and_faint_seams(self):
        px = self.thin_map()
        size = 2048
        panel_mid = size // build_lantern.PANELS // 2     # a column halfway between two seams
        ribs = [round(v * size) for v in build_lantern.rib_v_positions()]
        self.assertEqual(len(ribs), build_lantern.RIBS)
        for y in ribs:
            # the rib's centre falls between two rows, so the darker of the neighbours counts
            self.assertLessEqual(min(px(panel_mid, y + d) for d in (-1, 0, 1)), 80, f"rib at row {y} is not dark")
        between = (ribs[7] + ribs[8]) // 2
        self.assertEqual(px(panel_mid, between), 255, "open paper is not white")
        self.assertLessEqual(px(panel_mid, ribs[7] + 8), 255)
        self.assertGreaterEqual(px(panel_mid, ribs[7] + 8), 250)       # a rib is a thin line, 8 texels away it is gone
        for k in range(build_lantern.PANELS):
            x = k * size // build_lantern.PANELS
            self.assertTrue(150 <= px(x, between) <= 235, f"seam {k} is not faint (value {px(x, between)})")

    def test_seams_are_wider_than_rib_lines_and_softly_edged(self):
        px = self.thin_map()
        size = 2048
        between = (round(build_lantern.rib_v_positions()[7] * size) + round(build_lantern.rib_v_positions()[8] * size)) // 2
        x = size // build_lantern.PANELS * 3          # the seam at U = 3/8
        self.assertLess(px(x, between), px(x + 4, between))     # darkest at the centre, softly edged
        self.assertLess(px(x + 4, between), 255)                # still dimmed 4 texels out, so wider than a rib line
        self.assertEqual(px(x + 24, between), 255)              # and gone well before the next panel

    def test_creases_map_is_a_few_soft_creases(self):
        data = (self.out / "textures_extra" / "paper_creases.png").read_bytes()
        self.assertEqual(png_size(data), (2048, 2048))
        pos, idat = 8, b""
        while pos < len(data):
            n, kind = struct.unpack(">I4s", data[pos:pos + 8])
            if kind == b"IDAT":
                idat += data[pos + 8:pos + 8 + n]
            pos += 12 + n
        raw = zlib.decompress(idat)
        row = raw[1000 * 2049 + 1:1001 * 2049]
        dark = [v for v in row if v < 250]
        self.assertTrue(40 < len(dark) < 700, f"{len(dark)} dim texels in a row of 2048")   # a few creases, not a texture
        self.assertGreater(min(row), 255 - 80)      # soft: nowhere near black

    # ---- the project

    def test_project_holds_the_layers(self):
        r = subprocess.run(["texturecraft-cli", "info", str(self.out / "lantern.tcraft")], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        info = json.loads(r.stdout)
        sets = {s["name"]: s for s in info["textureSets"]}
        self.assertEqual(set(sets), set(SETS))
        self.assertGreaterEqual(sets["paper"]["layers"], 4)   # rice paper, rib lines, relief cut, creases
        r = subprocess.run(["texturecraft-cli", "run", str(self.out / "lantern.tcraft"), "layer.list", '{"ts":0}'],
                           capture_output=True, text=True)
        names = [l["name"] for l in json.loads(r.stdout)]
        for wanted in ("rib lines and seams", "flatten relief", "soft creases"):
            self.assertIn(wanted, names)
        self.assertGreaterEqual(sets["cap"]["layers"], 1)
        self.assertGreaterEqual(sets["loop"]["layers"], 1)

    def test_cap_wear_is_bound_to_baked_curvature(self):
        """The cap's baseColor is cooked with edge_mask bound and wear raised, so it cannot equal the
        lacquer's own export, where wear is 0 and nothing is bound. A coarse check: the look at the rim is
        judged by eye in the pull request."""
        bound = (self.out / "textures" / "cap_BaseColor.png").read_bytes()
        unbound = self.out / "materials" / "navy_lacquer" / "basecolor.png"
        self.assertTrue(unbound.is_file())
        self.assertNotEqual(bound, unbound.read_bytes())

    # ---- determinism

    def test_two_runs_give_identical_bytes(self):
        a, b = self.runs
        files = sorted(p.relative_to(a) for p in a.rglob("*") if p.is_file())
        self.assertGreater(len(files), 20)
        for rel in files:
            self.assertTrue((b / rel).is_file(), f"{rel} missing from the second run")
            self.assertEqual((a / rel).read_bytes() == (b / rel).read_bytes(), True, f"{rel} differs between runs")


class Repack(unittest.TestCase):
    """repack_v1 needs no tools: it only moves bytes."""

    def test_repack_is_version_1_with_a_fixed_date(self):
        sys.path.insert(0, str(HERE))
        import paint_lantern
        tmp = Path(tempfile.mkdtemp())
        try:
            v2 = tmp / "m.mcmat"
            with zipfile.ZipFile(v2, "w") as z:
                z.writestr("material.json", json.dumps({"version": 2, "source": "source.sbs", "maps": []}))
                z.writestr("source.sbs", "sbs")
            pkg = tmp / "p.mcraft"
            pkg.write_bytes(b"pkg")
            out = tmp / "o.mcmat"
            paint_lantern.repack_v1(v2, pkg, out)
            with zipfile.ZipFile(out) as z:
                m = json.loads(z.read("material.json"))
                self.assertEqual((m["version"], m["source"]), (1, "source.mcraft"))
                self.assertEqual(z.read("source.mcraft"), b"pkg")
                self.assertTrue(all(i.date_time == (1980, 1, 1, 0, 0, 0) for i in z.infolist()))
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
