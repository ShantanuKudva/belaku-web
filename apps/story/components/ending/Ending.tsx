'use client';
// The map ending (#1390; docs/adr/landing-and-waitlist.md section 11, "The map ending (#1390)"): the skyline's lights
// travel to the street lights of a map, the map sharpens, and the scroll takes one trip home across it. Two canvases
// under plain HTML. What shows at each moment comes from lib/map-ending.ts and lib/trip-home.ts; this draws it, writing
// styles straight to the elements that move and re-rendering only when the leg, the reports or the card change.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { makeCityLights, paintLights, type CityLights } from '../../lib/city-lights';
import { CREDIT, MODE_COLOUR, decodeMap, type MapFile, type Mode } from '../../lib/map';
import { drawPixelMap, drawSharpMap } from '../../lib/map-draw';
import { dropTo, FINISHED, LIVE, LIGHTS, SHARP_WIDTHS, mapAt, mapFrom, sharpStep, slideTo } from '../../lib/map-ending';
import { fit } from '../../lib/ease';
import { come, isPage, pinAt } from '../../lib/phone-show';
import { local } from '../../lib/preload';
import { skylineFiles } from '../../lib/pixel-skyline';
import { GRID, REPORT_NAMES, makeTrip, otherReports, pointAt, tripAt, type MapReport, type Trip } from '../../lib/trip-home';
import { asOnStage } from '../../lib/stage-look';
import { addBlock } from '../wordsClock';
import { HOUSE_ICON, Icon, MODE_ICONS, REPORT_ICONS } from './icons';
import './ending.css';

const MODE_NAMES: Record<Mode, string> = { walk: 'Walk', bus: 'Bus', metro: 'Metro', auto: 'Auto' };
/** The most pixels across the sharp map is drawn at: past this a phone's memory goes on detail nobody sees. */
const SHARP_MAX = 2560;

type Art = { lights: CityLights; sharp: HTMLCanvasElement; trip: Trip; others: MapReport[] };
type Shown = { live: boolean; leg: number; /** How far she has come, in stops passed. */ passed: number; stop: number; home: boolean };

const place = (p: { x: number; y: number }): CSSProperties => ({ left: `${(p.x / GRID.width) * 100}%`, top: `${(p.y / GRID.height) * 100}%` });

async function loadArt(): Promise<Art> {
  const image = new Image();
  image.src = local(skylineFiles('wide').first);
  const [file] = await Promise.all([fetch(local('/scene/map.json')).then((r) => (r.ok ? (r.json() as Promise<MapFile>) : Promise.reject(new Error('map')))), image.decode()]);
  const c = document.createElement('canvas');
  c.width = GRID.width;
  c.height = GRID.height;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.drawImage(image, 0, 0, GRID.width, GRID.height);
  const city = g.getImageData(0, 0, GRID.width, GRID.height).data;
  const map = decodeMap(file);
  const { pixels, lamps } = drawPixelMap(map);
  const wide = Math.max(window.innerWidth, (window.innerHeight * GRID.width) / GRID.height);
  const across = wide * window.devicePixelRatio;
  const seen = [window.innerWidth / wide, (window.innerHeight * GRID.width) / GRID.height / wide] as const;
  return {
    lights: makeCityLights(asOnStage(city, GRID.width, GRID.height, seen), pixels, lamps, GRID.width, GRID.height),
    sharp: drawSharpMap(map, lamps, Math.min(SHARP_MAX, Math.round(across))),
    trip: makeTrip(map),
    others: otherReports(Object.values(map.roads).flat()),
  };
}

export default function Ending({ still }: { still: boolean }) {
  const [art, setArt] = useState<Art | null>(null);
  useEffect(() => {
    let alive = true;
    loadArt().then((a) => { if (alive) setArt(a); }, () => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return art ? <MapEnding art={art} still={still} /> : null;
}

function MapEnding({ art, still }: { art: Art; still: boolean }) {
  const { trip, others } = art;
  const box = useRef<HTMLDivElement>(null);
  const near = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLDivElement>(null);
  const pixels = useRef<HTMLCanvasElement>(null);
  const sharp = useRef<HTMLCanvasElement>(null);
  const marker = useRef<HTMLDivElement>(null);
  const ridden = useRef<(SVGPolylineElement | null)[]>([]);
  const drawn = useRef({ lights: -1, step: -2 });
  const [shown, setShown] = useState<Shown>({ live: false, leg: 0, passed: 0, stop: -1, home: false });
  const [hover, setHover] = useState<MapReport | null>(null);

  const draw = useCallback((t: number) => {
    const root = box.current;
    const pic = picture.current;
    if (!root || !pic || !pixels.current || !sharp.current) return;
    const s = still ? FINISHED : mapAt(t);
    root.style.opacity = String(s.opacity);
    // The page the phone opens into covers it (#1391).
    const seen = s.opacity > 0 && (still || !isPage(t));
    root.style.visibility = seen ? 'visible' : 'hidden';
    if (!seen) return;
    // The map closes in on Home and darkens as the phone grows out of the pin.
    const c = still ? 0 : come(t);
    if (near.current) {
      const [hx, hy] = pinAt(root.offsetWidth, root.offsetHeight);
      near.current.style.transformOrigin = `calc(50% + ${hx}px) calc(50% + ${hy}px)`;
      near.current.style.transform = c > 0 ? `scale(${1 + c * 1.1})` : '';
    }
    root.style.setProperty('--dim', String(c * 0.84));
    const live = s.live && c < 0.6;

    // The skyline has the stage's own darkened corners; the map's deeper ones come up with it.
    root.style.setProperty('--map', String(s.lights));
    if (drawn.current.lights !== s.lights) {
      drawn.current.lights = s.lights;
      const g = pixels.current.getContext('2d') as CanvasRenderingContext2D;
      const out = g.createImageData(GRID.width, GRID.height);
      paintLights(art.lights, s.lights, out.data);
      g.putImageData(out, 0, 0);
    }
    const step = sharpStep(s.sharp);
    if (drawn.current.step !== step) {
      drawn.current.step = step;
      const c = sharp.current;
      c.hidden = step < 0;
      if (step >= 0) {
        c.width = Math.min(art.sharp.width, SHARP_WIDTHS[step]);
        c.height = Math.round((c.width * GRID.height) / GRID.width);
        const g = c.getContext('2d') as CanvasRenderingContext2D;
        g.imageSmoothingQuality = 'high';
        g.drawImage(art.sharp, 0, 0, c.width, c.height);
      }
    }

    const at = tripAt(trip, s.trip);
    const me = pointAt(trip.points, at.at);
    if (marker.current) Object.assign(marker.current.style, place(me));
    trip.legs.forEach((l, i) => {
      const line = ridden.current[i];
      if (!line) return;
      const pts = i > at.leg ? [] : trip.points.filter((p) => p.leg === i && p.at <= at.at).map((p) => `${p.x},${p.y}`);
      if (i === at.leg) pts.push(`${me.x},${me.y}`);
      line.setAttribute('points', pts.join(' '));
    });
    // A window narrower than the picture first slides to the start as the map sharpens, then follows her.
    const settled = s.live ? 1 : fit(t - mapFrom(), LIGHTS[1], LIVE, 0, 1, (k) => k * k * (3 - 2 * k));
    const start = slideTo(trip.points[0].x / GRID.width, pic.offsetWidth, root.offsetWidth);
    const slide = s.live ? slideTo(me.x / GRID.width, pic.offsetWidth, root.offsetWidth) : start * settled;
    root.style.setProperty('--slide', `${slide}px`);
    // One shorter than the picture moves down with it, so Home's pin is whole.
    root.style.setProperty('--drop', `${settled * dropTo(trip.points[trip.points.length - 1].y / GRID.height, pic.offsetHeight, root.offsetHeight)}px`);

    const next: Shown = { live, leg: at.leg, passed: trip.stops.filter((p) => p.at <= at.at + 1e-6).length, stop: at.stop ? trip.stops.indexOf(at.stop) : -1, home: at.at >= trip.length - 0.5 };
    setShown((was) => ((Object.keys(next) as (keyof Shown)[]).every((k) => was[k] === next[k]) ? was : next));
  }, [art, still, trip]);

  useLayoutEffect(() => {
    drawn.current = { lights: -1, step: -2 };
    if (!still) {
      // The stage may rest once this covers it (components/Stage.tsx).
      document.documentElement.dataset.ending = 'ready';
      const stop = addBlock({ apply: draw });
      return () => {
        stop();
        delete document.documentElement.dataset.ending;
      };
    }
    const again = () => draw(0);
    again();
    window.addEventListener('resize', again);
    return () => window.removeEventListener('resize', again);
  }, [draw, still]);

  const card = shown.live ? (hover ?? trip.stops[shown.stop] ?? null) : null;
  const mode = trip.legs[shown.leg].mode;
  const report = (r: MapReport, key: string, cls: string) => (
    <div key={key} className={`report ${cls}${card === r ? ' on' : ''}`} style={place(r)} onPointerEnter={() => setHover(r)} onPointerLeave={() => setHover(null)}>
      <Icon d={REPORT_ICONS[r.kind]} />
    </div>
  );

  return (
    <div className="ending" ref={box} data-live={shown.live || undefined} style={{ visibility: 'hidden' }} aria-hidden="true">
      <div className="near" ref={near}>
        <div className="picture" ref={picture}>
          <canvas className="pixels" ref={pixels} width={GRID.width} height={GRID.height} />
          <canvas className="sharp" ref={sharp} hidden />
          <svg className="route" viewBox={`0 0 ${GRID.width} ${GRID.height}`} preserveAspectRatio="none">
            {trip.legs.map((l, i) => (
              <polyline key={i} className="way" stroke={MODE_COLOUR[l.mode]} points={trip.points.filter((p) => p.leg === i).map((p) => `${p.x},${p.y}`).join(' ')} />
            ))}
            {trip.legs.map((l, i) => (
              <polyline key={i} className="ridden" stroke={MODE_COLOUR[l.mode]} style={{ color: MODE_COLOUR[l.mode] }} ref={(e) => { ridden.current[i] = e; }} />
            ))}
          </svg>
        </div>
        <div className="edges" />
        <div className="picture over">
          {others.map((r, i) => report(r, `o${i}`, 'other'))}
          {trip.stops.map((r, i) => report(r, `s${i}`, i < shown.passed ? 'met' : 'ahead'))}
          <End at={trip.points[0]} name="Start" colour={MODE_COLOUR.walk} />
          <End at={trip.points[trip.points.length - 1]} name="Home" colour="#ffb84d" icon={HOUSE_ICON} arrived={shown.home} />
          <div className="marker" ref={marker} data-mode={mode} style={{ '--c': MODE_COLOUR[mode] } as CSSProperties}>
            <Icon d={MODE_ICONS[mode]} />
          </div>
          {card ? <Card report={card} below={'below' in card && card.below === true} /> : null}
        </div>
      </div>
      <div className="dim" />
      <div className="legs">
        {trip.legs.map((l, i) => (
          <span key={i} className={i === shown.leg ? 'leg on' : 'leg'} style={{ '--c': MODE_COLOUR[l.mode] } as CSSProperties}>
            <Icon d={MODE_ICONS[l.mode]} />
            <span className="name">{MODE_NAMES[l.mode]}</span>
          </span>
        ))}
      </div>
      <p className="credit">{CREDIT}</p>
    </div>
  );
}

function End({ at, name, colour, icon, arrived = false }: { at: { x: number; y: number }; name: string; colour: string; icon?: string; arrived?: boolean }) {
  return (
    <div className={arrived ? 'end arrived' : 'end'} data-end={name} style={{ ...place(at), '--c': colour } as CSSProperties}>
      <div className="foot" />
      <div className="drop">
        <svg viewBox="0 0 40 48" aria-hidden="true">
          <path d="M20 47C16 40 1.5 32 1.5 20a18.5 18.5 0 0 1 37 0C38.5 32 24 40 20 47Z" fill={colour} stroke="#0b0f1a" strokeWidth="2" />
        </svg>
        <div className="mark">{icon ? <Icon d={icon} /> : <i />}</div>
      </div>
      <div className="name">{name}</div>
    </div>
  );
}

/** What a report says. It goes above its place, or below when the report is under the road or near the top, and never past the window's sides. */
function Card({ report, below }: { report: MapReport; below: boolean }) {
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const c = el.current;
    const pic = c?.parentElement;
    if (!c || !pic) return;
    const r = pic.getBoundingClientRect();
    const x = r.left + (report.x / GRID.width) * r.width;
    const y = r.top + (report.y / GRID.height) * r.height;
    const left = Math.min(Math.max(x - 90, 8), window.innerWidth - c.offsetWidth - 10);
    // Under it, unless that would run into the strip of legs at the bottom, as on a phone on its side.
    const under = (below || y < 140) && y + 26 + c.offsetHeight < window.innerHeight - 74;
    const top = under || y - c.offsetHeight - 26 < 8 ? y + 26 : y - c.offsetHeight - 26;
    c.style.left = `${left - r.left}px`;
    c.style.top = `${top - r.top}px`;
  }, [report, below]);
  return (
    <div className="card" ref={el}>
      <div className="quiet">Around here</div>
      <b><Icon d={REPORT_ICONS[report.kind]} />{REPORT_NAMES[report.kind]}</b>
      <div>{report.several ? 'Confirmed by several people' : '1 report'}</div>
      <div className="quiet">{report.age}</div>
    </div>
  );
}
