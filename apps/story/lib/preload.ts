// Fetches the later scenes' files while the loader is up, so nothing is still on its way when it is scrolled to.
// They are kept in memory and the scenes read them from there. A video played over the network can stop part way when
// the connection does, and the scene then stays on one frame. The browser's own cache is not enough: Safari's engine
// asks the network again for a file a script fetched. Scripts and stylesheets are left to the browser, which keeps them for later.

/** How many files are fetched at once. */
export const AT_ONCE = 4;
/** A request that has sent nothing for this long is dropped and asked for again. */
export const STALL_MS = 8000;
/** How often one file is asked for before the page goes on without it. */
export const TRIES = 4;
/** The wait before asking again, times the number of tries so far. */
const AGAIN_MS = 500;

/** A script cannot be watched while it arrives, so it is asked for again only after this long. */
export const SCRIPT_MS = 25_000;

const held = new Map<string, string>();

/** The address of a file in memory, or null if it is not in. */
export const inMemory = (src: string): string | null => held.get(src) ?? null;
/** Where to read a scene's file from: memory if it is in, otherwise the network. */
export const local = (src: string): string => held.get(src) ?? src;

/** Reads one file to its end, calling `onBytes` with the bytes in so far (back to 0 when it starts again). Null when every try failed. */
export async function fetchWhole(src: string, onBytes: (n: number) => void, stop?: AbortSignal): Promise<Blob | null> {
  for (let n = 1; n <= TRIES && !stop?.aborted; n++) {
    const request = new AbortController();
    const cancel = () => request.abort();
    stop?.addEventListener('abort', cancel);
    let timer = setTimeout(cancel, STALL_MS);
    try {
      const res = await fetch(src, { signal: request.signal });
      if (!res.ok || !res.body) throw new Error(String(res.status));
      const reader = res.body.getReader();
      const parts: Uint8Array<ArrayBuffer>[] = [];
      let bytes = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        clearTimeout(timer);
        timer = setTimeout(cancel, STALL_MS);
        parts.push(value);
        bytes += value.byteLength;
        onBytes(bytes);
      }
      return new Blob(parts, { type: res.headers.get('content-type') ?? '' });
    } catch {
      onBytes(0);
      if (n < TRIES && !stop?.aborted) await new Promise((r) => setTimeout(r, AGAIN_MS * n));
    } finally {
      clearTimeout(timer);
      stop?.removeEventListener('abort', cancel);
    }
  }
  return null;
}

/** Has the browser fetch a script or a stylesheet it will use later. False when every try failed. */
async function fetchScript(src: string, stop: AbortSignal): Promise<boolean> {
  for (let n = 1; n <= TRIES && !stop.aborted; n++) {
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = src.endsWith('.css') ? 'style' : 'script';
    link.href = src;
    const ok = await new Promise<boolean>((end) => {
      const timer = setTimeout(() => end(false), SCRIPT_MS);
      link.onload = link.onerror = (e) => {
        clearTimeout(timer);
        end((e as Event).type === 'load');
      };
      document.head.append(link);
    });
    if (ok) return true;
    link.remove();
  }
  return false;
}

export type Preload = {
  /** The bytes in so far, a file never counting for more than its listed size. */
  bytes(): number;
  /** Every file has arrived or been given up on. */
  done(): boolean;
  stop(): void;
};

/** Fetches `files` (path to size) in their order, a few at a time. */
export function preload(files: Record<string, number>): Preload {
  const queue = Object.keys(files);
  const got = new Map<string, number>();
  const ended = new AbortController();
  let left = queue.length;
  const worker = async () => {
    for (let src = queue.shift(); src !== undefined && !ended.signal.aborted; src = queue.shift()) {
      const path = src;
      if (/\.(js|css)$/.test(path)) {
        if (await fetchScript(path, ended.signal)) got.set(path, files[path]);
      } else {
        const blob = await fetchWhole(path, (n) => got.set(path, Math.min(n, files[path])), ended.signal);
        if (blob) held.set(path, URL.createObjectURL(blob));
      }
      left--;
    }
  };
  for (let i = 0; i < AT_ONCE; i++) void worker();
  return {
    bytes: () => [...got.values()].reduce((a, b) => a + b, 0),
    done: () => left === 0,
    stop: () => ended.abort(),
  };
}
