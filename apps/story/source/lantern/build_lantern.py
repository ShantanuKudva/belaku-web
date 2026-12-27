#!/usr/bin/env python3
"""Builds lantern.glb, the 3D lantern of the story page film.

Python 3 standard library only. The design is in docs/adr/landing-and-waitlist.md
section 11, "The lantern mesh". Units are the globe's radius (1.0), Y up. A
rebuild gives the same bytes: no timestamps, every coordinate rounded to 6
decimals before it is packed as float32, and the JSON is written with sorted
keys.

Usage: python3 build_lantern.py [output.glb]
"""
import json
import math
import os
import struct
import sys

# --- Paper: a sphere cut at +/-CUT_Y, with ribs and sag ----------------------
# Cut height 0.94 leaves a radius of 0.34 at the edge, inside both caps' rims
# (0.40 and 0.36), so the caps hide the paper's raw edge.
CUT_Y = 0.94
RIBS = 16            # the photograph shows about 16 bands from cap to cap
RIB_HEIGHT = 0.004   # a rib stands 0.4% of the radius proud: the outline reads as a smooth sphere, as in the
#                      photograph, and the rib shows as a thin painted line (paint_lantern.py)
RIB_HALF_WIDTH = 0.18  # of the rib pitch, each side of a rib centre
SAG = 0.004          # paper slack at mid-panel: 0.4% of the radius, a hint of give and no pleats
PANELS = 8           # vertical paper panels round the globe; the photograph shows seams about 42 degrees apart
#                      on its front half, so the whole globe has 8
PAPER_SEGMENTS = 160  # around the axis: 2.25 degrees per facet, round at close range
PAPER_RINGS_PER_PANEL = 8  # rows between two ribs, enough to hold the bump and the sag

# --- Caps ---------------------------------------------------------------------
# Thin rings, open in the middle, after lantern-lit.webp: a straight wall and a rounded lip. Each ring runs
# from `low` (at the paper) to `high` (the lip) in |Y|. CAP_WALL is wide enough that the wall covers the
# paper's cut edge (radius 0.337 at |Y| 0.94) on both rings. (Round three's top cap flared and was closed by a
# disc; the founder chose the ring on 2026-12-02.)
CAP_TOP = dict(outer=0.375, low=0.915, high=1.065, sign=1, wall_v0=0.0)
CAP_BOTTOM = dict(outer=0.355, low=0.925, high=1.045, sign=-1, wall_v0=0.25)
CAP_WALL = 0.04
CAP_LIP = 0.014       # the lip's rounding radius
CAP_LIP_STEPS = 6
CAP_SEGMENTS = 64

# --- Loop: a thin wire ring standing in the XY plane ----------------------------
LOOP_CENTER_Y = 1.148  # crown at 1.24 as in the photograph; foot 0.044 inside the top cap (1.148 - 0.092 = 1.056)
LOOP_MAJOR = 0.08
LOOP_MINOR = 0.012    # the wire is about 1.2% of the radius in the photograph
LOOP_MAJOR_SEGMENTS = 64
LOOP_MINOR_SEGMENTS = 16
BAR_Y = 1.045         # the crossbar the loop stands on: its top, 1.057, meets the loop's foot at 1.056
BAR_HALF = 0.36       # ends inside the top ring's wall

# glTF 2.0 metallic-roughness materials. Colours are linear, taken from the
# photograph: warm rice paper, navy lacquer, bare steel wire.
MATERIALS = [
    ("paper", [0.90, 0.72, 0.47, 1.0], 0.0, 0.9),
    ("cap", [0.012, 0.02, 0.07, 1.0], 0.1, 0.35),
    ("loop", [0.55, 0.55, 0.58, 1.0], 1.0, 0.4),
]


def r6(x):
    """Round so that libm differences in the last bit cannot change the file."""
    v = round(x, 6)
    return 0.0 if v == 0 else v  # no negative zero


class Part:
    def __init__(self, name, material):
        self.name = name
        self.material = material
        self.pos = []
        self.nor = []
        self.uv = []
        self.idx = []

    def vertex(self, p, n, uv):
        length = math.sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2)
        self.pos.append(tuple(r6(c) for c in p))
        self.nor.append(tuple(r6(c / length) for c in n))
        self.uv.append((r6(uv[0]), r6(uv[1])))
        return len(self.pos) - 1

    def grid(self, rows, cols):
        """Triangles for a (rows+1) x (cols+1) vertex grid laid out row by row,
        wound counter-clockwise seen from where the normals point when the
        columns run anticlockwise round Y or round the minor circle."""
        for j in range(rows):
            for i in range(cols):
                a = j * (cols + 1) + i
                b = a + 1
                c = a + cols + 1
                d = c + 1
                self.idx += [a, b, c, b, d, c]


def paper_radius(phi):
    """Radius of the paper at polar angle phi (0 at the equator)."""
    phi_m = math.asin(CUT_Y)
    pitch = 2 * phi_m / RIBS
    # distance to the nearest rib centre, in rib pitches (0 at a rib, 0.5 mid-panel)
    # Ribs sit at the centre of each of RIBS equal slices of the polar angle.
    # dist_rib is the distance to the nearest rib centre in rib pitches: 0 on a
    # rib and 0.5 halfway to the next one.
    local = (phi + phi_m) / pitch
    dist_rib = abs(local - math.floor(local) - 0.5)
    sag = SAG * math.sin(math.pi * dist_rib) ** 2
    bump = 0.0
    if dist_rib < RIB_HALF_WIDTH:
        bump = RIB_HEIGHT * math.cos(math.pi / 2 * dist_rib / RIB_HALF_WIDTH) ** 2
    return math.cos(phi) - sag + bump


def paper_profile():
    """(profile, arc): the paper's (r, y) from the bottom edge to the top edge, and the arc length to
    each point. V follows arc length so the paint is not stretched toward the poles."""
    phi_m = math.asin(CUT_Y)
    rings = RIBS * PAPER_RINGS_PER_PANEL
    prof = []
    for j in range(rings + 1):
        phi = -phi_m + 2 * phi_m * j / rings
        prof.append((paper_radius(phi), math.sin(phi)))
    arc = [0.0]
    for j in range(1, len(prof)):
        arc.append(arc[-1] + math.hypot(prof[j][0] - prof[j - 1][0],
                                        prof[j][1] - prof[j - 1][1]))
    return prof, arc


def rib_v_positions():
    """V of each rib's centre on the paper, bottom to top. A rib sits on the ring halfway through its slice."""
    _, arc = paper_profile()
    return [arc[k * PAPER_RINGS_PER_PANEL + PAPER_RINGS_PER_PANEL // 2] / arc[-1] for k in range(RIBS)]


def build_paper():
    part = Part("paper", "paper")
    rings = RIBS * PAPER_RINGS_PER_PANEL
    prof, arc = paper_profile()
    total = arc[-1]
    for j, (r, y) in enumerate(prof):
        a = prof[max(j - 1, 0)]
        b = prof[min(j + 1, len(prof) - 1)]
        dr, dy = b[0] - a[0], b[1] - a[1]
        nr, ny = dy, -dr  # outward normal of the profile, in the (r, y) plane
        for i in range(PAPER_SEGMENTS + 1):
            t = 2 * math.pi * i / PAPER_SEGMENTS
            c, s = math.cos(t), math.sin(t)
            part.vertex((r * c, y, -r * s), (nr * c, ny, -nr * s),
                        (i / PAPER_SEGMENTS, arc[j] / total))
    part.grid(rings, PAPER_SEGMENTS)
    return part


def cap_profile(outer, low, high, sign):
    """(radius, y) points up the outer wall, over the rounded lip and down the inner wall. The bottom ring is
    the mirror of that, walked the other way so its faces still turn outward."""
    inner, r = outer - CAP_WALL, CAP_LIP
    pts = [(outer, low), (outer, high - r)]
    for i in range(1, CAP_LIP_STEPS + 1):
        a = math.pi / 2 * i / CAP_LIP_STEPS
        pts.append((outer - r + r * math.cos(a), high - r + r * math.sin(a)))
    for i in range(CAP_LIP_STEPS + 1):
        a = math.pi / 2 * i / CAP_LIP_STEPS
        pts.append((inner + r - r * math.sin(a), high - r + r * math.cos(a)))
    pts.append((inner, low))
    return pts if sign > 0 else [(radius, -y) for radius, y in reversed(pts)]


def build_cap(name, outer, low, high, sign, wall_v0):
    """A ring. Both rings share one UV tile without overlap: each is a strip in the lower half
    (V wall_v0 to wall_v0 + 0.25, by arc length along the profile)."""
    part = Part(name, "cap")
    n = CAP_SEGMENTS
    profile = cap_profile(outer, low, high, sign)
    arc = [0.0]
    for k in range(1, len(profile)):
        arc.append(arc[-1] + math.hypot(profile[k][0] - profile[k - 1][0], profile[k][1] - profile[k - 1][1]))
    for j, (radius, y) in enumerate(profile):
        a, b = profile[max(j - 1, 0)], profile[min(j + 1, len(profile) - 1)]
        nr, ny = b[1] - a[1], -(b[0] - a[0])    # outward normal of the profile in the (r, y) plane
        # the straight walls stay flat right up to the lip
        if j + 1 < len(profile) and profile[j + 1][0] == radius or j > 0 and profile[j - 1][0] == radius:
            nr, ny = math.copysign(1.0, radius - (outer - CAP_WALL / 2)), 0.0
        for i in range(n + 1):
            t = 2 * math.pi * i / n
            c, s = math.cos(t), math.sin(t)
            part.vertex((radius * c, y, -radius * s), (nr * c, ny, -nr * s),
                        (i / n, wall_v0 + 0.25 * arc[j] / arc[-1]))
    part.grid(len(profile) - 1, n)
    return part


def build_loop():
    part = Part("loop", "loop")
    m, k = LOOP_MAJOR_SEGMENTS, LOOP_MINOR_SEGMENTS
    for j in range(k + 1):
        w = 2 * math.pi * j / k
        for i in range(m + 1):
            t = 2 * math.pi * i / m
            c, s = math.cos(t), math.sin(t)
            ring = LOOP_MAJOR + LOOP_MINOR * math.cos(w)
            nx, ny, nz = math.cos(w) * c, math.cos(w) * s, math.sin(w)
            part.vertex((ring * c, LOOP_CENTER_Y + ring * s, LOOP_MINOR * math.sin(w)),
                        (nx, ny, nz), (i / m, j / k))
    # columns run round the ring, rows round the wire: this winding faces out
    for j in range(k):
        for i in range(m):
            a = j * (m + 1) + i
            b = a + 1
            c = a + m + 1
            d = c + 1
            part.idx += [a, b, c, b, d, c]
    # The crossbar: a straight piece of the same wire along X. Its ends are inside the ring's wall, so it has
    # no end discs. It shares the loop's UV tile, which is one plain fill.
    first = len(part.pos)
    for x, u in ((-BAR_HALF, 0.0), (BAR_HALF, 1.0)):
        for j in range(k + 1):
            w = 2 * math.pi * j / k
            part.vertex((x, BAR_Y + LOOP_MINOR * math.cos(w), LOOP_MINOR * math.sin(w)),
                        (0.0, math.cos(w), math.sin(w)), (u, j / k))
    for j in range(k):
        a, b = first + j, first + j + 1
        c, d = a + k + 1, b + k + 1
        part.idx += [a, b, c, b, d, c]
    return part


def pad4(data, fill):
    return data + fill * (-len(data) % 4)


def build():
    parts = [
        build_paper(),
        build_cap("cap_top", **CAP_TOP),
        build_cap("cap_bottom", **CAP_BOTTOM),
        build_loop(),
    ]
    mat_index = {m[0]: i for i, m in enumerate(MATERIALS)}
    binary = b""
    views, accessors, meshes, nodes = [], [], [], []

    def add_view(blob, target):
        nonlocal binary
        binary = pad4(binary, b"\x00")
        views.append({"buffer": 0, "byteOffset": len(binary),
                      "byteLength": len(blob), "target": target})
        binary += blob
        return len(views) - 1

    def add_accessor(view, ctype, count, kind, extra=None):
        acc = {"bufferView": view, "componentType": ctype, "count": count, "type": kind}
        acc.update(extra or {})
        accessors.append(acc)
        return len(accessors) - 1

    for part in parts:
        flat_pos = [c for p in part.pos for c in p]
        pos_v = add_view(struct.pack("<%df" % len(flat_pos), *flat_pos), 34962)
        nor_flat = [c for p in part.nor for c in p]
        nor_v = add_view(struct.pack("<%df" % len(nor_flat), *nor_flat), 34962)
        uv_flat = [c for p in part.uv for c in p]
        uv_v = add_view(struct.pack("<%df" % len(uv_flat), *uv_flat), 34962)
        small = len(part.pos) < 65536
        idx_v = add_view(struct.pack("<%d%s" % (len(part.idx), "H" if small else "I"),
                                     *part.idx), 34963)
        mins = [min(p[i] for p in part.pos) for i in range(3)]
        maxs = [max(p[i] for p in part.pos) for i in range(3)]
        a_pos = add_accessor(pos_v, 5126, len(part.pos), "VEC3", {"min": mins, "max": maxs})
        a_nor = add_accessor(nor_v, 5126, len(part.nor), "VEC3")
        a_uv = add_accessor(uv_v, 5126, len(part.uv), "VEC2")
        a_idx = add_accessor(idx_v, 5123 if small else 5125, len(part.idx), "SCALAR")
        meshes.append({"name": part.name, "primitives": [{
            "attributes": {"POSITION": a_pos, "NORMAL": a_nor, "TEXCOORD_0": a_uv},
            "indices": a_idx, "material": mat_index[part.material], "mode": 4}]})
        nodes.append({"name": part.name, "mesh": len(meshes) - 1})

    doc = {
        "asset": {"version": "2.0", "generator": "belaku build_lantern.py"},
        "scene": 0,
        "scenes": [{"name": "lantern", "nodes": [len(nodes)]}],
        "nodes": nodes + [{"name": "lantern", "children": list(range(len(nodes)))}],
        "meshes": meshes,
        "materials": [{"name": n, "pbrMetallicRoughness": {
            "baseColorFactor": col, "metallicFactor": met, "roughnessFactor": rough}}
            for n, col, met, rough in MATERIALS],
        "accessors": accessors,
        "bufferViews": views,
        "buffers": [{"byteLength": len(binary)}],
    }
    js = pad4(json.dumps(doc, sort_keys=True, separators=(",", ":")).encode("utf-8"), b" ")
    binary = pad4(binary, b"\x00")
    total = 12 + 8 + len(js) + 8 + len(binary)
    return (struct.pack("<4sII", b"glTF", 2, total)
            + struct.pack("<I4s", len(js), b"JSON") + js
            + struct.pack("<I4s", len(binary), b"BIN\x00") + binary)


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "lantern.glb")
    data = build()
    with open(out, "wb") as f:
        f.write(data)
    print("wrote %s: %d bytes" % (out, len(data)))


if __name__ == "__main__":
    main()
