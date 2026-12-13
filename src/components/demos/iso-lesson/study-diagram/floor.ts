import { tileSlope } from './iso-tile.ts';

export interface FloorOptions {
  style?: 'auto' | 'grid' | 'platform' | 'hidden';
}

export function floorStyle(level: number, style: FloorOptions['style'] = 'auto') {
  switch (style) {
    case 'auto': return level === 1 ? 'grid' : 'platform';
    case 'grid':
    case 'platform':
    case 'hidden': return style;
    default: throw new Error('Unknown floor style: ' + style);
  }
}

// Keep the two projection endpoints on the top edge even for very wide floors.
export function platformGeometry(width: number, height: number, headingY: number) {
  const left = 20, right = width - left;
  const top = headingY - 18, bottom = height - 18;
  const cut = Math.min(100, 2 * headingY, (right - left) / 6, (bottom - top) / (4 * tileSlope));
  const rise = cut * tileSlope;
  const path = [
    `M${left + cut} ${top} H${right - cut}`,
    `L${right} ${top + rise} V${bottom - rise}`,
    `L${right - cut} ${bottom} H${left + cut}`,
    `L${left} ${bottom - rise} V${top + rise}Z`
  ].join(' ');
  return { path, headingX: left + cut + 10, anchor: { x: width / 2, y: top, radius: width / 2 - left - cut } };
}

export type Platform = ReturnType<typeof platformGeometry>;
