// How a scrubbed video is sought: one seek in flight, the newest target next, the ones between skipped.
import { describe, expect, it } from 'vitest';
import { SEEK_GIVE_UP_MS, SeekQueue } from '../lib/clip-seek';

const make = () => {
  const video = { currentTime: 0, sets: [] as number[] };
  let t = 0;
  const proxy = {
    get currentTime() {
      return t;
    },
    set currentTime(v: number) {
      t = v;
      video.sets.push(v);
    },
  };
  return { video, q: new SeekQueue(proxy) };
};

describe('the seek queue', () => {
  it('seeks at once when nothing is in flight', () => {
    const { video, q } = make();
    q.request(1, 0);
    expect(video.sets).toEqual([1]);
    expect(q.busy).toBe(true);
  });
  it('holds every later target while one is in flight, and seeks only the newest when it lands', () => {
    const { video, q } = make();
    q.request(1, 0);
    for (const t of [2, 3, 4, 5]) q.request(t, 1);
    expect(video.sets).toEqual([1]);
    q.landed(2);
    expect(video.sets).toEqual([1, 5]);
  });
  it('does not go in flight for the time it is already at', () => {
    const { video, q } = make();
    q.request(1, 0);
    q.landed(1);
    q.request(1, 2);
    expect(video.sets).toEqual([1]);
    expect(q.busy).toBe(false);
  });
  it('goes back to an earlier target when that is the newest', () => {
    const { video, q } = make();
    q.request(5, 0);
    q.request(2, 1);
    q.landed(2);
    expect(video.sets).toEqual([5, 2]);
  });
  it('gives up on a seek that never lands, so the clip is never stuck', () => {
    const { video, q } = make();
    q.request(1, 0);
    q.request(2, 10);
    q.tick(SEEK_GIVE_UP_MS - 1);
    expect(video.sets).toEqual([1]);
    q.tick(SEEK_GIVE_UP_MS + 1);
    expect(video.sets).toEqual([1, 2]);
  });
  it('forgets what it sought after a reset, for a video whose source changed', () => {
    const { video, q } = make();
    q.request(1, 0);
    q.landed(1);
    q.reset();
    q.request(1, 2);
    expect(video.sets).toEqual([1, 1]);
  });
});
