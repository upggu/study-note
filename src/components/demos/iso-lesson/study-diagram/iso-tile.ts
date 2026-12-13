// Half of Isoflow's 141.5 × 81.9 projected tile, also the grid repeat interval.
export const tileX = 70.75;
export const tileY = 40.95;
export const tileSlope = tileY / tileX;

// Isoflow's ground-plane axes, normalized to the requested projected width.
// The image is centered at (0, 0) before projection.
export const groundTransform = `matrix(0.5 ${-tileSlope / 2} 0.5 ${tileSlope / 2} 0 0)`;
