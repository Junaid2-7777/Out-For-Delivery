import { el } from './dom';
import { face } from './faces';

/**
 * Each patch is one way of putting ink down that the ride or the last page uses. The browser builds a small program of
 * its own for each the first time it is asked for: 20 to 200 ms apiece, on the very thread that puts the game on screen.
 * The dearest is a gradient on a tilted or swelling box, which used to stop the first ride for a fifth of a second.
 */
const TICKS = 'repeating-linear-gradient(90deg, #2a2050 0 2px, transparent 2px 7px)', DOTS = 'radial-gradient(circle, #2a2050 30%, transparent 34%)';
const FILL = 'position:absolute;inset:0;', TILT = 'transform:rotate(3deg);', CUT = 'clip-path:polygon(0 12%,100% 0,100% 100%,0 100%);', SHADE = 'filter:drop-shadow(3px 4px 0 #2a2050);';
const DOTTED = `<div style="${FILL}${CUT}background:${DOTS} 0 0 / 12px 12px"></div>`;
const windowed = (inner: string): string => `<div style="${FILL}${TILT}overflow:hidden;background:#fff1d8">${inner}</div>`, shrunk = (inner: string): string => `<div style="${FILL}transform:scale(.973);overflow:hidden">${inner}</div>`, shaded = (inner: string): string => `<div style="${SHADE}">${inner}</div>`;
/** The circle runs over the edge on purpose: cut round shapes are inked by another program than whole ones. */
const LINES = '<svg viewBox="0 0 40 40" style="width:100%"><path d="M4 36Q9 4 36 9" fill="none" stroke="#2a2050" stroke-width="5"/><path d="M4 4L36 12L12 36Z" fill="#ff2e74"/><circle cx="38" cy="20" r="9" fill="#2a2050"/></svg>', PICTURE = '<canvas width="40" height="40"></canvas>', WORD = '<b style="font:700 15px/1 Khand">Rs</b>';
const STAMP = '<div class="stamp red"><span>Rs</span></div>', SHOUT = '<div class="stamp huge red" style="position:absolute;left:30%;top:60%"><span>Wrecked</span></div>';
const SCREEN = '<svg viewBox="0 0 360 360" style="display:block;width:100%"><defs><pattern id="swatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="4" cy="4" r="2.5" fill="#2a2050"/></pattern></defs><path d="M9 20L340 60Q350 200 200 340Z" fill="url(#swatch)"/></svg>';

/** A layer on the move is drawn once more, tilted, part clear or cut to shape, and each of those is a program as well. */
interface Move { frames: Keyframe[]; css?: string }
const TOSS: Move = { frames: [{ transform: 'rotate(-6deg) scale(1.2)', opacity: 0.4 }, { transform: 'rotate(5deg)', opacity: 0.9 }] };
const MOVES: Move[] = [
  TOSS, { frames: [{ transform: 'scale(1.1)', opacity: 0.3 }, { transform: 'none', opacity: 0.9 }] }, { frames: [{ transform: 'scale(1.1)' }, { transform: 'none' }] },
  { css: 'background:#ff2e74;', frames: [{ transform: 'rotate(-6deg)' }, { transform: 'rotate(5deg)' }] }, { css: CUT, frames: [{ transform: 'translateY(-9px)' }, { transform: 'none' }] }, { ...TOSS, css: CUT },
];

/** A patch and how it moves, if it does. */
type Patch = [html: string, frames?: Keyframe[]];
const small = (html: string, i: number, move?: Move): Patch => [`<div style="position:absolute;width:40px;height:40px;left:${(i % 6) * 44}px;top:${Math.floor(i / 6) * 44}px;will-change:transform;${move?.css ?? ''}">${html}</div>`, move?.frames];
/** Large shapes are cut another way than small ones, so these come at the size they are used. */
const large = (html: string): Patch[] => [[`<div style="position:absolute;left:30%;top:20%;width:360px;height:360px;will-change:transform">${html}</div>`]];
const veil = (o: number): string => `<div style="position:absolute;left:0;top:0;width:81%;height:61%;will-change:transform,opacity;opacity:${o}">${WORD}</div>`;

/** What a ride asks for. Printed behind the loader, from the moment there is a page to print on. The dotted fill last: the first order slip wears it a second after Start. */
const SHAPES = [`<div style="${FILL}${TILT}background:${TICKS}"></div>`, windowed(WORD), windowed(LINES), LINES, PICTURE, windowed(PICTURE)];
export const RIDE: Patch[][] = [SHAPES.map((p, i) => small(p, i)), SHAPES.map((p, i) => small(p, i, TOSS)), [WORD, PICTURE, ''].flatMap((p, j) => MOVES.map((m, i) => small(p, j * 6 + i, m))), [[veil(1)], [veil(0.5)]], [small(`<div style="${FILL}${TILT}background:${DOTS}"></div>`, 0)]];
/** What only the crash and the last page ask for. Printed one at a time while the truck waits at the light, so the loader need not wait for it. */
export const LAST: Patch[][] = [
  [small(STAMP, 0)], [small(STAMP, 0, TOSS)], [small(`<b style="display:block;font:700 72px/1 'Passion One';${TILT}">8</b>`, 0)], [small(shaded(WORD), 0), small(shaded('<i style="display:block;width:20px;height:20px;background:#ff2e74"></i>'), 1)],
  ...[SCREEN, windowed(SCREEN), shrunk(SCREEN), DOTTED, shrunk(DOTTED), windowed(face('dogs', 'angry')), shrunk(shaded(face('dogs', 'angry'))), shrunk(shaded(face('uncle', 'angry')))].map(large),
  [[SHOUT, [{ transform: 'rotate(-14deg) scale(3)', opacity: 0 }, { transform: 'rotate(-5deg) scale(1)', opacity: 1 }]]], [[SHOUT]],
];

const SWING: KeyframeAnimationOptions = { duration: 400, iterations: Infinity, direction: 'alternate' };
/** Frames a sheet stays up: one to lay it out, one to print it and one to put it on screen. */
const HOLD = 3;

/** Prints the sheets one after another, all but clear. `turn` is waited for before each. Resolves when the last has been on screen. */
export async function printSwatches(host: HTMLElement, sheets: Patch[][], turn?: () => Promise<void>): Promise<void> {
  for (const sheet of sheets) {
    if (turn) await turn();
    const root = el(`<div aria-hidden="true" style="${FILL}opacity:.01;pointer-events:none;z-index:9;overflow:hidden">${sheet.map(([html]) => html).join('')}</div>`);
    for (const c of root.querySelectorAll('canvas')) { const g = c.getContext('2d')!; g.fillStyle = '#ff2e74'; g.fillRect(5, 5, 30, 30); }
    host.append(root); // before anything moves: a node still in its template belongs to a document whose clock never runs
    sheet.forEach(([, frames], i) => { if (frames) root.children[i].animate(frames, SWING); });
    for (let i = 0; i < HOLD; i++) await new Promise(requestAnimationFrame);
    root.remove();
  }
}
