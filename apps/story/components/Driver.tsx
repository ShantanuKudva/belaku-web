'use client';
// Joins the scroll position to the page's words and the header lantern. It never sets the scroll
// position: it only reads it. The canvas has its own eased timeline (StageHost loads it, and Rig
// steps it); here the pinned beat follows the real scroll, so the words are never late. In stills
// mode it only sets the active beat and the lantern as each beat passes.
import { useEffect } from 'react';
import { BEATS, lanternLit } from '../lib/beats';
import { timeAt } from '../lib/timeline';

const root = () => document.documentElement;

function setActive(sections: HTMLElement[], index: number) {
  sections.forEach((s, i) => {
    if (i === index) s.setAttribute('data-active', '');
    else s.removeAttribute('data-active');
  });
  root().dataset.beat = BEATS[index].id;
  root().dataset.lantern = lanternLit(BEATS[index].id) ? 'on' : 'off';
}

export function Driver() {
  useEffect(() => {
    const sections = Array.from(document.querySelectorAll<HTMLElement>('#story .beat'));
    const unit = document.getElementById('unit') as HTMLElement;
    let stop = () => {};

    // Light the header lantern once the page has painted.
    const lightUp = requestAnimationFrame(() => requestAnimationFrame(() => delete root().dataset.boot));

    if (root().dataset.mode === 'live') stop = runLive(sections, unit);
    else stop = runStills(sections);

    return () => {
      cancelAnimationFrame(lightUp);
      stop();
    };
  }, []);
  return null;
}

function runStills(sections: HTMLElement[]): () => void {
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) if (e.isIntersecting) setActive(sections, sections.indexOf(e.target as HTMLElement));
    },
    { threshold: 0.5 },
  );
  sections.forEach((s) => io.observe(s));
  setActive(sections, 0);
  return () => io.disconnect();
}

function runLive(sections: HTMLElement[], unit: HTMLElement): () => void {
  let screenPx = unit.offsetHeight || window.innerHeight;
  let index = -1;
  // The pinned beat comes from the real scroll position, read when it changes.
  const onScroll = () => {
    const at = timeAt(window.scrollY, screenPx, BEATS);
    if (at.index !== index) {
      index = at.index;
      setActive(sections, index);
    }
  };
  const onResize = () => {
    screenPx = unit.offsetHeight || window.innerHeight;
    onScroll();
  };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onResize);
  return () => {
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onResize);
  };
}
