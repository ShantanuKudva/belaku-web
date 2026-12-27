#!/usr/bin/env python3
"""The pixel table in EffectCraft: the reference the page's colour cycling is checked against (#1381).

    python3 pixel/effectcraft.py <work dir>/<shape>      (after make_pixel_table.py --work <work dir>)

Writes <scene dir>/table.ecproj: one comp, "Table", at the art's own size, 12 s at 30 fps.
base.png is the bottom layer; above it one layer per cycle, its phase map, with a Colorama:
phase from intensity, a custom palette of the range's colours, Interpolate Palette on (which,
with each step's grey on its stop, is Huckaby's blend shift), and Phase Shift, in degrees,
driven by an expression from the cycle's rate or sine. JSX makes the layers and effects;
the CLI sets the parameters, as services/ios/Mascot/effectcraft/build-guide.sh does.
"""
import json, os, subprocess, sys

CLI = os.environ.get('EFFECTCRAFT', 'effectcraft-cli')
d = os.path.abspath(sys.argv[1])
s = json.load(open(os.path.join(d, 'scene.json')))
W, H, DUR, FPS = s['width'], s['height'], 12, 30
proj = os.path.join(d, 'table.ecproj')
if os.path.exists(proj):
    os.remove(proj)

js = ['var comp = app.project.items.addComp("Table", %d, %d, 1, %d, %d);' % (W, H, DUR, FPS),
      'function lay(f, name) { var it = app.project.importFile(new ImportOptions(new File(%s + "/" + f)));'
      ' var l = comp.layers.add(it); l.name = name; return l; }' % json.dumps(d),
      'lay("base.png", "Base");']
for n, c in enumerate(s['cycles']):
    js += ['var l = lay("cycle-%d.png", %s);' % (n, json.dumps(c['name'])),
           'l.property("Effects").addProperty("ec.color.colorama");']
js.append('app.project.save(new File(%s));' % json.dumps(proj))
open(os.path.join(d, 'table.jsx'), 'w').write('\n'.join(js))
subprocess.run([CLI, 'script', os.path.join(d, 'table.jsx')], check=True, capture_output=True, cwd=d)


def put(layer, path, value, expr=None):
    cmd = [CLI, 'set', 'Table', layer, path, json.dumps(value), '--project', proj, '--save']
    if expr:
        cmd += ['--expression', expr]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        sys.exit('set %s %s failed: %s' % (layer, path, r.stderr or r.stdout))


for c in s['cycles']:
    N = c['high'] - c['low'] + 1
    stops = ' '.join('%s:%s' % (round(i / N, 6), ','.join(str(round(v / 255, 6)) for v in s['palette'][c['low'] + i]))
                     for i in range(N))
    if 'rate' in c:
        expr = 'time * %r' % (c['rate'] / N * 360)
    else:
        sn = c['sine']
        expr = '%r * Math.sin(2 * Math.PI * (time / %r + %r))' % (sn['amp'] / N * 360, sn['period'], sn['phase'])
    put(c['name'], 'effects/#1/outputCycle/usePresetPalette', 8)      # Custom
    put(c['name'], 'effects/#1/outputCycle/palette', stops)
    put(c['name'], 'effects/#1/outputCycle/interpolatePalette', True)
    put(c['name'], 'effects/#1/inputPhase/phaseShift', 0, expr)
print('wrote', proj)
