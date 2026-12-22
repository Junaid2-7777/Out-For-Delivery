/** Big portraits: poster heads in flat ink with a slipped second plate, three moods each. Drawn in a 240 x 260 box, cut off at the foot. */
import type { ChaserKind } from '../types';
import { markBody } from './brand';

export type Mood = 'calm' | 'angry' | 'happy';
/** The four chasers, plus two who turn up when nobody caught you: the cow who saw it and the company. */
export type Who = ChaserKind | 'cow' | 'sijjy';

const INK = '#2a2050', CREAM = '#fff1d8', PINK = '#ff2e74', RED = '#e8342f', AMBER = '#ffae1f', BLUE = '#2f6bff', WHITE = '#fffaf0';
const P = (d: string, fill = 'none', more = ''): string => `<path d="${d}" fill="${fill}" ${more}/>`;
const O = (x: number, y: number, rx: number, ry: number, fill: string, more = ''): string => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${more}/>`;
const LINE = (d: string, w = 7, c = INK): string => P(d, 'none', `stroke="${c}" stroke-width="${w}"`);
/** a patch of printed shadow, no key-line */
const SH = (d: string): string => `<path d="${d}" fill="url(#HT)" stroke="none"/>`;
const pair = (f: (s: 1 | -1) => string): string => f(1) + f(-1);
/** mirrors a drawing made for the right half about x = 120 */
const both = (s: string): string => `${s}<g transform="translate(240 0) scale(-1 1)">${s}</g>`;

/** Eyes at +-dx from the middle. Angry ones get a small hard pupil, happy ones close into an arc. */
function eyes(m: Mood, dx: number, y: number, r = 14, look = 0): string {
  if (m === 'happy') return pair((s) => LINE(`M${120 + s * dx - r} ${y + 5}Q${120 + s * dx} ${y - r - 3} ${120 + s * dx + r} ${y + 5}`, 8));
  const p = m === 'angry' ? r * 0.3 : r * 0.48;
  return pair((s) => O(120 + s * dx, y, r, m === 'angry' ? r * 1.05 : r * 0.85, WHITE, 'stroke-width="5"') + O(120 + s * dx + look, y + 1, p, p, INK, 'stroke="none"'));
}
const lids = (dx: number, y: number, r: number, skin: string): string => pair((s) => P(`M${120 + s * dx - r - 1} ${y}A${r + 1} ${r} 0 0 1 ${120 + s * dx + r + 1} ${y}Z`, skin, 'stroke-width="5"'));
const vees = (dx: number, y: number, w: number, th = 11): string => pair((s) => LINE(`M${120 + s * (dx + w)} ${y - 11}L${120 + s * (dx - w)} ${y + 6}`, th));
const arches = (dx: number, y: number, w: number, th = 9): string => pair((s) => LINE(`M${120 + s * (dx + w)} ${y + 4}Q${120 + s * dx} ${y - 12} ${120 + s * (dx - w)} ${y + 2}`, th));

function cop(m: Mood): string {
  const skin = '#c17f50';
  return P('M4 268C8 222 48 206 120 206C192 206 232 222 236 268Z', WHITE) + both(P('M170 211L222 224L226 242L172 230Z', BLUE)) + SH('M130 232L230 238L236 268H120Z')
    + P('M90 176H150V214L120 240L90 214Z', '#a5683f') + P('M92 204L120 238L98 252L78 208ZM148 204L120 238L142 252L162 208Z', CREAM)
    + both(O(181, 140, 12, 16, skin)) + P('M62 92V142C62 186 88 208 120 208C152 208 178 186 178 142V92Z', skin) + SH('M150 110H178V142C178 176 160 200 136 206C152 180 154 140 150 110Z')
    + (m === 'angry' ? eyes(m, 27, 143, 14) + vees(28, 127, 17) : m === 'happy' ? eyes(m, 27, 141, 13) + arches(28, 124, 15) : eyes(m, 27, 143, 14, -5) + lids(27, 143, 14, skin) + LINE('M76 126H108M132 126H164', 9))
    + P('M113 146C104 162 108 170 120 170C132 170 136 162 127 146', skin)
    + (m === 'angry' ? P('M104 190H136V184H170C176 200 164 216 148 216C138 216 132 210 130 204H104Z', AMBER) + O(152, 200, 5, 5, INK, 'stroke="none"') + LINE('M190 212L206 208M188 224L204 230M178 234L186 246', 6)
      : m === 'happy' ? P('M88 184Q120 216 152 184Q120 192 88 184Z', WHITE) : LINE('M108 194H132', 6))
    + (m === 'happy' ? P('M120 170C98 158 78 172 60 166C50 162 46 150 54 142C36 150 42 184 68 188C92 192 110 186 120 178C130 186 148 192 172 188C198 184 204 150 186 142C194 150 190 162 180 166C162 172 142 158 120 170Z', INK)
      : P('M120 168C102 154 70 160 48 194C76 200 104 196 120 180C136 196 164 200 192 194C170 160 138 154 120 168Z', INK))
    + P('M22 62C22 22 76 4 120 4C164 4 218 22 218 62C218 78 200 88 186 90H54C40 88 22 78 22 62Z', WHITE) + SH('M150 8C200 16 220 40 218 62C216 78 200 88 186 88H140C164 66 166 34 150 8Z')
    + P('M52 78H188V104H52Z', BLUE) + P('M40 102H200C194 124 160 128 120 128C80 128 46 124 40 102Z', INK) + LINE('M66 113Q92 118 118 118', 5, CREAM)
    + P('M120 26L128 42L146 44L133 56L137 73L120 64L103 73L107 56L94 44L112 42Z', AMBER, 'stroke-width="5"');
}

function dog(m: Mood, coat: string, ear: string): string {
  const snout = CREAM;
  return both(P('M150 78C156 30 176 12 200 14C218 40 208 90 182 126Z', ear)) + P('M120 44C170 44 194 76 190 122C188 152 170 160 166 186C162 218 144 232 120 232C96 232 78 218 74 186C70 160 52 152 50 122C46 76 70 44 120 44Z', coat)
    + SH('M160 60C188 78 194 104 190 124C188 150 170 160 166 186C162 214 146 230 126 232C150 200 172 130 160 60Z')
    + P('M120 118C150 128 164 156 160 186C156 216 142 228 120 228C98 228 84 216 80 186C76 156 90 128 120 118Z', snout, 'stroke="none"')
    + (m === 'angry' ? eyes(m, 36, 118, 14) + vees(37, 98, 20, 12) : m === 'happy' ? eyes(m, 36, 116, 14) + arches(37, 94, 13, 8) : eyes(m, 36, 116, 14, 5) + LINE('M66 94L98 100M174 94L142 100', 8))
    + P('M98 140H142C146 154 130 166 120 168C110 166 94 154 98 140Z', INK) + LINE('M108 148H118', 5, CREAM)
    + (m === 'angry' ? P('M84 186C100 172 140 172 156 186C152 214 140 220 120 220C100 220 88 214 84 186Z', RED) + P('M90 183L98 202L108 178L118 192L124 192L132 178L142 202L150 183Q120 168 90 183ZM98 216L106 203L114 219M126 219L134 203L142 216', WHITE, 'stroke-width="5"')
      : m === 'happy' ? LINE('M120 166V180C108 196 90 192 86 180M120 180C132 196 150 192 154 180', 7) + P('M108 190H134C138 214 136 238 121 238C106 238 104 214 108 190Z', PINK) + LINE('M121 196V216', 5)
        : LINE('M120 166V182C108 196 92 192 88 182M120 182C132 196 148 192 152 182', 7));
}
const dogs = (m: Mood): string => `<g transform="translate(-34 52) scale(.62) rotate(-8 120 130)">${dog(m === 'calm' ? 'happy' : m, '#8f5227', '#5f3420')}</g><g transform="translate(126 44) scale(.62) rotate(9 120 130)">${dog(m === 'happy' ? 'calm' : m, '#f0d7ae', '#a86a3a')}</g>`
  + P('M66 268C66 230 84 214 120 214C156 214 174 230 174 268Z', '#d98a4b') + P('M72 236C100 250 140 250 168 236L172 252C140 266 100 266 68 252Z', RED) + O(120, 258, 10, 10, AMBER, 'stroke-width="5"') + `<g transform="translate(0 2)">${dog(m, '#e09450', '#8f5227')}</g>`;

function uncle(m: Mood): string {
  const skin = m === 'angry' ? '#ee6a48' : '#e39a66';
  return P('M2 268C6 226 50 208 120 208C190 208 234 226 238 268Z', '#9fd8b8') + LINE('M46 226V266M78 214V266M162 214V266M194 226V266M20 244H220', 4, '#1f7a63') + P('M92 180H148V212L120 236L92 212Z', skin) + P('M94 204L120 236L98 254L76 210ZM146 204L120 236L142 254L164 210Z', WHITE)
    + both(P('M178 104C202 98 206 142 178 150Z', skin)) + P('M58 100C54 46 82 16 120 16C158 16 186 46 182 100C188 162 166 212 120 212C74 212 52 162 58 100Z', skin) + SH('M160 34C182 54 184 80 182 100C188 160 166 212 126 212C156 180 172 100 160 34Z')
    + both(P('M172 70C192 74 194 108 184 124L170 118C176 100 176 86 172 70Z', WHITE)) + LINE('M92 34C108 22 134 22 148 36M88 48Q120 36 152 48', 5)
    + (m === 'angry' ? LINE('M150 56L160 62L154 72M164 54L172 64', 5, RED) + vees(30, 86, 22, 15) : m === 'happy' ? arches(30, 80, 18, 12) : LINE('M68 84L106 92M172 84L134 92', 13))
    + pair((s) => `<rect x="${120 + s * 31 - 25}" y="98" width="50" height="38" rx="11" fill="${CREAM}"/>`) + LINE('M114 112H126', 7)
    + (m === 'happy' ? eyes(m, 31, 118, 11) : pair((s) => O(120 + s * 31, m === 'angry' ? 116 : 121, m === 'angry' ? 4 : 6, m === 'angry' ? 4 : 6, INK, 'stroke="none"')))
    + P('M110 128C98 150 104 158 120 158C136 158 142 150 130 128', skin)
    + (m === 'angry' ? P('M86 172H154C156 200 142 206 120 206C98 206 84 200 86 172Z', INK) + P('M96 174H144L140 184H100Z', WHITE, 'stroke-width="4"') + P('M104 202C108 192 132 192 136 202Z', PINK, 'stroke="none"')
      : m === 'happy' ? P('M88 176Q120 206 152 176Q120 186 88 176Z', WHITE) : LINE('M100 188Q120 178 140 188', 7))
    + P(m === 'angry' ? 'M120 156C98 146 76 152 66 174C90 182 108 178 120 170C132 178 150 182 174 174C164 152 142 146 120 156Z' : 'M120 158C100 146 78 154 70 178C92 184 110 180 120 172C130 180 148 184 170 178C162 154 140 146 120 158Z', WHITE)
    + (m === 'angry' ? P('M184 268L188 214C184 206 184 200 184 194V150C184 138 202 138 202 150V190H222C240 190 246 202 243 220L236 268Z', skin) + LINE('M204 191V212M218 192V212M231 196V212M186 222C196 214 208 218 212 228', 5) + LINE('M176 142L168 134M193 128V114M210 142L218 134', 6) : '')
    + (m === 'angry' ? LINE('M-4 262C14 236 50 228 86 240', 15) : LINE('M20 270C40 232 200 232 220 270', 15));
}

function rival(m: Mood): string {
  const skin = '#b9774a';
  return P('M4 268C8 224 54 210 120 210C186 210 232 224 236 268Z', INK) + P('M78 212L120 246L162 212L176 218L120 262L64 218Z', '#ffd21f') + P('M92 184H148V220L120 238L92 220Z', '#9a5f39')
    + P('M120 6C182 6 206 50 204 106C202 156 186 196 168 206H72C54 196 38 156 36 106C34 50 58 6 120 6Z', '#ffd21f') + SH('M160 16C196 34 206 70 204 106C202 156 186 196 168 206H142C178 160 186 70 160 16Z')
    + P('M58 104C80 94 160 94 182 104L180 162C172 184 154 194 120 194C86 194 68 184 60 162Z', skin)
    + (m === 'angry' ? eyes(m, 29, 132, 14, -3) + vees(30, 114, 18) : m === 'happy' ? O(91, 130, 14, 12, WHITE, 'stroke-width="5"') + O(95, 131, 6, 6, INK, 'stroke="none"') + LINE('M134 134Q150 118 164 134', 8) + arches(30, 110, 15) : eyes(m, 29, 132, 14, 6) + LINE('M74 116L104 112M136 108Q150 100 166 110', 9))
    + P('M114 140C108 152 110 158 120 158C130 158 132 152 126 140', skin)
    + (m === 'angry' ? P('M92 174Q120 160 148 174L144 186H96Z', WHITE, 'stroke-width="5"') + LINE('M106 170V184M120 167V184M134 170V184', 4) : m === 'happy' ? P('M86 164Q120 172 156 160C152 190 134 190 120 190C104 190 90 184 86 164Z', WHITE) + LINE('M88 171Q122 180 154 168', 4) : LINE('M100 176Q126 184 142 168', 7))
    + P('M34 92C42 66 78 58 120 58C162 58 198 66 206 92L200 108C176 92 64 92 40 108Z', INK) + LINE('M60 84Q90 72 118 72', 6, CREAM) + P('M128 8L100 36H118L106 58L142 28H124L134 8Z', INK, 'stroke-width="3"') + LINE('M62 160C66 190 90 206 120 206C150 206 174 190 178 160', 9)
    + (m === 'happy' ? `<g transform="translate(150 164) rotate(9) scale(.98)">${markBody}</g>` + P('M146 214C136 206 150 194 160 202L182 212C190 218 184 228 176 226L188 234C190 244 180 246 174 242L176 252C168 258 154 252 148 244Z', skin)
      : m === 'angry' ? P('M178 268L182 226C176 206 186 194 200 194H224C238 196 240 214 236 230L232 268Z', INK) + LINE('M200 198V216M212 197V216M224 199V216', 5, '#ffd21f') : '');
}

const cow = (): string => P('M20 268C24 226 60 206 120 206C180 206 216 226 220 268Z', WHITE) + P('M150 212C190 216 216 232 220 268H160Z', INK)
  + both(P('M160 60C186 62 206 44 200 14C224 40 214 88 168 90Z', '#e0c08a') + P('M168 92C196 78 224 86 234 104C216 122 190 124 170 114Z', WHITE)) + P('M120 44C158 44 176 66 172 104C168 140 166 160 164 186C160 216 142 226 120 226C98 226 80 216 76 186C74 160 72 140 68 104C64 66 82 44 120 44Z', WHITE)
  + P('M120 44C158 44 176 66 172 104C170 126 168 138 166 150C142 142 130 96 120 44Z', INK) + P('M120 154C152 154 170 166 168 190C166 218 146 230 120 230C94 230 74 218 72 190C70 166 88 154 120 154Z', '#ffb9c9')
  + O(92, 112, 14, 14, WHITE, 'stroke-width="5"') + O(148, 112, 14, 14, WHITE, `stroke-width="5"`) + O(97, 114, 6, 6, INK, 'stroke="none"') + O(153, 114, 6, 6, INK, 'stroke="none"') + P('M77 110A15 15 0 0 1 107 110Z', '#f0d9c0', 'stroke-width="5"') + P('M133 110A15 15 0 0 1 163 110Z', '#5a4c86', 'stroke-width="5"')
  + O(102, 180, 6, 9, INK, 'stroke="none"') + O(138, 180, 6, 9, INK, 'stroke="none"') + LINE('M94 206Q124 216 150 202', 7) + LINE('M146 206L190 218M190 218L204 208M190 218L206 226', 6, '#1f7a63')
  + [0, 1, 2, 3, 4, 5, 6].map((i) => O(60 + i * 20, 238 + Math.sin((i / 6) * Math.PI) * 16, 13, 13, i % 2 ? AMBER : '#e2603f', 'stroke-width="5"')).join('');

const sijjy = (): string => P('M20 268C24 232 60 214 120 214C180 214 216 232 220 268Z', PINK) + P('M96 200H144V222L120 240L96 222Z', CREAM)
  + `<g transform="translate(20 4) scale(2.02)" stroke="none">${markBody}</g>` + LINE('M28 96C20 10 206 -14 222 84', 11) + `<rect x="12" y="88" width="28" height="52" rx="12" fill="${AMBER}"/><rect x="206" y="78" width="28" height="52" rx="12" fill="${AMBER}"/>` + LINE('M24 140C26 190 54 204 84 200', 8) + O(90, 199, 11, 8, INK);

const DRAW: Record<Who, (m: Mood) => string> = { cop, dogs, uncle, rival, cow, sijjy };
/** What each portrait is printed on. */
export const FACE_PLATE: Record<Who, { ground: string; dots: string }> = {
  cop: { ground: '#8fc4e6', dots: '#2f6bff' }, dogs: { ground: '#ffd08a', dots: '#e2603f' }, uncle: { ground: '#ffae1f', dots: '#e8342f' },
  rival: { ground: '#c3a6e0', dots: '#7b3fa8' }, cow: { ground: '#9fd8b8', dots: '#1f7a63' }, sijjy: { ground: '#ffb9c9', dots: '#ff2e74' },
};

let serial = 0;
export function face(who: Who, mood: Mood = 'calm', cls = ''): string {
  const id = `ht${++serial}`;
  return `<svg class="face ${cls}" viewBox="-14 -12 268 272" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><defs><pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="4" cy="4" r="2.5" fill="${INK}"/></pattern><clipPath id="${id}c"><path d="M-60 -60H300V260H-60Z"/></clipPath></defs><g clip-path="url(#${id}c)" stroke="${INK}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round">${DRAW[who](mood).replaceAll('#HT', `#${id}`)}</g></svg>`;
}
