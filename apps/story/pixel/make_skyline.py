#!/usr/bin/env python3
"""The skyline: clip 3's last frame as indexed pixel art and its colour cycles (#1383).

docs/adr/landing-and-waitlist.md section 11, "Amended 2026-12-26: the skyline".

    python3 pixel/make_skyline.py <clip 3's last frame> [--work DIR]   (run from apps/story, on a Mac)

The clips stay outside the repository; only what this writes is committed. Per screen shape (wide: 480
columns; small, for phones: 640), into public/scene/pixel/skyline/<shape>/:
  art.png         the indexed art (colour type 3): the page decodes it and keeps the indices
  scene.json      the palette and the cycles, in the pixel table's format (lib/pixel-table.ts)
  first.png       the art at time 0 in plain colour
With --work, also into DIR/<shape>/, for EffectCraft (pixel/effectcraft.py): base.png and one phase
map per cycle, cycle-<n>.png. Standard library only; sips does the resizing.
"""
import json, math, os, random, struct, subprocess, sys, tempfile, zlib

# Founder, 2026-12-26: 240 columns was too pixellated. 480 on a wide screen is 3 px cells at 1440; a phone
# shows a narrower crop of the frame, so it gets more columns.
SHAPES = {'wide': 480, 'small': 640}
STATIC = 40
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


def sample(still, w, h, k):
    tmp = tempfile.mktemp(suffix='.bmp')
    subprocess.run(['sips', '-s', 'format', 'bmp', '-z', str(h * k), str(w * k), still, '--out', tmp], check=True, capture_output=True)
    _, _, px = read_bmp(tmp)
    os.remove(tmp)
    return px


def main(still, shape, out, work=None):
    W0, H0 = map(int, subprocess.check_output(['sips', '-g', 'pixelWidth', '-g', 'pixelHeight', still], text=True).split()[-3::2])
    w = SHAPES[shape]; h = round(w * H0 / W0)
    # Lights are points on a dark ground: a plain downscale averages them away. Sample at 3x and let a
    # block lean to its brightest sample where it is much brighter than the block (the table's wire rule).
    big = sample(still, w, h, 3)
    rgb = []
    for y in range(h):
        for x in range(w):
            blk = [big[(3 * y + dy) * 3 * w + 3 * x + dx] for dy in (0, 1, 2) for dx in (0, 1, 2)]
            hi = max(blk, key=lum); m = mean(blk)
            rgb.append(tuple(0.8 * a + 0.2 * b for a, b in zip(hi, m)) if lum(hi) - lum(m) > 0.07 else m)
    # No red: the towers' aviation lights become warm white, and blink below.
    redish = lambda c: c[0] > 0.35 and c[0] - c[1] > 0.18 and c[0] - c[2] > 0.18
    beacons = [i for i, c in enumerate(rgb) if redish(c)]
    for i in beacons:
        rgb[i] = (0.95, 0.86, 0.7)

    bay = lambda x, y: BAYER[(y % 4) * 4 + x % 4] / 16 - 0.47
    # Two families, so the sky's blues never take the lights' warm colours, nor the other way.
    blue = lambda c: c[2] > c[0] + 0.01
    fam = [blue(c) for c in rgb]
    bright = [c for c in rgb if lum(c) > 0.3]
    wpts = [c for i, c in enumerate(rgb) if not fam[i]]; bpts = [c for i, c in enumerate(rgb) if fam[i]]
    nb = 14
    pal = sorted(kmeans(wpts[::2] + bright * 4, STATIC - nb) + kmeans(bpts[::2], nb), key=lum)
    palette = [to8(c) for c in pal] + [(0, 0, 0)] * (256 - STATIC)
    inwarm = [j for j in range(STATIC) if not blue(pal[j])]; inblue = [j for j in range(STATIC) if blue(pal[j])]
    near = lambda p, b: min(inblue if b else inwarm, key=lambda j: d2(pal[j], p))
    idx = [0] * (w * h)
    for y in range(h):
        for x in range(w):
            i = y * w + x; b = bay(x, y) * 0.03; p = rgb[i]
            idx[i] = near((p[0] + b, p[1] + b, p[2] + b), fam[i])

    owner = [None] * (w * h)
    cycles, nxt = [], [STATIC]

    def reserve(name, n, colours, **motion):
        lo = nxt[0]; nxt[0] += n
        for i, c in enumerate(colours):
            palette[lo + i] = to8(c)
        cycles.append(dict(name=name, low=lo, high=lo + n - 1, **motion))
        return lo

    rnd = random.Random(5)
    sky_line = int(h * 0.42)        # above this the frame is sky, read off the still

    # Lit windows: warm points brighter than their ground. Three brightness tiers; a long range that is
    # the window's own colour but for a few dim steps, so each window dims for a moment at its own time.
    def local_ground(x, y):
        ls = [lum(rgb[yy * w + xx]) for yy in range(max(0, y - 2), min(h, y + 3)) for xx in range(max(0, x - 2), min(w, x + 3))]
        ls.sort(); return ls[len(ls) // 3]
    lights = [(x, y) for y in range(sky_line - 8, h) for x in range(w)
              if not fam[y * w + x] and lum(rgb[y * w + x]) > 0.33 and lum(rgb[y * w + x]) - local_ground(x, y) > 0.12
              and y * w + x not in set(beacons)]
    Ls = sorted(lum(rgb[y * w + x]) for x, y in lights)
    qs = [Ls[len(Ls) // 3], Ls[2 * len(Ls) // 3]] if Ls else [1, 1]
    tier = lambda L: sum(L >= q for q in qs)
    G = 40
    # A room switching off: lit for most of the loop, a quick fade down, dark for a while, a quick fade up
    # (founder, 2026-12-26: "more rooms turning off lights"). Dark is the wall's own dark, not black.
    def dim(i):
        if i < 2:
            return [0.55, 0.25][i]
        if i < 10:
            return 0.12
        if i < 12:
            return [0.3, 0.65][i - 10]
        return 1.0
    # A room is its lit pixels together: neighbours join one window, and a big lit patch is cut into
    # steady glow, so a whole room switches off at once instead of each pixel sparkling on its own, and a
    # big lit patch (the large windows in front, a lit wall) never goes half dark.
    lit = set(lights)
    room = {}
    for start in lights:
        if start in room:
            continue
        stack, comp = [start], []
        room[start] = None
        while stack:
            x, y = stack.pop(); comp.append((x, y))
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    q = (x + dx, y + dy)
                    if q in lit and q not in room:
                        room[q] = None; stack.append(q)
        big = len(comp) > 12
        for x, y in comp:
            room[(x, y)] = 'steady' if big else start
    phase_of = {}
    def phase(pt, n):
        k = room[pt]
        if k not in phase_of:
            phase_of[k] = rnd.random()
        return int(phase_of[k] * n) % n
    # Streetlights shimmer: the brightest third sways a little on a sine, out of step by place.
    for t in range(3):
        pts = [(x, y) for x, y in lights if tier(lum(rgb[y * w + x])) == t and room[(x, y)] != 'steady']
        if not pts:
            continue
        c0 = mean([rgb[y * w + x] for x, y in pts])
        if t == 2:
            N = 12
            cols = [tuple(min(1, v * (0.72 + 0.4 * (0.5 + 0.5 * math.cos(2 * math.pi * i / N)))) for v in c0) for i in range(N)]
            lo = reserve('streetlights', N, cols, rate=N / 2.6)
            ci = len(cycles) - 1
            for x, y in pts:
                idx[y * w + x] = lo + phase((x, y), N); owner[y * w + x] = ci
        else:
            lo = reserve('windows-%d' % t, G, [tuple(v * dim(i) for v in c0) for i in range(G)], rate=G / (10 + 3 * t))
            ci = len(cycles) - 1
            for x, y in pts:
                idx[y * w + x] = lo + phase((x, y), G); owner[y * w + x] = ci

    # Beacons: warm white, a slow blink, all together, as aviation lights do.
    if beacons:
        N = 16
        bc = (0.95, 0.86, 0.7)
        lo = reserve('beacons', N, [bc if i < 3 else tuple(v * 0.35 for v in bc) for i in range(N)], rate=N / 2.0)
        ci = len(cycles) - 1
        for i in beacons:
            idx[i] = lo; owner[i] = ci

    # Haze along the skyline: a soft lighter band drifting left to right across the lower sky, on a phase by x.
    N = 24
    hz = [i for i in range(w * h) if owner[i] is None and fam[i] and sky_line - 14 <= i // w <= sky_line + 2]
    if hz:
        counts = {}
        for i in hz:
            counts[idx[i]] = counts.get(idx[i], 0) + 1
        tiers = sorted(counts, key=counts.get, reverse=True)[:3]
        for k, base in enumerate(tiers):
            pts = [i for i in hz if idx[i] == base]
            if len(pts) < 20:
                continue
            c0 = pal[base]
            # Faint and wide: a strong, narrow band read as a lighter box in the sky.
            bump = lambda i: max(0.0, math.sin(math.pi * i / 14)) if i < 14 else 0.0
            lo = reserve('haze-%d' % k, N, [tuple(min(1, v * (1 + 0.07 * bump(i)) + 0.003 * bump(i)) for v in c0) for i in range(N)], rate=N / 16)
            ci = len(cycles) - 1
            for i in pts:
                x = i % w
                y = i // w
                # Slanted, and nudged by a hash, so the band has no straight edge.
                jit = ((x * 7919 + y * 104729) % 97) / 97 * 0.06
                idx[i] = lo + int(((1 - x / w) + (y - sky_line) * 0.01 + jit) * N) % N; owner[i] = ci

    # Stars: a few faint points in the upper sky twinkle, each at its own moment.
    # Stars brighten and dim right down to the sky, each at its own moment (founder: "stars dimming").
    N = 20
    skyC = mean([rgb[i] for i in range(w * h) if i // w < sky_line * 0.6])
    star = lambda k: tuple(min(1, v * (1 + 2.4 * k) + 0.1 * k) for v in skyC)
    lo = reserve('stars', N, [star(max(0.0, math.sin(math.pi * i / 12))) if i < 12 else skyC for i in range(N)], rate=N / 5)
    ci = len(cycles) - 1
    for _ in range(round(w * h / 450)):
        x, y = rnd.randrange(w), rnd.randrange(int(sky_line * 0.75))
        i = y * w + x
        if owner[i] is None:
            idx[i] = lo + rnd.randrange(N); owner[i] = ci

    os.makedirs(out, exist_ok=True)
    png(os.path.join(out, 'art.png'), w, h, [idx[y * w:(y + 1) * w] for y in range(h)], 3, palette[:nxt[0]])
    png(os.path.join(out, 'first.png'), w, h, [[v for x in range(w) for v in palette[idx[y * w + x]]] for y in range(h)], 2)
    if work:
        # For EffectCraft: the base layer and one phase map per cycle (grey on each step's palette stop).
        os.makedirs(work, exist_ok=True)
        png(os.path.join(work, 'base.png'), w, h, [[v for x in range(w) for v in palette[idx[y * w + x]]] for y in range(h)], 2)
        for n, c in enumerate(cycles):
            cnt = c['high'] - c['low'] + 1
            rows = []
            for y in range(h):
                r = []
                for x in range(w):
                    i = idx[y * w + x]
                    if c['low'] <= i <= c['high']:
                        g = int(round((i - c['low']) / cnt * 255))
                        r += [g, g, g, 255]
                    else:
                        r += [0, 0, 0, 0]
                rows.append(r)
            png(os.path.join(work, 'cycle-%d.png' % n), w, h, rows, 6)
        with open(os.path.join(work, 'scene.json'), 'w') as f:
            json.dump(dict(width=w, height=h, palette=palette[:nxt[0]], cycles=cycles), f, separators=(',', ':'))
    with open(os.path.join(out, 'scene.json'), 'w') as f:
        json.dump(dict(width=w, height=h, palette=palette[:nxt[0]], cycles=cycles), f, separators=(',', ':'))
    print(shape, w, 'x', h, 'colours', nxt[0], [(c['name'], sum(1 for i in idx if c['low'] <= i <= c['high'])) for c in cycles])


if __name__ == '__main__':
    frame = sys.argv[1]
    work = sys.argv[sys.argv.index('--work') + 1] if '--work' in sys.argv else None
    for shape in SHAPES:
        main(frame, shape, os.path.join('public', 'scene', 'pixel', 'skyline', shape), work and os.path.join(work, shape))
