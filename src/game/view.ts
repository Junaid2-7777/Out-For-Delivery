/**
 * Which way the picture is turned. yaw 0 has north at the top; the chase camera turns it so that the rider's way ahead is.
 * `down` points from the top of the screen to the bottom along the ground, `right` across it.
 */
export const VIEW = { yaw: 0, sin: 0, cos: 1 };

export function turnView(yaw: number): void { VIEW.yaw = yaw; VIEW.sin = Math.sin(yaw); VIEW.cos = Math.cos(yaw); }
/** Metres right of centre on the screen for a ground offset. */
export const across = (dx: number, dz: number): number => dx * VIEW.cos - dz * VIEW.sin;
/** Metres down the screen for a ground offset. */
export const downward = (dx: number, dz: number): number => dx * VIEW.sin + dz * VIEW.cos;
/** The shortest way round from one angle to another. */
export const turnTo = (from: number, to: number): number => { const d = (to - from) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };
