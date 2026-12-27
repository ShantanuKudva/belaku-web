#!/usr/bin/env python3
"""Paints the lantern in TextureCraft (docs/adr/landing-and-waitlist.md, "The painted lantern (#914)").

    paint_lantern.py [--out DIR]

Reads lantern.glb (build_lantern.py) and the materials in ../materials/, and writes, into DIR (default
build/ beside this file):

    lantern.tcraft           the TextureCraft project, with its layers and baked mesh maps
    lantern_painted.glb      the textured mesh, textures embedded
    lantern_lit.glb          the same with an emissive map on the paper (lit from inside)
    textures/<set>_<map>.png the texture set images, per set: paper, cap, loop
    textures_extra/paper_thin.png  the thin-paper map (ribs and seams dark), for the glow in three.js
    meshmaps/                the baked curvature, ambient occlusion and thickness per set

Steps, all headless and in this order:

 1. Builds the two .mcmat materials with build_materials.py when they are missing.
 2. Bakes curvature, ambient occlusion and thickness for every texture set (texturecraft-cli batch).
 3. Cooks the navy lacquer with the cap's baked curvature bound to its `edge_mask` input and its `wear`
    set, so the cap's edges wear through. See "Why the script cooks the lacquer itself" below.
 4. Paints three texture sets: rice paper with thin rib lines and panel seams on `paper`, navy lacquer on `cap`,
    dark wire on `loop`.
 5. Exports the texture set images and the textured .glb.

Why the script cooks the lacquer itself. TextureCraft 0.6.1 re-cooks a linked MaterialCraft material when
an input or `wear` changes, but it reads .mcmat version 1 and MaterialCraft 0.4.1 writes version 2, so the
re-cook fails ("this version reads up to 1"). The script therefore does what TextureCraft would do: it asks
materialcraft-cli to cook the graph with the baked curvature as `edge_mask` and `wear` at WEAR_CAP, and
repacks the result as a version 1 .mcmat that TextureCraft loads as a finished fill. When the two tools'
versions meet, replace cook_lacquer() with material.load and material.link.set.

Standard library only. Needs texturecraft-cli 0.6.1 and materialcraft-cli 0.4.1 on PATH.
"""
import argparse
import json
import shutil
import math
import random
import struct
import subprocess
import sys
import zipfile
import zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build_lantern  # noqa: E402  (the rib and seam positions come from the mesh script)
MATERIALS = HERE.parent / "materials"
TCRAFT = "texturecraft-cli"
MCRAFT = "materialcraft-cli"

# Texture set indices follow the order in lantern.glb: paper, cap, loop.
PAPER, CAP, LOOP = 0, 1, 2
SET_NAMES = {PAPER: "paper", CAP: "cap", LOOP: "loop"}

# Paper and cap carry photographed 2048 tiles, so they keep that size. The loop is a wire 1.2% of the
# globe's radius, so a 512 map is already finer than a screen shows it.
SIZES = {PAPER: 2048, CAP: 2048, LOOP: 512}
BAKED_MAPS = ["ambientOcclusion", "curvature", "thickness"]

# How much the lacquer's `wear` shows at the cap's edges. The graph's wear is a faint veil overall and
# strongest where edge_mask is bright, so 0.75 reads as a worn rim and not as bare metal.
WEAR_CAP = 0.75

# Thin-paper map (see write_thin_map): white is open paper, a rib is a thin dark line and a seam a faint
# one. Rib lines are about 0.5% of the globe's diameter wide, as in the photograph, so sigma is in texels.
THIN_SIZE = 2048
RIB_SIGMA, RIB_DEPTH = 1.6, 190      # 255 - 190 = 65 at a rib's centre
SEAM_SIGMA, SEAM_DEPTH = 4.0, 95     # a seam is about 2.5 rib lines wide, softly edged, and dims the paper to 160
# Rib lines and seams on the paper's colour: the map is levelled so ribs go to black and open paper to white,
# mapped from the rib tint to white, and multiplied over the paper, so open paper is untouched.
RIB_TINT = "#946a3a"
RIB_TINT_OPACITY = 0.75
THIN_LOW, THIN_HIGH = 0.20, 0.90

# Paper relief. The rice paper material's normal and height give crumpled paper, with dark blotches on the
# shaded side, and the photograph's paper is smooth. A flat fill over the normal, height and occlusion
# channels at RELIEF_CUT keeps (1 - RELIEF_CUT) of the relief; the fibres stay in the colour.
RELIEF_CUT = 0.85
FLAT_NORMAL = "#8080ff"     # a tangent-space normal pointing straight out
# A few broad soft creases, drawn as a map and multiplied over the paper like the ribs: CREASES lines
# from a fixed seed, each running from top to bottom with a slight lean, SIGMA texels wide, down to a
# faint 255 - CREASE_DEPTH. The seed is fixed so a rebuild gives the same creases.
CREASES, CREASE_SEED, CREASE_SIGMA, CREASE_DEPTH, CREASE_LEAN = 7, 914, 11.0, 70, 0.25
CREASE_TINT, CREASE_OPACITY = "#a08052", 0.6
CREASES_RESOURCE = "paper_creases.png"
# Dark metal wire: near black with a blue cast, metallic, a satin gloss.
LOOP_COLOR = "#26272b"
LOOP_ROUGHNESS = 0.38


def run(cmd, check=True):
    r = subprocess.run([str(c) for c in cmd], capture_output=True, text=True)
    if check and r.returncode != 0:
        sys.exit(f"{cmd[0]} {' '.join(map(str, cmd[1:3]))} failed: {r.stderr.strip() or r.stdout.strip()}")
    return r


def tcraft_batch(script, workdir):
    """Runs a TextureCraft batch and exits with the failing step when one fails."""
    path = workdir / "step.json"
    path.write_text(json.dumps(script, indent=1))
    r = run([TCRAFT, "batch", path], check=False)
    try:
        res = json.loads(r.stdout)
    except ValueError:
        sys.exit(f"texturecraft-cli batch gave no result: {r.stderr.strip()}")
    if r.returncode != 0 or res.get("failed"):
        sys.exit(f"texturecraft-cli batch failed: {res.get('failed')} {r.stderr.strip()}")
    return res["results"]


# ---------------------------------------------------------------- materials

def build_materials(out):
    """Step 1: the .mcmat files, when they are missing."""
    names = ("rice_paper", "navy_lacquer")
    if all((out / n / f"{n}.mcmat").is_file() for n in names):
        return
    run([sys.executable, MATERIALS / "build_materials.py", "--out", out])


def repack_v1(mcmat, package, dest):
    """Rewrites a version 2 .mcmat as the version 1 TextureCraft 0.6.1 reads: same maps, the source
    as a .mcraft package (a zip that holds the graph and its tile) named in the manifest. Entries carry a
    fixed date so the bytes depend only on the content."""
    src = zipfile.ZipFile(mcmat)
    with zipfile.ZipFile(dest, "w", zipfile.ZIP_STORED) as out:
        for info in src.infolist():
            data, name = src.read(info.filename), info.filename
            if name == "material.json":
                m = json.loads(data)
                m["version"], m["source"] = 1, "source.mcraft"
                data = json.dumps(m, indent=2).encode()
            elif name == "source.sbs":
                name, data = "source.mcraft", Path(package).read_bytes()
            zi = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            out.writestr(zi, data)


def save_package(name, dest):
    """The graph and its resources as a .mcraft zip (the .sbs alone has no tile)."""
    run([MCRAFT, "run", MATERIALS / f"{name}.sbs", "file.saveCopyAs", json.dumps({"path": str(dest)})])


def cook_lacquer(work, curvature_png):
    """Step 3: navy lacquer with edge_mask bound to the cap's baked curvature."""
    v2 = work / "navy_lacquer_cooked.mcmat"
    run([MCRAFT, "run", MATERIALS / "navy_lacquer.sbs", "file.exportMaterial", json.dumps(
        {"path": str(v2), "inputs": {"edge_mask": str(curvature_png)}, "values": {"wear": WEAR_CAP}})])
    pkg = work / "navy_lacquer.mcraft"
    save_package("navy_lacquer", pkg)
    v1 = work / "navy_lacquer_bound.mcmat"
    repack_v1(v2, pkg, v1)
    return v1


def paper_material(work, materials_out):
    pkg = work / "rice_paper.mcraft"
    save_package("rice_paper", pkg)
    v1 = work / "rice_paper_v1.mcmat"
    repack_v1(materials_out / "rice_paper" / "rice_paper.mcmat", pkg, v1)
    return v1


# ---------------------------------------------------------------- the paint

THICKNESS_RESOURCE = "paper_thin.png"   # the name resource.import gives the file
ALL_CHANNELS = ("baseColor", "metallic", "roughness", "normal", "height")


def fill_layer(name, writes, opacity=None):
    """A fill layer that writes only the channels in `writes`; the others are switched off. `writes` maps
    a channel to its fill value (a colour string or a number). `opacity` is the baseColor's."""
    steps = [{"id": "layer.add.fill", "params": {"name": name}}]
    for channel, value in writes.items():
        key = "color" if isinstance(value, str) else "value"
        steps.append({"id": "layer.fill.set", "params": {"channel": channel, key: value}})
    for channel in ALL_CHANNELS:
        if channel not in writes:
            steps.append({"id": "layer.blend", "params": {"channel": channel, "enabled": False}})
    if opacity is not None:
        steps.append({"id": "layer.blend", "params": {"channel": "baseColor", "opacity": opacity}})
    return steps


def paint_steps(paper_mc, cap_mc, out):
    s = [{"id": "textureSet.select", "params": {"ts": PAPER}},
         {"id": "material.load", "params": {"path": str(paper_mc)}}]
    # Rib lines and panel seams, from the thin-paper map (the baked thickness map cannot show them: the
    # mesh ribs are now 0.4% proud, which is the point). TextureCraft 0.6.1 has no image-in-mask command, so
    # the map is a fill layer whose colour comes from a gradient map and which multiplies over the paper.
    s += [{"id": "resource.import", "params": {"path": str(out / "textures_extra" / "paper_thin.png")}},
          {"id": "layer.add.image", "params": {"name": THICKNESS_RESOURCE, "channel": "baseColor"}},
          {"id": "layer.rename", "params": {"name": "rib lines and seams"}},
          {"id": "effect.add.levels", "params": {"target": "content", "name": "lines black, paper white",
                                                  "inLow": THIN_LOW, "inHigh": THIN_HIGH}},
          {"id": "effect.add.filter", "params": {"target": "content", "name": "line tint", "filter": "gradientMap",
                                                  "colors": [RIB_TINT, "#ffffff"]}},
          {"id": "layer.blend", "params": {"channel": "baseColor", "mode": "Multiply", "opacity": RIB_TINT_OPACITY}}]
    # Relief cut: a flat fill on the normal, height and occlusion channels over the rice paper, mostly opaque.
    s += [{"id": "layer.add.fill", "params": {"name": "flatten relief"}},
          {"id": "layer.fill.set", "params": {"channel": "normal", "color": FLAT_NORMAL}},
          {"id": "layer.fill.set", "params": {"channel": "height", "value": 0.5}},
          {"id": "layer.fill.set", "params": {"channel": "ambientOcclusion", "value": 1.0}}]
    for channel in ("baseColor", "metallic", "roughness"):
        s.append({"id": "layer.blend", "params": {"channel": channel, "enabled": False}})
    for channel in ("normal", "height", "ambientOcclusion"):
        s.append({"id": "layer.blend", "params": {"channel": channel, "opacity": RELIEF_CUT}})
    # A few broad soft creases.
    s += [{"id": "resource.import", "params": {"path": str(out / "textures_extra" / "paper_creases.png")}},
          {"id": "layer.add.image", "params": {"name": CREASES_RESOURCE, "channel": "baseColor"}},
          {"id": "layer.rename", "params": {"name": "soft creases"}},
          {"id": "effect.add.filter", "params": {"target": "content", "name": "crease tint", "filter": "gradientMap",
                                                  "colors": [CREASE_TINT, "#ffffff"]}},
          {"id": "layer.blend", "params": {"channel": "baseColor", "mode": "Multiply", "opacity": CREASE_OPACITY}}]
    # cap: the lacquer already carries the worn edges, cooked from the baked curvature.
    s += [{"id": "textureSet.select", "params": {"ts": CAP}},
          {"id": "material.load", "params": {"path": str(cap_mc)}}]
    # loop: dark metal wire.
    s += [{"id": "textureSet.select", "params": {"ts": LOOP}}]
    s += fill_layer("dark wire", {"baseColor": LOOP_COLOR, "metallic": 1.0, "roughness": LOOP_ROUGHNESS})
    # A saved camera, so a render of the project frames the lantern the same way every time.
    s += [{"id": "textureSet.select", "params": {"ts": PAPER}},
          {"id": "camera.set", "params": {"distance": 4.2, "yaw": 20, "pitch": 6}},
          {"id": "camera.add", "params": {"name": "three quarter"}}]
    s += [{"id": "file.exportTextures", "params": {"dir": str(out / "textures"), "ts": "all",
                                                    "preset": "glTF PBR Metal Roughness", "format": "png"}},
          {"id": "file.exportMesh", "params": {"path": str(out / "lantern_painted.glb")}}]
    return s


def lit_steps(out):
    """The same project with one more layer, an emissive map on the paper, exported as its own .glb. The
    map is the thin-paper map as it is, white on open paper and dark on ribs and seams, so three.js sets
    the glow's colour and strength and the lines stay dark. EffectCraft's Advanced 3D cannot light a
    one-sided shell from inside, which is why this is a map and not a light."""
    return [{"id": "textureSet.select", "params": {"ts": PAPER}},
            {"id": "textureSet.channel.add", "params": {"ts": PAPER, "channel": "emissive"}},
            {"id": "layer.add.image", "params": {"name": THICKNESS_RESOURCE, "channel": "emissive"}},
            {"id": "layer.rename", "params": {"name": "inner glow"}},
            {"id": "file.exportMesh", "params": {"path": str(out / "lantern_lit.glb")}}]


def write_png_gray(path, width, rows):
    """An 8 bit grey PNG from `rows` (bytes, one per row). zlib at a fixed level, so the bytes repeat."""
    def chunk(kind, data):
        body = kind + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)
    raw = b"".join(b"\x00" + r for r in rows)
    Path(path).write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, len(rows), 8, 0, 0, 0, 0))
                           + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


def write_thin_map(path, size=THIN_SIZE):
    """The thin-paper map: 255 on open paper, a thin dark line at each of the mesh's rib positions (V from
    build_lantern.rib_v_positions) and a faint one at each of its PANELS seams (U at k / PANELS)."""
    ribs = [0.0] * size
    for v in build_lantern.rib_v_positions():
        for y in range(size):
            d = y + 0.5 - v * size
            if abs(d) < 5 * RIB_SIGMA:
                ribs[y] += RIB_DEPTH * math.exp(-(d / RIB_SIGMA) ** 2)
    seams = [0.0] * size
    for k in range(build_lantern.PANELS + 1):   # u = 0 and u = 1 are the same seam, drawn at both edges
        for x in range(size):
            d = x + 0.5 - k / build_lantern.PANELS * size
            if abs(d) < 5 * SEAM_SIGMA:
                seams[x] += SEAM_DEPTH * math.exp(-(d / SEAM_SIGMA) ** 2)
    base = bytes(max(0, round(255 - seams[x])) for x in range(size))
    rows = []
    for y in range(size):
        if ribs[y] < 0.5:
            rows.append(base)
        else:
            rows.append(bytes(max(0, round(255 - seams[x] - ribs[y])) for x in range(size)))
    write_png_gray(path, size, rows)


def write_creases_map(path, size=THIN_SIZE):
    """A few broad soft creases: 255 on smooth paper, a wide faint dip along each of CREASES lines. A line
    runs the full height at a slight lean and wraps round U, so it meets itself at the paper's seam."""
    rng = random.Random(CREASE_SEED)
    lines = [(rng.random() * size, rng.uniform(-CREASE_LEAN, CREASE_LEAN) * size,
              rng.uniform(0.5, 1.0) * CREASE_DEPTH) for _ in range(CREASES)]
    reach = int(4 * CREASE_SIGMA)
    rows = []
    for y in range(size):
        row = [255.0] * size
        for x0, lean, depth in lines:
            centre = x0 + lean * y / size
            for x in range(int(centre) - reach, int(centre) + reach + 1):
                row[x % size] -= depth * math.exp(-((x + 0.5 - centre) / CREASE_SIGMA) ** 2)
        rows.append(bytes(max(0, round(v)) for v in row))
    write_png_gray(path, size, rows)


def strip_prefix(folder):
    """TextureCraft names exports mesh_<set>_<map>.png. The mesh's name says nothing, so drop it."""
    for f in sorted(folder.glob("mesh_*.png")):
        f.rename(f.with_name(f.name[len("mesh_"):]))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", default=str(HERE / "build"), help="where everything is written (build output)")
    a = ap.parse_args()
    out = Path(a.out).resolve()
    work = out / "work"
    for d in (out / "textures", out / "meshmaps", out / "textures_extra", work):
        if d.exists():
            shutil.rmtree(d)
        d.mkdir(parents=True)
    for stale in (out / "lantern.tcraft", out / "lantern_painted.glb"):
        stale.unlink(missing_ok=True)

    materials = out / "materials"
    build_materials(materials)

    # Bake. One bake per set, at the set's own size, so a small set is not baked large and shrunk.
    baked = work / "baked.tcraft"
    steps = [{"id": "textureSet.resolution", "params": {"ts": i, "resolution": SIZES[i]}} for i in SIZES]
    steps += [{"id": "bake.run", "params": {"ts": [i], "resolution": SIZES[i], "maps": BAKED_MAPS}} for i in SIZES]
    tcraft_batch({"open": str(HERE / "lantern.glb"), "steps": steps, "save": str(baked)}, work)

    run([TCRAFT, "export", baked, out / "meshmaps", "--preset", "Mesh maps", "--format", "png"])
    strip_prefix(out / "meshmaps")

    cap_mc = cook_lacquer(work, out / "meshmaps" / "cap_curvature.png")
    paper_mc = paper_material(work, materials)

    write_thin_map(out / "textures_extra" / "paper_thin.png")
    write_creases_map(out / "textures_extra" / "paper_creases.png")
    steps = paint_steps(paper_mc, cap_mc, out)
    tcraft_batch({"open": str(baked), "steps": steps, "save": str(out / "lantern.tcraft")}, work)
    strip_prefix(out / "textures")
    # The lit variant is a batch with no "save", so the project on disk stays the unlit one.
    tcraft_batch({"open": str(out / "lantern.tcraft"), "steps": lit_steps(out)}, work)
    shutil.rmtree(work)
    print(f"wrote {out / 'lantern.tcraft'}, {out / 'lantern_painted.glb'}, {out / 'lantern_lit.glb'}")


if __name__ == "__main__":
    main()
