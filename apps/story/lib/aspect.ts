// The shape of the screen the scene is framed for. The canvas reports 0 by 0 for a moment before it is laid out,
// and 0 over 0 is no shape at all: the map's framing cannot hold the journey in it and the scene stops. Until the
// canvas has a size, the window's shape stands in; failing both, a common wide screen.
type Size = { width: number; height: number };

const shape = (s: Size): number | null => (s.width > 0 && s.height > 0 ? s.width / s.height : null);

export function aspectOf(canvas: Size, window: Size): number {
  return shape(canvas) ?? shape(window) ?? 16 / 10;
}
