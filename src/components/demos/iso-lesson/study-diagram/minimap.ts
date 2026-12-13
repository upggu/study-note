interface Bounds {
  left: number;
  top: number;
  width: number;
  height: number;
}

const fraction = (n: number) => Math.min(1, Math.max(0, n));

// Clip the viewport to the diagram before projecting it onto the preview.
export function visibleRegion(map: Bounds, viewport: Bounds) {
  const x = (viewport.left - map.left) / map.width;
  const y = (viewport.top - map.top) / map.height;
  const left = fraction(x), top = fraction(y);
  return {
    left, top,
    width: fraction(x + viewport.width / map.width) - left,
    height: fraction(y + viewport.height / map.height) - top
  };
}

export function minimapScroll(map: Bounds, viewport: Bounds, preview: Bounds,
  pointer: { x: number; y: number }, grab: { x: number; y: number }) {
  function movement(delta: number, size: number, windowSize: number, origin: number) {
    const remaining = size - windowSize;
    // A short diagram only needs to scroll far enough to fit in the viewport.
    if (remaining <= 0) return Math.min(0, origin) + Math.max(0, origin + remaining);
    return origin + Math.max(0, Math.min(remaining, delta));
  }
  return {
    left: movement((pointer.x - preview.left) / preview.width * map.width - grab.x,
      map.width, viewport.width, map.left - viewport.left),
    top: movement((pointer.y - preview.top) / preview.height * map.height - grab.y,
      map.height, viewport.height, map.top - viewport.top)
  };
}

export interface MinimapOptions {
  mode?: 'auto' | 'always' | 'hidden';
  position?: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
}
