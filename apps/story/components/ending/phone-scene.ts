// The 3D phone (#1391): the model, its light, and the shader that lays the app's screens on its display. It draws what
// lib/phone-show.ts says and decides nothing. One unit is one pixel at the depth of the page.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { ISLAND, PHONE_SCREENS, creamAt, type Face, type Layout } from '../../lib/phone-show';
import { local } from '../../lib/preload';

// As in Stage.tsx: read from memory once the loader has the files there.
THREE.DefaultLoadingManager.setURLModifier(local);

const FOLDER = '/scene/phone';
/** How far the eye is from the page, in px. */
const EYE = 1600;
const CREAM = '#f5efe2';

/** Lengths in the shader are in display widths, or in points on a 390 point screen where it says so. */
const PARS = /* glsl */ `
uniform float wash, tall, slide, zoom, wide, high, open;
uniform sampler2D liveA, liveB, over;
uniform vec3 paper;
uniform vec4 crop;
`;
const PICTURE = /* glsl */ `
// A black border runs round the picture, with the display's own rounded corners.
vec2 at = (vMapUv - crop.xy) / crop.zw, box = vec2(1.0, tall), rim = vec2(0.026);
vec2 p = abs((at - 0.5) * box) - (box * 0.5 - rim) + 0.118;
float edge = length(max(p, 0.0)) + min(max(p.x, p.y), 0.0) - 0.118, soft = fwidth(edge);
vec2 inside = clamp(((at - 0.5) * box / (box - rim * 2.0) + 0.5), 0.0, 1.0);
float points = 390.0 * (box.y - rim.y * 2.0) / (box.x - rim.x * 2.0);
// iOS's push: the new screen comes in from the right, the one under it moves a third as far and dims.
float side = inside.x - (1.0 - slide);
vec3 under = texture2D(map, vec2(min(inside.x + 0.3 * slide, 1.0), inside.y) * crop.zw + crop.xy).rgb * (1.0 - 0.1 * slide) * (1.0 - 0.16 * smoothstep(-0.07, 0.0, side) * step(0.001, slide));
vec3 come = texture2D(over, vec2(max(side, 0.0), inside.y) * crop.zw + crop.xy).rgb;
vec3 pic = side >= 0.0 && slide > 0.0 ? come : under;
// Leaving or opening the app: it shrinks towards its icon as the Home Screen settles behind it.
vec2 hs = clamp((inside - 0.5) / (1.0 + 0.14 * slide) + 0.5, 0.0, 1.0);
vec2 as = (inside - 0.5) / mix(0.2, 1.0, slide) + 0.5, q2 = abs((as - 0.5) * box) - box * 0.5 + 0.14;
float ring = length(max(q2, 0.0)) + min(max(q2.x, q2.y), 0.0) - 0.14;
vec3 app = texture2D(over, clamp(as, 0.0, 1.0) * crop.zw + crop.xy).rgb;
vec3 back = texture2D(map, hs * crop.zw + crop.xy).rgb * (1.0 - 0.35 * slide);
if (zoom > 0.5) pic = mix(back, app, (1.0 - smoothstep(-0.006, 0.006, ring)) * smoothstep(0.02, 0.4, slide));
// iOS clears the clock and the battery away while the trip is open: the wallpaper just under them covers their row.
float down = (1.0 - inside.y) * points;
vec3 clear = texture2D(map, vec2(inside.x, 1.0 - 52.0 / points) * crop.zw + crop.xy).rgb;
if ((zoom < 0.5 || slide < 0.01) && open > 0.0 && down < 52.0) pic = mix(pic, clear, smoothstep(0.0, 0.3, open));
// The trip outside the app, in points. Apple's continuous corner: longer than a circle's and flatter where it meets the
// sides. The short form stays a plain capsule.
vec2 pt = vec2((inside.x - 0.5) * 390.0, down - 6.0);
float rad = min(high * 0.5, ISLAND_RADIUS), ext = min(rad * 1.528, high * 0.5), n = -1.0 / log2(1.0 - 0.2929 * rad / ext);
vec2 q3 = abs(pt - vec2(0.0, high * 0.5)) - vec2(wide, high) * 0.5 + ext, c3 = max(q3, 0.0001) / ext;
float isl = pow(pow(c3.x, n) + pow(c3.y, n), 1.0 / n) * ext + min(max(q3.x, q3.y), 0.0) - ext, aa = fwidth(isl);
// What is inside grows with it, so nothing is cut off when the scroll stops half way.
float sa = max(0.01, min(1.0, wide / SHORT_W)), sb = max(0.01, min(wide / LONG_W, high / LONG_H));
vec2 ua = vec2(pt.x / (SHORT_W * sa) + 0.5, 0.5 - (pt.y - SHORT_H * 0.5) / (SHORT_H * sa)), ub = vec2(pt.x / (LONG_W * sb) + 0.5, 1.0 - pt.y / (LONG_H * sb));
vec3 ca = texture2D(liveA, ua).rgb, cb = texture2D(liveB, ub).rgb; // read outside the conditions, or the edges pick a wrong mip level
vec3 la = all(greaterThan(ua, vec2(0.0))) && all(lessThan(ua, vec2(1.0))) ? ca * smoothstep(150.0, 215.0, wide) * (1.0 - smoothstep(0.05, 0.4, open)) : vec3(0.0);
vec3 lb = all(greaterThan(ub, vec2(0.0))) && all(lessThan(ub, vec2(1.0))) ? cb * smoothstep(0.52, 0.85, open) : vec3(0.0);
if (wide > 1.0) pic = mix(la + lb, pic, smoothstep(-aa, aa, isl));
pic = mix(pic, paper, wash);
diffuseColor.rgb = mix(pic, vec3(0.004), smoothstep(-soft, soft, edge));
`;

const float = (n: number) => n.toFixed(1);

export type PhoneScene = {
  /** The display's size as shares of the phone's height. */
  display: { w: number; h: number };
  draw(pose: Layout, face: Face, t: number, vw: number, vh: number): void;
  dispose(): void;
};

export async function makePhoneScene(canvas: HTMLCanvasElement): Promise<PhoneScene> {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  const gone: { dispose(): void }[] = [renderer];
  const dispose = () => gone.forEach((g) => g.dispose());
  try {
    return await build(renderer, gone, dispose);
  } catch (e) {
    dispose();
    throw e;
  }
}

async function build(renderer: THREE.WebGLRenderer, gone: { dispose(): void }[], dispose: () => void): Promise<PhoneScene> {
  const load = async (file: string) => {
    const t = await new THREE.TextureLoader().loadAsync(`${FOLDER}/${file}.webp`);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    gone.push(t);
    return t;
  };
  const [gltf, liveA, liveB, ...screens] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${FOLDER}/phone.glb`),
    load('trip-short'),
    load('trip-open'),
    ...PHONE_SCREENS.map((s) => load(s.file)),
  ]);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 100, 6000);
  camera.position.z = EYE;
  // A soft room for the metal to reflect, a warm light from the lantern's side and a cool one from the night's.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = pmrem.fromScene(new RoomEnvironment(), 0.03);
  gone.push(pmrem, room);
  scene.environment = room.texture;
  scene.environmentIntensity = 0.75;
  const warm = new THREE.DirectionalLight('#ffc98a', 2.2);
  warm.position.set(-900, 700, 900);
  const cool = new THREE.DirectionalLight('#8fa6ff', 1.6);
  cool.position.set(1000, 200, -500);
  scene.add(warm, cool);

  const model = gltf.scene;
  model.rotation.y = Math.PI / 2;
  model.updateMatrixWorld(true);
  // The glass only adds reflections, which is far cheaper than real see-through glass.
  const shine = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  gone.push(shine);
  let shown: THREE.Mesh | null = null;
  /** The camera's parts in front of the display, which go as it opens. */
  const lens: THREE.Material[] = [];
  model.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const m = o.material as THREE.MeshStandardMaterial;
    gone.push(o.geometry as THREE.BufferGeometry, m);
    if (/^glass/.test(m.name)) o.material = shine;
    if (/^screen/.test(m.name)) shown = o as THREE.Mesh;
    if (/^metalframe/.test(m.name)) Object.assign(m, { metalness: 1, roughness: 0.32 });
    if (/^(Cube016|Circle013|Sphere013)/.test(o.name)) {
      const own = /^Cube016/.test(o.name) ? new THREE.MeshBasicMaterial({ color: 0 }) : m.clone();
      own.transparent = true;
      o.material = own;
      lens.push(own);
      gone.push(own);
    }
  });
  if (!shown) throw new Error('the phone model has no display');
  const panel = shown as THREE.Mesh;
  const box = new THREE.Box3().setFromObject(panel);
  const size = box.getSize(new THREE.Vector3());
  const mid = box.getCenter(new THREE.Vector3());

  // Lay each screen flat across the display, from the points' own places.
  const flat = panel.geometry.clone();
  gone.push(flat);
  const pos = flat.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(panel.matrixWorld);
    uv[i * 2] = (v.x - box.min.x) / size.x;
    uv[i * 2 + 1] = (v.y - box.min.y) / size.y;
  }
  flat.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  panel.geometry = flat;
  for (const t of screens) {
    const img = t.image as { width: number; height: number };
    const a = img.width / img.height;
    const b = size.x / size.y;
    if (b > a) {
      t.repeat.y = a / b;
      t.offset.y = 1 - t.repeat.y;
    } else {
      t.repeat.x = b / a;
      t.offset.x = (1 - t.repeat.x) / 2;
    }
    t.updateMatrix();
  }
  [...screens, liveA, liveB].forEach((t) => renderer.initTexture(t));

  const paper = new THREE.Color(CREAM);
  const first = screens[0];
  const u = {
    wash: { value: 0 }, slide: { value: 0 }, zoom: { value: 0 }, wide: { value: 0 }, high: { value: 37 }, open: { value: 0 },
    over: { value: first }, liveA: { value: liveA }, liveB: { value: liveB }, paper: { value: paper }, tall: { value: size.y / size.x },
    crop: { value: new THREE.Vector4(first.offset.x, first.offset.y, first.repeat.x, first.repeat.y) },
  };
  const face = new THREE.MeshBasicMaterial({ map: first, toneMapped: false, side: THREE.DoubleSide });
  face.defines = {
    ISLAND_RADIUS: float(ISLAND.radius), SHORT_W: float(ISLAND.short[0]), SHORT_H: float(ISLAND.short[1]), LONG_W: float(ISLAND.long[0]), LONG_H: float(ISLAND.long[1]),
  };
  face.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = PARS + sh.fragmentShader.replace('#include <map_fragment>', PICTURE);
  };
  panel.material = face;
  gone.push(face);

  // Behind the gap the camera sits in, so nothing inside the phone shows as the camera goes.
  const wellPlane = new THREE.PlaneGeometry(size.x * 0.42, size.y * 0.08);
  const wellColour = new THREE.MeshBasicMaterial({ color: 0, toneMapped: false });
  gone.push(wellPlane, wellColour);
  const well = new THREE.Mesh(wellPlane, wellColour);
  well.position.set(mid.x, box.max.y - size.y * 0.045, box.min.z - size.y * 0.0012);

  const all = new THREE.Box3().setFromObject(model);
  const high = all.max.y - all.min.y;
  const depth = (all.min.z + all.max.z) / 2;
  const off = new THREE.Vector3(-mid.x, -mid.y, -depth);
  model.position.copy(off);
  well.position.add(off);
  const inner = new THREE.Group();
  inner.add(model, well);
  inner.scale.setScalar(1 / high);
  const rig = new THREE.Group();
  rig.rotation.order = 'YXZ';
  rig.add(inner);
  scene.add(rig);
  const front = (box.max.z - depth) / high;
  const rad = Math.PI / 180;
  let sized = '';

  return {
    display: { w: size.x / high, h: size.y / high },
    draw(pose, f, t, vw, vh) {
      const dpr = Math.min(window.devicePixelRatio, 2);
      if (sized !== `${vw} ${vh} ${dpr}`) {
        sized = `${vw} ${vh} ${dpr}`;
        renderer.setPixelRatio(dpr);
        renderer.setSize(vw, vh, false);
        camera.aspect = vw / vh;
        camera.fov = (2 * Math.atan(vh / 2 / EYE)) / rad;
        camera.updateProjectionMatrix();
      }
      const wash = creamAt(t);
      // As it opens, the display itself is kept at the page's depth.
      rig.position.set(pose.x, -pose.y, -front * pose.high * wash);
      rig.scale.setScalar(pose.high);
      rig.rotation.set(0, pose.turn * rad, -pose.lean * rad);
      face.map = screens[f.low];
      u.over.value = screens[f.high];
      u.slide.value = f.k;
      u.zoom.value = f.zoom ? 1 : 0;
      u.wide.value = f.island.width;
      u.high.value = f.island.height;
      u.open.value = f.island.open;
      u.wash.value = wash;
      shine.opacity = 0.5 * (1 - wash);
      wellColour.color.set(0).lerp(paper, wash);
      lens.forEach((m) => {
        m.opacity = 1 - wash;
      });
      renderer.render(scene, camera);
    },
    dispose,
  };
}
