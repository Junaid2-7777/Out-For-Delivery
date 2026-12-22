/** Small drawings and the dot font for the truck. The truck itself stands in index.html, so it is there before this code is. */
const F: Record<string, string> = {
  '0': '7555557', '1': '2622227', '2': '7117447', '3': '7117117', '4': '5557111', '5': '7447117', '6': '7447557', '7': '7111222', '8': '7557557', '9': '7557117', G: '7445557', O: '7555557',
};
const WIDE: Record<number, number[]> = { 1: [4], 2: [2], 3: [2, 3, 4], 4: [0], 5: [0, 4], 6: [0, 1, 2], 7: [0, 1, 2, 3, 4] };
/** Two characters as round-capped dots on the signal's 5 x 7 cells. */
export function dots(s: string): string {
  let d = '';
  [...s.padStart(2, '0').slice(-2)].forEach((c, i) => [...(F[c] ?? F['0'])].forEach((r, y) => { for (const x of WIDE[+r]) d += `M${6 + x * 10 + i * 56} ${6 + y * 10}h0`; }));
  return d;
}
/** a flat puff with one key-line, three lobes */
export const PUFF = '<svg viewBox="0 0 100 80" aria-hidden="true"><path fill="#fff1d8" stroke="#2a2050" stroke-width="5" stroke-linejoin="round" d="M22 70C2 70 0 44 18 40C14 18 40 8 52 22C66 6 92 18 84 40C102 46 96 70 78 70Z"/></svg>';
/** lemon and chillies on a thread, hung under every bumper for luck */
export const CHARM = '<svg viewBox="0 0 60 130" aria-hidden="true"><g stroke="#2a2050" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><path d="M30 0V120"/><path fill="#1f9d6b" d="M30 24C12 22 2 34 0 50C14 52 28 44 30 34C32 44 46 52 60 50C58 34 48 22 30 24ZM30 52C12 50 4 62 2 78C16 80 28 72 30 62C32 72 44 80 58 78C56 62 48 50 30 52Z"/><path fill="#ffd21f" d="M30 80C46 80 54 92 50 104C46 114 38 118 30 124C22 118 14 114 10 104C6 92 14 80 30 80Z"/></g></svg>';
export const GLINT = '<svg viewBox="0 0 100 100" aria-hidden="true"><path fill="#fffaf0" stroke="#2a2050" stroke-width="5" stroke-linejoin="round" d="M50 4L59 41L96 50L59 59L50 96L41 59L4 50L41 41Z"/></svg>';
