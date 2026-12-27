// The mesh's own numbers, read from build_lantern.py so the paper's map and the mesh cannot drift apart.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'source/lantern');

/** V of each rib's centre, bottom to top, and the counts of ribs and panels. */
export function lanternNumbers() {
  const code = 'import json, build_lantern as b; print(json.dumps({"ribV": b.rib_v_positions(), "ribs": b.RIBS, "panels": b.PANELS}))';
  const r = spawnSync('python3', ['-c', code], { cwd: dir, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`build_lantern.py could not be read: ${r.stderr}`);
  return /** @type {{ ribV: number[], ribs: number, panels: number }} */ (JSON.parse(r.stdout));
}
