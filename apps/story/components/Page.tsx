import type { CSSProperties } from 'react';
import { BEATS } from '../lib/beats';
import { Driver } from './Driver';
import { HOME_SCREEN, PHONE_BEATS, PHONE_SCREENS, phoneWords } from '../lib/phone-show';
import { EndingHost, PhoneHost } from './EndingHost';
import { IdleHint } from './IdleHint';
import { Header } from './Header';
import { Intro } from './Intro';
import { Loader } from './Loader';
import { CreamPage, PhoneStill, PhoneWords } from './PhoneWords';
import { ScrubWords } from './ScrubWords';
import { StageHost } from './StageHost';

/** Beat 1's still, which shows at once, before any script. Phone-shaped under 700 px. */
function TableStill() {
  return (
    <picture>
      <source media="(max-width: 700px)" srcSet="/stills/table-phone.webp" />
      <img id="first-still" src="/stills/table.webp" alt="" width={1920} height={1479} fetchPriority="high" decoding="async" />
    </picture>
  );
}

/** What stands behind a beat's words, besides the canvas. */
function plate(id: string) {
  if (id === '1') return <TableStill />;
  if (id === 'map') return <EndingHost />;
  if (id === 'end') return <CreamPage />;
  const i = (PHONE_BEATS as readonly string[]).indexOf(id);
  if (i < 0) return null;
  return (
    <>
      <PhoneStill file={PHONE_SCREENS[i].file} trip={i === HOME_SCREEN} />
      {i === 0 ? <PhoneHost /> : null}
    </>
  );
}

/**
 * Every word is in this HTML, so the page reads with scripts off. Without a mode on <html> each beat
 * is one screen over its plate (the stills layout); the head script makes it `live` and each beat
 * is then as many screens as its timeline needs.
 */
export function Page() {
  return (
    <>
      <Loader />
      <Header />
      <Intro />
      <main id="story">
        <StageHost />
        {BEATS.map((b) => (
          <section key={b.id} className="beat" data-beat={b.id} data-screens={b.screens} style={{ '--screens': b.screens } as CSSProperties}>
            <div className="plate" aria-hidden="true">{plate(b.id)}</div>
            {phoneWords(b.id) ? <PhoneWords id={b.id} /> : <ScrubWords id={b.id} />}
          </section>
        ))}
        <div id="unit" aria-hidden="true" />
      </main>
      <Driver />
      <IdleHint />
    </>
  );
}
