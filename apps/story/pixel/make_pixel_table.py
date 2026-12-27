#!/usr/bin/env python3
"""The pixel table: beat 1's still as indexed pixel art and its colour cycles (#1381).

docs/adr/landing-and-waitlist.md section 11, "Amended 2026-12-26: the pixel table".

    python3 pixel/make_pixel_table.py [--work DIR]        (run from apps/story, on a Mac)

Reads public/stills/table.webp and writes, per screen shape (wide: 240 columns; small, for phones,
which see the middle third: 336), into public/scene/pixel/<shape>/:
  art.png         the indexed art (colour type 3, one palette): the page decodes it and keeps the indices
  scene.json      the palette and the cycles: low, high, and rate in steps a second, or a sine sway
  first.png       the art at time 0 in plain colour, the picture under the canvas before it fades in
With --work, also into DIR/<shape>/, for EffectCraft (pixel/effectcraft.py):
  base.png        the same as first.png, the bottom layer
  cycle-<n>.png   per cycle, its phase map: grey on each step's palette stop, alpha where it lives
Standard library only; sips does the resizing.
"""
import json, math, os, random, struct, subprocess, sys, tempfile, zlib

CUP, COFFEE = (0.525, 0.419), 0.072
PHONE = [(0.672, 0.735), (0.758, 0.676), (0.935, 0.925), (0.91, 1.0), (0.80, 1.0)]
STILLS = {
    # The tumbler's centre as a fraction of the still, and the coffee's radius as a fraction of its width.
    # The phone's glass is a polygon read off the still by hand: a mask by darkness alone took its shadow too.
    # Both shapes come from the one wide still, which the stage draws on every screen (Stage.tsx).
    'wide': dict(art_w=240, cup=CUP, coffee=COFFEE, phone=PHONE),
    'small': dict(art_w=336, cup=CUP, coffee=COFFEE, phone=PHONE),
}
STATIC = 32
# The crema's spiral: one arm, wound 3.2 times from rim to centre, edges broken by 0.12 of noise. Two arms
# read as a fan (founder, 2026-12-26); wound tighter it read as rings.
ARMS, WIND, JIT = 1, 3.2, 0.12
BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]


def read_bmp(path):
    d = open(path, 'rb').read()
    off, = struct.unpack_from('<I', d, 10)
    w, h = struct.unpack_from('<ii', d, 18)
    bpp, = struct.unpack_from('<H', d, 28)
    step = bpp // 8
    row = (w * step + 3) & ~3
    px = []
    for y in range(abs(h)):
        ry = (abs(h) - 1 - y) if h > 0 else y
        base = off + ry * row
        for x in range(w):
            b, g, r = d[base + x * step:base + x * step + 3]
            px.append((r / 255, g / 255, b / 255))
    return w, abs(h), px


def png(path, w, h, rows, ctype, plte=None):
    def chunk(t, b):
        return struct.pack('>I', len(b)) + t + b + struct.pack('>I', zlib.crc32(t + b) & 0xffffffff)
    raw = b''.join(b'\x00' + bytes(r) for r in rows)
    out = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, ctype, 0, 0, 0))
    if plte:
        out += chunk(b'PLTE', b''.join(bytes(c) for c in plte))
    out += chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')
    open(path, 'wb').write(out)


lum = lambda c: .2126 * c[0] + .7152 * c[1] + .0722 * c[2]
d2 = lambda a, b: (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
mean = lambda cs: tuple(sum(c[i] for c in cs) / max(1, len(cs)) for i in range(3))
clamp = lambda v: max(0.0, min(1.0, v))
to8 = lambda c: tuple(int(round(clamp(v) * 255)) for v in c)


def kmeans(pts, k):
    s = sorted(pts, key=lum)
    cs = [s[int((i + .5) * len(s) / k)] for i in range(k)]
    for _ in range(10):
        sums = [[0, 0, 0, 0] for _ in cs]
        for p in pts:
            j = min(range(k), key=lambda j: d2(cs[j], p))
            sm = sums[j]; sm[0] += p[0]; sm[1] += p[1]; sm[2] += p[2]; sm[3] += 1
        cs = [(sm[0] / sm[3], sm[1] / sm[3], sm[2] / sm[3]) if sm[3] else c for sm, c in zip(sums, cs)]
    return cs


def main(still, key, out, work=None):
    S = STILLS[key]
    W0, H0 = map(int, subprocess.check_output(['sips', '-g', 'pixelWidth', '-g', 'pixelHeight', still], text=True).split()[-3::2])
    w = S['art_w']; h = round(w * H0 / W0)
    tmp = tempfile.mktemp(suffix='.bmp')
    subprocess.run(['sips', '-s', 'format', 'bmp', '-z', str(h), str(w), still, '--out', tmp], check=True, capture_output=True)
    w, h, rgb = read_bmp(tmp)
    # 0. Keep thin lines. A plain downscale averages a one-pixel earphone wire into the dark desk until it
    #    is gone. So the still is also sampled at three times the size; where a 3 by 3 block on a dark ground holds
    #    a sample much brighter than the block's mean, the pixel leans to that bright sample.
    subprocess.run(['sips', '-s', 'format', 'bmp', '-z', str(3 * h), str(3 * w), still, '--out', tmp], check=True, capture_output=True)
    _, _, big = read_bmp(tmp)
    os.remove(tmp)
    for y in range(h):
        for x in range(w):
            blk = [big[(3 * y + dy) * 3 * w + 3 * x + dx] for dy in (0, 1, 2) for dx in (0, 1, 2)]
            hi = max(blk, key=lum); m = mean(blk)
            if lum(m) < 0.3 and lum(hi) - lum(m) > 0.06:
                rgb[y * w + x] = tuple(0.9 * a + 0.1 * b for a, b in zip(hi, m))
    bay = lambda x, y: BAYER[(y % 4) * 4 + x % 4] / 16 - 0.47

    # Cleaned (founder, 12-26: "clean the code version now"): flatter clusters, a calmer runner, outlines.
    # 1. An edge-keeping median: each pixel takes the colour of median brightness in its window, 3 by 3,
    #    or 5 by 5 on the runner's cream, so its weave calms down. Structure is kept: where the 3 by 3
    #    brightness range passes 0.24 on the cream, 0.06 elsewhere (the earphone wires, the lanyard, the
    #    rim, the cards' edges), the pixel stays as it was, so thin lines survive.
    # The runner's cream, lit or in shadow; brighter than 0.2, so the brown desk (and its wires) is not taken for it.
    creamy = lambda c: lum(c) > 0.2 and c[0] - c[2] > 0.035 and max(c) - min(c) < 0.25

    def median_at(x, y, r):
        win = [rgb[yy * w + xx] for yy in range(max(0, y - r), min(h, y + r + 1)) for xx in range(max(0, x - r), min(w, x + r + 1))]
        win.sort(key=lum)
        return win[len(win) // 2]

    def spread(x, y):
        ls = [lum(rgb[yy * w + xx]) for yy in range(max(0, y - 1), min(h, y + 2)) for xx in range(max(0, x - 1), min(w, x + 2))]
        return max(ls) - min(ls)

    flat = [rgb[y * w + x] if spread(x, y) > (0.24 if creamy(rgb[y * w + x]) else 0.06)
            else median_at(x, y, 2 if creamy(rgb[y * w + x]) else 1)
            for y in range(h) for x in range(w)]

    # 2. Fewer colours and a lighter ordered dither. Lines and edges are rare but carry the drawing, so they
    #    count three times when the colours are picked; otherwise the earphone wires' grey earns no colour.
    lines = [flat[y * w + x] for y in range(h) for x in range(w) if spread(x, y) > 0.12 and not creamy(rgb[y * w + x])]
    #    Two families, warm and blue, each picked on its own: picked together, the runner's blue stripes
    #    took every mid grey, and the half-lit cloth at a shadow's edge was matched to blue (a blue-grey rim).
    #    A pixel takes colours only from its own family, by the colour of the unsmoothed picture.
    blue = lambda c: c[2] > c[0] + 0.01
    fam = [blue(c) for c in rgb]
    wpts = [c for i, c in enumerate(flat) if not fam[i]]; bpts = [c for i, c in enumerate(flat) if fam[i]]
    nb = max(6, min(STATIC - 10, round(STATIC * len(bpts) / len(flat))))
    wl = [c for c in lines if not blue(c)]; bl = [c for c in lines if blue(c)]
    pal = sorted(kmeans(wpts[::3] + wl * 3, STATIC - nb) + kmeans(bpts[::3] + bl * 3, nb), key=lum)
    palette = [to8(c) for c in pal] + [(0, 0, 0)] * (256 - STATIC)
    inwarm = [j for j in range(STATIC) if not blue(pal[j])]; inblue = [j for j in range(STATIC) if blue(pal[j])]
    near = lambda p, b=None: min(inblue if (blue(p) if b is None else b) else inwarm, key=lambda j: d2(pal[j], p))
    idx = [0] * (w * h)
    for y in range(h):
        for x in range(w):
            b = bay(x, y) * 0.035; p = flat[y * w + x]
            idx[y * w + x] = near((p[0] + b, p[1] + b, p[2] + b), fam[y * w + x])

    # 3. No stray pixels: a pixel unlike all eight neighbours, three of whose four sides agree, takes theirs.
    #    Twice. Eight, not four: a diagonal wire's pixels touch each other only corner to corner.
    for _ in range(2):
        nidx = idx[:]
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                i = y * w + x; ns = [idx[i - 1], idx[i + 1], idx[i - w], idx[i + w]]
                diag = [idx[i - w - 1], idx[i - w + 1], idx[i + w - 1], idx[i + w + 1]]
                if idx[i] not in ns and idx[i] not in diag:
                    top = max(set(ns), key=ns.count)
                    if ns.count(top) >= 3:
                        nidx[i] = top
        idx = nidx

    # 4. Outlines: where a hard edge in the unsmoothed picture drops by more than 0.25 in brightness within
    #    one pixel, and the bright side holds for a second pixel (the tumbler's rim, the cards, the phone),
    #    the darker pixel becomes a darker shade of itself. A wire's one-pixel highlight does not hold, so
    #    the wire is not eaten; the window light's edges are soft, well under the step, and stay for the sway.
    for y in range(2, h - 2):
        for x in range(2, w - 2):
            i = y * w + x; L = lum(rgb[i])
            for d in (-1, 1, -w, w):
                o = rgb[i + d]
                if lum(o) - L > 0.25 and lum(rgb[i + 2 * d]) - L > 0.2:
                    # A shadow falling on the cloth is the same colour, only darker: no outline. An outline
                    # belongs where one thing meets another, which shows as a change of hue across the edge.
                    c = rgb[i]; sc, so = sum(c) + 1e-6, sum(o) + 1e-6
                    if sum(abs(c[k] / sc - o[k] / so) for k in range(3)) < 0.06:
                        continue
                    idx[i] = near((c[0] * 0.5, c[1] * 0.5, c[2] * 0.5), fam[i]); break

    owner = [None] * (w * h)          # which cycle a pixel belongs to
    cycles, nxt = [], [STATIC]

    def reserve(name, n, colours, **motion):
        lo = nxt[0]; nxt[0] += n
        for i, c in enumerate(colours):
            palette[lo + i] = to8(c)
        cycles.append(dict(name=name, low=lo, high=lo + n - 1, **motion))
        return lo

    cx, cy, R = S['cup'][0] * w, S['cup'][1] * h, S['coffee'] * w
    rr = lambda x, y: math.hypot(x + .5 - cx, y + .5 - cy) / R

    # Cycle 1. The crema: a two-armed spiral, four brightness tiers sharing one layout and one rate, so the
    # cup's shadow keeps its gradient and never moves. Made stronger at the founder's ask (12-26): a brighter
    # streak with a darker trough beside it, so the arms read.
    inside = [(x, y) for y in range(h) for x in range(w) if rr(x, y) < 0.86]
    Ls = sorted(lum(rgb[y * w + x]) for x, y in inside)
    qs = [Ls[int(len(Ls) * f)] for f in (0.25, 0.5, 0.75)]
    tier = lambda L: sum(L >= q for q in qs)
    groups = [[], [], [], []]
    for x, y in inside:
        groups[tier(lum(rgb[y * w + x]))].append(rgb[y * w + x])
    band = [0.9, 0.95, 1, 1, 1.1, 1.26, 1.18, 1.05]
    for t in range(4):
        c0 = mean(groups[t]); k = 0.85 + t * 0.15
        lo = reserve('crema-%d' % t, 8, [tuple(v * (1 + (b - 1) * k) for v in c0) for b in band], rate=1.0)
        ci = len(cycles) - 1
        for x, y in inside:
            L = lum(rgb[y * w + x]) + bay(x, y) * 0.06
            if tier(L) != t:
                continue
            a = math.atan2(y + .5 - cy, x + .5 - cx)
            # Wound tight, not a wide two-armed wedge: the wedge turned rigidly and read as a fan (founder, 12-26).
            # Wound several turns from rim to centre, the same palette rotation reads as crema drifting in
            # toward the middle, the way stirred coffee moves. A little noise breaks the arms' edges into foam.
            jit = (math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 - 0.5
            phase = (ARMS * a / (2 * math.pi) + rr(x, y) * WIND + jit * JIT) % 1
            idx[y * w + x] = lo + int(phase * 8); owner[y * w + x] = ci

    # Cycle 2. The light's edge sways, as if leaves move outside the window. The edge is a loop
    # shadow -> light -> shadow, swung back and forth by a sine; two ranges out of step.
    Lb = [0.0] * (w * h)
    for y in range(h):
        for x in range(w):
            acc = n = 0
            for yy in range(max(0, y - 2), min(h, y + 3)):
                for xx in range(max(0, x - 2), min(w, x + 3)):
                    acc += lum(rgb[yy * w + xx]); n += 1
            Lb[y * w + x] = acc / n
    cream = lambda c: c[0] - c[2] > 0.035 and max(c) - min(c) < 0.2   # the runner's cream, not its blue border
    litC = mean([c for c in rgb if lum(c) > 0.62 and cream(c)])
    shdC = mean([c for c in rgb if 0.22 < lum(c) < 0.36 and cream(c)])
    N = 12
    tri = lambda f: 1 - abs(2 * f - 1)            # 0 at the ends, 1 in the middle
    loop = [tuple(s + (l - s) * tri(i / N) for s, l in zip(shdC, litC)) for i in range(N)]
    rnd = random.Random(3)
    blobs = [(rnd.random() * w, rnd.random() * h) for _ in range(12)]
    sway = [reserve('sway-a', N, loop, sine=dict(amp=1.5, period=5.0, phase=0.0)),
            reserve('sway-b', N, loop, sine=dict(amp=1.5, period=6.5, phase=0.37))]
    sway_ci = [len(cycles) - 2, len(cycles) - 1]
    for y in range(h):
        for x in range(w):
            i = y * w + x; L = Lb[i]
            if owner[i] is not None or not (0.42 < L < 0.6) or not cream(rgb[i]) or rr(x, y) < 1.9:
                continue
            gx = Lb[y * w + min(w - 1, x + 1)] - Lb[y * w + max(0, x - 1)]
            gy = Lb[min(h - 1, y + 1) * w + x] - Lb[max(0, y - 1) * w + x]
            if math.hypot(gx, gy) < 0.06:             # only where the light actually has an edge
                continue
            u = (L - 0.42) / 0.18                     # 0 on the shadow side, 1 on the light side
            step = min(N // 2 - 1, int(u * N / 2))    # the rising half of the loop
            which = min(range(len(blobs)), key=lambda j: (x - blobs[j][0]) ** 2 + (y - blobs[j][1]) ** 2) % 2
            idx[i] = sway[which] + step; owner[i] = sway_ci[which]

    # Cycle 3. Dust in the sunbeams: one bright dot on an invisible path, the path's other colours the light's own.
    M = 16
    sunC = mean([c for c in rgb if lum(c) > 0.62 and cream(c)])
    lo = reserve('motes', M, [tuple(min(1, v * 1.18 + .04) for v in sunC), tuple(min(1, v * 1.07 + .01) for v in sunC)] + [sunC] * (M - 2), rate=2.4)
    ci = len(cycles) - 1
    rnd = random.Random(7)
    ok = lambda i: owner[i] is None and lum(rgb[i]) > 0.6 and cream(rgb[i]) and d2(rgb[i], sunC) < 0.015
    seeds = [i for i in range(w * h) if ok(i) and rr(i % w, i // w) > 1.6]
    for _ in range(round(w * h / 600)):
        s0 = rnd.choice(seeds); px, py = s0 % w, s0 // w; off = rnd.randrange(M); ln = 10 + rnd.randrange(14)
        for j in range(ln):
            x, y = round(px + j * 0.45), round(py - j)
            if not (0 <= x < w and 0 <= y < h):
                break
            i = y * w + x
            if ok(i) and rr(x, y) > 1.6:
                idx[i] = lo + (j + off) % M; owner[i] = ci

    # Cycle 5. A glint running round the tumbler's glass rim, then resting. Only the rim's own highlight
    # pixels, bright and on an edge, so the glass's shading is kept (founder, 12-26: more small
    # motions). The rim's lit pixels, in three brightness tiers; each tier's range is its own colour but
    # for two light steps. Phase follows the angle over half the range, so the flash runs round in a
    # moment and the rim then rests for as long again. The flash is soft: the page's bloom, which comes in with
    # dusk, spread a brighter one into a yellow glow.
    rim = [(x, y) for y in range(h) for x in range(w)
           if owner[y * w + x] is None and 1.0 < rr(x, y) < 1.5 and lum(rgb[y * w + x]) > 0.52 and spread(x, y) > 0.1]
    if rim:
        Rs = sorted(lum(rgb[y * w + x]) for x, y in rim)
        rq = [Rs[len(Rs) // 3], Rs[2 * len(Rs) // 3]]
        rtier = lambda L: sum(L >= q for q in rq)
        G2 = 20
        for t in range(3):
            pts = [(x, y) for x, y in rim if rtier(lum(rgb[y * w + x])) == t]
            if not pts:
                continue
            c0 = mean([rgb[y * w + x] for x, y in pts])
            lo = reserve('rim-%d' % t, G2, [tuple(min(1, v * 1.16 + .04) for v in c0), tuple(min(1, v * 1.06 + .015) for v in c0)] + [c0] * (G2 - 2), rate=G2 / 7)
            ci = len(cycles) - 1
            for x, y in pts:
                a = math.atan2(y + .5 - cy, x + .5 - cx)
                idx[y * w + x] = lo + int(((a / (2 * math.pi)) % 1) * G2 / 2); owner[y * w + x] = ci

    # Cycle 6. Leaf dapple: soft spots on the sunlit cloth brighten and fade, each at its own moment, as
    # if the leaves outside the window move. A core and a fainter halo per spot, in two ranges that turn
    # together; a spot is lit for a quarter of the loop and rests for the rest. Never on the cards, which
    # are brighter than the sunlit cloth.
    N6 = 16
    bump = lambda i: max(0.0, math.sin(math.pi * i / 4)) if i < 4 else 0.0
    core = reserve('dapple-core', N6, [tuple(min(1, v * (1 + 0.10 * bump(i))) for v in sunC) for i in range(N6)], rate=N6 / 9)
    core_ci = len(cycles) - 1
    halo = reserve('dapple-halo', N6, [tuple(min(1, v * (1 + 0.045 * bump(i))) for v in sunC) for i in range(N6)], rate=N6 / 9)
    halo_ci = len(cycles) - 1
    rnd = random.Random(11)
    free = lambda i: owner[i] is None and 0.6 < lum(rgb[i]) < 0.8 and cream(rgb[i]) and d2(rgb[i], sunC) < 0.015
    seeds = [i for i in range(w * h) if free(i) and rr(i % w, i // w) > 1.8]
    for _ in range(round(w * h / 900)):
        s0 = rnd.choice(seeds); sx, sy = s0 % w, s0 // w; off = rnd.randrange(N6); rad = 1.6 + rnd.random() * 1.6
        for y in range(max(0, sy - 5), min(h, sy + 6)):
            for x in range(max(0, sx - 5), min(w, sx + 6)):
                i = y * w + x; dd = math.hypot(x - sx, y - sy)
                if dd > rad + 1.5 or not free(i):
                    continue
                # A step later at the edge than at the centre, so a spot opens out as it brightens.
                step = (off + int(dd > rad * 0.5)) % N6
                if dd <= rad:
                    idx[i] = core + step; owner[i] = core_ci
                else:
                    idx[i] = halo + step; owner[i] = halo_ci

    # Cycle 4. A glint crossing the phone's dark glass now and then: a long range, two light steps.
    if S['phone']:
        G = 32
        poly = [(px * w, py * h) for px, py in S['phone']]

        def inpoly(x, y):
            c = False
            for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
                if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
                    c = not c
            return c
        glass = [(x, y) for y in range(h) for x in range(w) if inpoly(x + .5, y + .5) and owner[y * w + x] is None]
        gC = mean([rgb[y * w + x] for x, y in glass])
        lo = reserve('glint', G, [tuple(v + .10 for v in gC), tuple(v + .05 for v in gC)] + [gC] * (G - 2), rate=G / 12)
        ci = len(cycles) - 1
        proj = [x * 0.7 - y for x, y in glass]; pmin, pmax = min(proj), max(proj)
        for (x, y), p in zip(glass, proj):
            idx[y * w + x] = lo + int((p - pmin) / (pmax - pmin + 1e-9) * 0.5 * G) % G; owner[y * w + x] = ci

    # Files.
    os.makedirs(out, exist_ok=True)
    png(os.path.join(out, 'art.png'), w, h, [idx[y * w:(y + 1) * w] for y in range(h)], 3, palette[:nxt[0]])
    base_rows = []
    for y in range(h):
        r = []
        for x in range(w):
            r += palette[idx[y * w + x]]
        base_rows.append(r)
    png(os.path.join(out, 'first.png'), w, h, base_rows, 2)
    if work:
        os.makedirs(work, exist_ok=True)
        png(os.path.join(work, 'base.png'), w, h, base_rows, 2)
    for n, c in enumerate(cycles if work else []):
        cnt = c['high'] - c['low'] + 1; rows = []
        for y in range(h):
            r = []
            for x in range(w):
                i = idx[y * w + x]
                if c['low'] <= i <= c['high']:
                    # On the palette stop, so Interpolate Palette is Huckaby's blend shift.
                    g = int(round((i - c['low']) / cnt * 255))
                    r += [g, g, g, 255]
                else:
                    r += [0, 0, 0, 0]
            rows.append(r)
        png(os.path.join(work, 'cycle-%d.png' % n), w, h, rows, 6)
    scene = dict(width=w, height=h, palette=palette[:nxt[0]], cycles=cycles)
    for d in [out] + ([work] if work else []):
        with open(os.path.join(d, 'scene.json'), 'w') as f:
            json.dump(scene, f, separators=(',', ':'))
    print(key, w, 'x', h, 'colours', nxt[0], 'cycles', [(c['name'], sum(1 for i in idx if c['low'] <= i <= c['high'])) for c in cycles])


if __name__ == '__main__':
    work = sys.argv[sys.argv.index('--work') + 1] if '--work' in sys.argv else None
    for key in STILLS:
        main('public/stills/table.webp', key, os.path.join('public/scene/pixel', key), work and os.path.join(work, key))
