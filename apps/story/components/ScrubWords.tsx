'use client';
// One beat's words, scrubbed by scroll letter by letter (section 11, "Scrubbed words (#1007)").
// The server renders the plain text. In live mode the client splits it into grapheme clusters, once,
// and from then on only writes styles straight to the spans each frame: React is not re-rendered.
// Screen readers get the whole text from a visually hidden span; the letters are aria-hidden.
import { Fragment, useLayoutEffect, useRef, useSyncExternalStore, type ReactNode, type Ref } from 'react';
import { BEATS } from '../lib/beats';
import { blockProgress, labelState, letterState, riseOpacity, riseState, splitWords, wantsScrub, windowsFor } from '../lib/letters';
import { FOOTNOTE_MARK, WORDS } from '../lib/words';
import { addBlock, progressIn } from './wordsClock';

/** The text as unbroken words of letters, beside the whole text for assistive tech. */
function Letters({ text }: { text: string }) {
  return (
    <>
      <span className="sr">{text}</span>
      <span className="sp" aria-hidden="true">
        {splitWords(text).map((w, wi) => (
          <Fragment key={wi}>
            {wi > 0 ? ' ' : null}
            <span className="w">
              {w.map((g, gi) => (
                <span className="c" aria-hidden="true" key={gi}>{g}</span>
              ))}
            </span>
          </Fragment>
        ))}
      </span>
    </>
  );
}

/** The words of beat `id`. With `split` false they are plain text, which is what the server sends. */
export function ScrubWordsView({ id, split, rootRef }: { id: string; split: boolean; rootRef?: Ref<HTMLDivElement> }) {
  const w = WORDS[id];
  if (!w) return null;
  const [under, note] = (w.under ?? '').split(FOOTNOTE_MARK);
  const Head = id === '1' ? 'h1' : 'h2';
  const text = (s: string): ReactNode => (split ? <Letters text={s} /> : s);
  // A line under the headline rises from behind a mask: the paragraph is the mask, its span the line.
  const line = (s: string, k: number): ReactNode => (split ? <span className="rise" data-k={k}>{s}</span> : s);
  return (
    <div className="words" data-words={id} ref={rootRef}>
      {w.label ? <p className="label" data-split="label">{text(w.label)}</p> : null}
      {w.headline ? <Head data-split="head">{text(w.headline)}</Head> : null}
      {under ? <p className={split ? 'under mask' : 'under'}>{line(under, 0)}</p> : null}
      {note ? <p className={split ? 'note mask' : 'note'}>{line(note, 1)}</p> : null}
    </div>
  );
}

const subscribeNothing = () => () => {};
const scrubbing = () =>
  wantsScrub({ mode: document.documentElement.dataset.mode, reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches });

export function ScrubWords({ id }: { id: string }) {
  // False on the server and for the first render, then the client's answer, before the first paint.
  const split = useSyncExternalStore(subscribeNothing, scrubbing, () => false);
  const root = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const el = root.current;
    if (!split || !el) return;
    const index = BEATS.findIndex((b) => b.id === id);
    const wide = windowsFor(index, BEATS);
    const tall = windowsFor(index, BEATS, true);
    const group = (sel: string) => Array.from(el.querySelectorAll<HTMLElement>(sel));
    const label = group('[data-split="label"] .c');
    const head = group('[data-split="head"] .c');
    const labelBox = group('[data-split="label"] .sp');
    const rises = group('.rise');
    const denom = (n: number) => Math.max(1, n - 1);
    let hidden: boolean | null = null;
    let lastOut = '';
    // Each style is written only when it changes, so a still frame costs the browser nothing.
    const last = new WeakMap<HTMLElement, { o?: string; t?: string }>();
    const set = (e: HTMLElement, o: string | null, t: string | null) => {
      const was = last.get(e) ?? {};
      if (o !== null && was.o !== o) e.style.opacity = was.o = o;
      if (t !== null && was.t !== t) e.style.transform = was.t = t;
      last.set(e, was);
    };
    // Rounded so a letter at rest stops changing; a thousandth is far below a pixel.
    const r3 = (v: number) => Math.round(v * 1000) / 1000;

    return addBlock({
      apply(t) {
        const { pin, pout } = blockProgress(progressIn(t, index), window.innerHeight > window.innerWidth || window.innerHeight < 500 ? tall : wide);
        // Outside both windows nothing shows, so nothing is drawn.
        const visible = pin > 0 && pout < 1;
        if (hidden !== !visible) {
          hidden = !visible;
          el.style.visibility = visible ? 'visible' : 'hidden';
        }
        if (!visible) return;
        // How far the out window has run, for anything drawn with the block's letters (beat 1's shade).
        const out = String(r3(pout));
        if (out !== lastOut) el.style.setProperty('--pout', (lastOut = out));
        label.forEach((c, i) => set(c, String(r3(labelState(i / denom(label.length), pin, pout).opacity)), null));
        const x = r3(labelState(0, pin, pout).x);
        labelBox.forEach((b) => set(b, null, `translate3d(${x}em,0,0)`));
        head.forEach((c, i) => {
          const s = letterState(i / denom(head.length), pin, pout);
          set(c, String(r3(s.opacity)), `translate3d(${r3(s.x)}ex,0,0)`);
        });
        rises.forEach((r) => {
          const k = Number(r.dataset.k);
          set(r, String(r3(riseOpacity(k, pin, pout))), `translate3d(0,${r3(riseState(k, pin, pout))}em,0)`);
        });
      },
    });
  }, [split, id]);

  return <ScrubWordsView id={id} split={split} rootRef={root} />;
}
