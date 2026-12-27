// How a scrubbed video is sought (docs/adr/landing-and-waitlist.md section 11, "Seeking"). A browser decodes one seek at
// a time, and asking for a new time while one is running restarts it, so a fast scroll that asks for every frame in
// between never lets one land and the picture stalls. So one seek is in flight at a time: when it lands, the newest
// target is sought and the targets that went by while it ran are skipped. Pure: the video is anything with a
// `currentTime`, so a test can hold the rule without a browser.

/** A seek that has not landed after this long is given up on, so a browser that never reports `seeked` (a source that was swapped, a tab that was hidden) cannot stop the clip for good. */
export const SEEK_GIVE_UP_MS = 400;

export class SeekQueue {
  private target: number | null = null;
  private inFlightSince: number | null = null;
  private last = Number.NaN;

  constructor(private readonly video: { currentTime: number }) {}

  /** Ask for time `t` (seconds). `now` is a clock in ms. */
  request(t: number, now: number): void {
    this.target = t;
    this.pump(now);
  }

  /** The video reported `seeked`. */
  landed(now: number): void {
    this.inFlightSince = null;
    this.pump(now);
  }

  /** Called every frame, so a seek that never lands is given up on. */
  tick(now: number): void {
    if (this.inFlightSince !== null && now - this.inFlightSince > SEEK_GIVE_UP_MS) this.inFlightSince = null;
    this.pump(now);
  }

  /** Forget what was last sought, for a video whose source changed. */
  reset(): void {
    this.target = null;
    this.inFlightSince = null;
    this.last = Number.NaN;
  }

  get busy(): boolean {
    return this.inFlightSince !== null;
  }

  private pump(now: number): void {
    if (this.inFlightSince !== null || this.target === null) return;
    const t = this.target;
    this.target = null;
    // Already there: nothing to wait for, so nothing goes in flight.
    if (t === this.last) return;
    this.last = t;
    this.inFlightSince = now;
    this.video.currentTime = t;
  }
}
