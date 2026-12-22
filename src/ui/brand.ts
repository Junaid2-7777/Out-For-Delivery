/**
 * The Sijjy brand. One idea: the S is a rider tucked into a corner, and his helmet does not fit in the parcel.
 * Every string below is a finished absolute path (M L C Q Z only), so `new Path2D(MARK_S)` works on a canvas.
 * MARK_*, SMALL_* and MONO_* sit in a 100 x 100 box. WORD_* sits in a WORD_W x WORD_H box.
 */
const INK = '#2a2050', CREAM = '#fff1d8', PINK = '#ff2e74', AMBER = '#ffae1f';

export const MARK_TILE = 'M27.8 15.5L83.7 15.5Q92.3 15.5 91 24.1L82.4 80.8Q81.1 89.4 72.5 89.4L16.6 89.4Q8 89.4 9.3 80.8L17.9 24.1Q19.2 15.5 27.8 15.5Z';
export const MARK_S = 'M59.8 20.8L48.7 20.8C37.7 20.8 27.3 29.7 25.6 40.7C23.8 51.8 31.4 60.7 42.4 60.7L57.2 60.7C59.5 60.7 61.1 62.6 60.8 65C60.4 67.3 58.2 69.2 55.8 69.2L25.5 69.2L24.9 73.3L13.8 73.3L13.1 77.7L27.1 77.7L26.5 81.4L16.9 81.4L16.2 85.9L51.7 85.9C63.3 85.9 74.1 76.5 75.9 65C77.8 53.4 69.9 44.1 58.3 44.1L46.5 44.1C44.4 44.1 42.9 42.3 43.2 40.2C43.6 38 45.6 36.3 47.7 36.3L64 36.3C59.5 32.9 57.8 26.8 59.8 20.8Z';
export const MARK_HELMET = 'M70.4 31.2C67.2 28 66.2 23.6 66.7 19.4C67.5 11.7 73.7 6.7 81.4 7.5C89.1 8.3 94.6 13.1 95.7 19.6C96.5 24 95.8 28.2 94 32.2Q92.6 35.6 89.1 35.3L74.4 33.7Q71.9 33.4 70.4 31.2Z';
export const MARK_VISOR = 'M81.6 15.7L93 18.5Q93.8 22.6 92.9 26.4L83.9 23.9Q80.4 19.8 81.6 15.7Z';
export const SMALL_TILE = 'M23.6 6.5L89.2 6.5Q99.3 6.5 97.8 16.6L87.7 83.2Q86.2 93.3 76.1 93.3L10.4 93.3Q0.3 93.3 1.8 83.2L11.9 16.6Q13.5 6.5 23.6 6.5Z';
export const SMALL_S = 'M59.2 14.3L47.2 14.3C35.3 14.3 24.2 23.9 22.3 35.8C20.4 47.7 28.5 57.4 40.4 57.4L56.4 57.4C58.9 57.4 60.6 59.4 60.2 62C59.8 64.5 57.5 66.6 54.9 66.6L15.8 66.6L13 84.5L50.5 84.5C62.9 84.5 74.6 74.4 76.6 62C78.6 49.5 70.1 39.4 57.6 39.4L44.9 39.4C42.5 39.4 41 37.6 41.3 35.2C41.7 32.9 43.9 31.1 46.2 31.1L63.7 31.1C58.8 27.4 57.1 20.8 59.2 14.3Z';
export const SMALL_HELMET = 'M68.7 32.3C65.8 29.4 64.9 25.4 65.3 21.6C66.1 14.7 71.7 10.1 78.7 10.8C85.6 11.6 90.6 16 91.6 21.8C92.3 25.8 91.7 29.5 90.1 33.2Q88.8 36.3 85.6 36L72.3 34.6Q70.1 34.3 68.7 32.3Z';
export const MONO_S = 'M59.9 9.2L45.6 9.2C31.5 9.2 18.2 20.7 15.9 34.8C13.7 49 23.4 60.5 37.5 60.5L56.5 60.5C59.5 60.5 61.6 62.9 61.1 66C60.6 69 57.8 71.4 54.8 71.4L15.8 71.4L15 76.6L0.8 76.6L-0.1 82.3L17.9 82.3L17.2 87.1L4.8 87.1L3.9 92.8L49.5 92.8C64.3 92.8 78.2 80.8 80.6 66C82.9 51.1 72.8 39.1 58 39.1L42.8 39.1C40.1 39.1 38.2 36.9 38.6 34.1C39 31.4 41.6 29.1 44.4 29.1L65.3 29.1C59.4 24.8 57.3 17 59.9 9.2Z';
export const MONO_HELMET = 'M71.7 29.4C68.2 25.9 67.1 21 67.6 16.4C68.5 7.9 75.4 2.3 83.9 3.2C92.4 4.1 98.5 9.5 99.7 16.6C100.5 21.4 99.8 26.1 97.9 30.5Q96.3 34.3 92.4 33.9L76.2 32.2Q73.4 31.9 71.7 29.4Z';
export const MONO_VISOR = 'M84.1 12.3L96.7 15.4Q97.6 19.9 96.6 24.1L86.7 21.3Q82.9 16.8 84.1 12.3Z';
export const WORD_S = 'M133.5 18.4L89.8 18.4C70 18.4 51.5 34.5 48.3 54.2C45.2 74 58.7 90 78.5 90L105 90C109.2 90 112 93.4 111.4 97.6C110.7 101.8 106.8 105.2 102.5 105.2L37.6 105.2L32.9 135.1L95.2 135.1C115.8 135.1 135.3 118.3 138.5 97.6C141.8 76.9 127.7 60.2 107 60.2L85.8 60.2C82 60.2 79.4 57.1 80 53.2C80.6 49.4 84.2 46.3 88 46.3L138.4 46.3C130.7 39.9 128.7 28.8 133.5 18.5Z';
export const WORD_IJJY = 'M156 55L182 55L169.3 135L143.3 135ZM211.2 16C218.6 16 223.7 22 222.5 29.5C221.4 37 214.4 43 206.9 43C199.4 43 194.4 37 195.5 29.5C196.7 22 203.7 16 211.2 16ZM247.2 16C254.6 16 259.7 22 258.5 29.5C257.4 37 250.4 43 242.9 43C235.4 43 230.4 37 231.5 29.5C232.7 22 239.7 16 247.2 16ZM192 55L218 55L204.7 139C203.1 141.2 202.7 143.8 203.6 146L206.6 146C210.5 146 214.1 142.9 214.7 139L228 55L254 55L239.6 146L286.6 146C290.5 146 294.1 142.9 294.7 139L295.3 135L281.3 135C264.8 135 253.5 121.6 256.1 105L264 55L290 55L282.1 105C281.4 109.4 284.4 113 288.8 113L298.8 113L308 55L334 55L320.4 141C318.1 155.4 304.6 167 290.3 167L32.3 167L33.1 162L11.1 162L12 156L44 156L44.8 151L26.8 151L27.6 146L170.6 146C174.5 146 178.1 142.9 178.7 139Z';
export const WORD_HELMET = 'M155.4 43.1C151.3 39 150 33.5 150.6 28.1C151.6 18.3 159.6 11.8 169.4 12.9C179.2 13.9 186.3 20.1 187.7 28.4C188.6 33.9 187.8 39.2 185.5 44.4Q183.7 48.8 179.3 48.3L160.5 46.3Q157.3 46 155.4 43.1Z';
export const WORD_VISOR = 'M169.7 23.3L184.2 26.9Q185.3 32.2 184.1 37L172.6 33.8Q168.2 28.6 169.7 23.3Z';
export const WORD_BACK = 'M116.2 41L168.2 41L165 61L303 61L288.2 155L38.2 155Z';
export const WORD_W = 350, WORD_H = 190;
/** How far the ink plate slips behind the pink one, in mark units. */
export const SLIP: readonly [number, number] = [3.4, 4.3];

/** The full mark without its <svg>, for dropping inside another drawing such as the title lettering. */
export const markBody = `<g fill="${CREAM}" stroke="${CREAM}" stroke-width="6.5" stroke-linejoin="round"><path d="${MARK_TILE}"/><path transform="translate(0.9 1.1)" d="${MARK_TILE}"/><path transform="translate(1.7 2.1)" d="${MARK_TILE}"/><path transform="translate(2.5 3.2)" d="${MARK_TILE}"/><path transform="translate(${SLIP[0]} ${SLIP[1]})" d="${MARK_TILE}"/><path d="${MARK_HELMET}"/></g><path fill="${INK}" transform="translate(${SLIP[0]} ${SLIP[1]})" d="${MARK_TILE}"/><path fill="${PINK}" d="${MARK_TILE}"/><path fill="${CREAM}" d="${MARK_S}"/><path fill="${INK}" d="${MARK_HELMET}"/><path fill="${AMBER}" d="${MARK_VISOR}"/>`;
/** Full mark for 40 px and up: pink parcel, slipped ink plate, cream die-cut edge that keeps it legible on any ground. */
export const sMark = (cls = ''): string => `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true">${markBody}</svg>`;

/** Below 40 px: no slip, no speed lines, no visor. The helmet comes inside the parcel and goes cream. */
export const sMarkSmall = (cls = ''): string => `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true"><path fill="${PINK}" d="${SMALL_TILE}"/><path fill="${CREAM}" d="${SMALL_S}${SMALL_HELMET}"/></svg>`;

/** One ink, no parcel. The visor is a hole, so it takes the colour of whatever it is printed on. */
export const sMarkMono = (cls = '', ink = INK): string => `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true"><path fill="${ink}" fill-rule="evenodd" d="${MONO_S}${MONO_HELMET}${MONO_VISOR}"/></svg>`;

/** The full name: the rider is the capital, his helmet dots the i, and both j's and the y run down into one road. */
export const wordmark = (cls = ''): string => `<svg class="${cls}" viewBox="0 0 ${WORD_W} ${WORD_H}" role="img" aria-label="Sijjy"><g fill="${CREAM}" stroke="${CREAM}" stroke-width="15" stroke-linejoin="round"><path d="${WORD_S}${WORD_IJJY}${WORD_HELMET}"/><path transform="translate(5 6)" d="${WORD_S}${WORD_IJJY}${WORD_HELMET}"/><path stroke="none" d="${WORD_BACK}"/></g><path fill="${PINK}" transform="translate(5 6)" d="${WORD_S}${WORD_IJJY}${WORD_HELMET}"/><path fill="${INK}" d="${WORD_S}${WORD_IJJY}"/><path fill="${INK}" d="${WORD_HELMET}"/><path fill="${AMBER}" d="${WORD_VISOR}"/></svg>`;

/** Flat mark for a canvas texture. `size` is the side of the box; pass null for `tile` to print the rider alone. */
export function paintMark(g: CanvasRenderingContext2D, x: number, y: number, size: number, tile: string | null = PINK, rider: string = CREAM, helmet: string = rider): void {
  g.save(); g.translate(x, y); g.scale(size / 100, size / 100);
  if (tile) { g.fillStyle = tile; g.fill(new Path2D(SMALL_TILE)); }
  g.fillStyle = rider; g.fill(new Path2D(SMALL_S)); g.fillStyle = helmet; g.fill(new Path2D(SMALL_HELMET));
  g.restore();
}

/** Name for a shop fascia, fitted to a height. Returns the width it used. */
export function paintWordmark(g: CanvasRenderingContext2D, x: number, y: number, height: number, letters: string = CREAM, slip: string | null = INK, helmet: string = letters): number {
  const k = height / WORD_H, a = new Path2D(WORD_S + WORD_IJJY), h = new Path2D(WORD_HELMET + WORD_VISOR);
  g.save(); g.translate(x, y); g.scale(k, k);
  if (slip) { g.save(); g.translate(5, 6); g.fillStyle = slip; g.fill(a); g.fill(new Path2D(WORD_HELMET)); g.restore(); }
  g.fillStyle = letters; g.fill(a); g.fillStyle = helmet; g.fill(h, 'evenodd');
  g.restore();
  return WORD_W * k;
}

/** Centre line of the S for the kit's ribbon(): [x, z] in a unit square centred on 0, minus z up the page. Ribbon width 0.2. */
export function markSpine(s = 1, seg = 7): [number, number][] {
  const p: [number, number][] = [], at = (x: number, y: number): void => { p.push([(x - 50 - (y - 50) * 0.158) * s / 100, (y - 50) * s / 100]); };
  at(66, 16.5);
  for (let i = 0; i <= seg; i++) { const a = -Math.PI / 2 - (i / seg) * Math.PI; at(41 + Math.cos(a) * 16, 32.7 + Math.sin(a) * 16.2); }
  for (let i = 0; i <= seg; i++) { const a = -Math.PI / 2 + (i / seg) * Math.PI; at(59 + Math.cos(a) * 16, 65.8 + Math.sin(a) * 16.9); }
  at(13, 82.7);
  return p;
}
/** Helmet disc that goes with markSpine: [x, z, radius]. */
export const markHead = (s = 1): [number, number, number] => [0.385 * s, -0.355 * s, 0.135 * s];
