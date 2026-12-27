// Writes the web assets from their sources, which live outside the repository (the stills and the
// painted lantern are kept in belaku-film-work).
// Run from the repository's root, with BELAKU_REPO set to a checkout of the app:
//   node apps/story/make-assets.mjs                         the header lantern, from the app's artwork
//   node apps/story/make-assets.mjs <dir with the sources>  also the scene stills and the lantern's files
// <dir> holds table.jpg, street.jpg, 4-crossing-plate2.jpg, 6-metro.jpg, rice_paper_tile.webp and a cluster/
// folder with metro.spz and metro-path.json.
// Two things come from inside the repository and are always written: the header lantern, and the 3D
// lantern's mesh (copied from source/lantern) and the app's face
// (trimmed to the sections the page plays).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { eyeLights, trimFace } from './face-trim.mjs';
import { lanternNumbers } from './lantern-numbers.mjs';
import { RIBS_HEIGHT, RIBS_WIDTH, ribsMap } from './ribs-map.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const pub = path.join(here, 'public');
// The app's own repository, which is private: the lantern's artwork comes from it.
const app = process.env.BELAKU_REPO ?? path.join(here, '../../../belaku');
const mascot = path.join(app, 'services/ios/Mascot');

// The header shows the lantern at 34 by 40 CSS px; twice that covers a 2x screen.
for (const name of ['lit', 'unlit']) {
  await sharp(path.join(mascot, `lantern-${name}.webp`)).resize({ height: 80 }).webp({ quality: 85 }).toFile(path.join(pub, `lantern-${name}-s.webp`));
}

// The loader's three lantern pictures are the app's own: the unlit and lit photographs from the Lantern
// package, and the smiling lantern with its glow from the design system's brand assets. They show at
// about 190 CSS px wide at most, so 420 px (600 for the smiling one, whose glow is wide) covers a 2x screen.
const kit = path.join(app, 'services/ios/Kit/Sources/DesignSystem/Resources/Kit.xcassets/Brand/lantern-happy.imageset');
const lanternRes = path.join(app, 'services/ios/Lantern/Sources/Lantern/Resources');
for (const [name, from] of [['unlit', 'lantern-unlit.webp'], ['lit', 'lantern-lit.webp']]) {
  await sharp(path.join(lanternRes, from)).resize({ width: 420 }).webp({ quality: 82 }).toFile(path.join(pub, `loader-${name}.webp`));
}
await sharp(path.join(kit, 'lantern-happy.png')).resize({ width: 600 }).webp({ quality: 82 }).toFile(path.join(pub, 'loader-happy.webp'));
// The intro's hand photographs are 1321 px square in the app and show at about 150 CSS px (a third of
// the app's size, at the lantern's header size, twice over); 300 px covers a 2x screen.
for (const name of ['hand-holding', 'hand-letting-go']) {
  await sharp(path.join(lanternRes, `${name}.webp`)).resize(300, 300).webp({ quality: 82, alphaQuality: 90 }).toFile(path.join(pub, `${name}.webp`));
}

// The 3D lantern's mesh is the committed one, so the page never carries an older copy.
await fs.mkdir(path.join(pub, 'scene'), { recursive: true });
await fs.copyFile(path.join(here, 'source/lantern/lantern.glb'), path.join(pub, 'scene', 'lantern.glb'));

// The paper's rib and seam map, drawn from the mesh's own numbers (build_lantern.py).
const { ribV, panels } = lanternNumbers();
await sharp(Buffer.from(ribsMap({ ribV, panels })), { raw: { width: RIBS_WIDTH, height: RIBS_HEIGHT, channels: 1 } }).webp({ quality: 90 }).toFile(path.join(pub, 'scene', 'paper_ribs.webp'));

// The app's own face, from the iPhone app's resources, cut to the sections the page plays: the eyes
// and the mouth are 0.25 MB and 1.3 MB with every expression in them.
const lottie = path.join(app, 'services/ios/Lantern/Sources/Lantern/Resources');
await fs.mkdir(path.join(pub, 'scene', 'face'), { recursive: true });
for (const part of ['eyes', 'mouth']) {
  const data = JSON.parse(await fs.readFile(path.join(lottie, `guide-${part}.json`), 'utf8'));
  await fs.writeFile(path.join(pub, 'scene', 'face', `guide-${part}.json`), JSON.stringify(trimFace(data)));
  // The small lights in the eyes, made from the eyes themselves.
  if (part === 'eyes') await fs.writeFile(path.join(pub, 'scene', 'face', 'guide-eye-lights.json'), JSON.stringify(eyeLights(trimFace(data))));
}

const src = process.argv[2];
if (src) {
  // A scene still comes at two widths: the desktop one, and a small one for a phone, which the stage
  // picks by viewport so a phone never downloads the large one.
  // The desktop table still is stills/table.webp, which beat 1 already downloaded, so only its small
  // one is made here.
  for (const name of ['table', 'street']) {
    const img = sharp(path.join(src, `${name}.jpg`));
    if (name !== 'table') await img.clone().resize({ width: 1920 }).webp({ quality: 78 }).toFile(path.join(pub, 'scene', `${name}.webp`));
    await img.clone().resize({ width: 1024 }).webp({ quality: 72 }).toFile(path.join(pub, 'scene', `${name}-s.webp`));
  }
  // The lantern's paper is tiled twice across a 2048 by 1024 canvas, each tile drawn at 1024.
  // The second cluster's two stills at the same two widths: the crossing with its walkers painted out, and the
  // metro, which stands in until its splat has loaded. Both are only fetched as she nears them.
  for (const [name, file] of [['crossing', '4-crossing-plate2.jpg'], ['metro', '6-metro.jpg']]) {
    const img = sharp(path.join(src, file));
    await img.clone().resize({ width: 1920 }).webp({ quality: 78 }).toFile(path.join(pub, 'scene', `${name}.webp`));
    await img.clone().resize({ width: 1024 }).webp({ quality: 72 }).toFile(path.join(pub, 'scene', `${name}-s.webp`));
  }
  // The metro's splat and the camera path it was filmed on go over as they are: the SPZ is already compressed.
  for (const file of ['metro.spz', 'metro-path.json']) await fs.copyFile(path.join(src, 'cluster', file), path.join(pub, 'scene', file));
  await sharp(path.join(src, 'rice_paper_tile.webp')).resize(1024, 1024).webp({ quality: 80 }).toFile(path.join(pub, 'scene', 'rice_paper_tile.webp'));
}
