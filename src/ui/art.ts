/** Every drawing in the interface, as inline SVG. Flat inks and one key-line, no image files. */
import type { ChaserKind, UpgradeId } from '../types';
import { markBody } from './brand';
export { face, FACE_PLATE, type Mood, type Who } from './faces';

const INK = '#2a2050', CREAM = '#fff1d8', PINK = '#ff2e74';

// ---------------------------------------------------------------- lettering
// Drawn by hand on a 140-unit cap height with a 36-unit stem. Only the letters the logo needs.
const G: Record<string, [number, string]> = {
  /** the first O is a scooter wheel */
  '0': [140, 'M70 0a70 70 0 1 0 0 140a70 70 0 1 0 0-140ZM70 34a36 36 0 1 1 0 72a36 36 0 1 1 0-72ZM70 53a17 17 0 1 0 0 34a17 17 0 1 0 0-34Z'],
  O: [102, 'M51 0a51 51 0 0 1 51 51V89a51 51 0 0 1-102 0V51a51 51 0 0 1 51-51ZM51 35a15 15 0 0 0-15 15V90a15 15 0 0 0 30 0V50a15 15 0 0 0-15-15Z'],
  U: [104, 'M0 0H36V88a16 16 0 0 0 32 0V0H104V88a52 52 0 0 1-104 0Z'],
  T: [98, 'M0 0H98V36H67V140H31V36H0Z'],
  F: [82, 'M0 0H82V34H36V56H74V90H36V140H0Z'],
  R: [104, 'M0 0H58a46 46 0 0 1 22 86L106 140H66L46 94H36V140H0ZM36 32V64H54a16 16 0 0 0 0-32Z'],
  D: [104, 'M0 0H52a52 52 0 0 1 52 52V88a52 52 0 0 1-52 52H0ZM36 36V104H52a16 16 0 0 0 16-16V52a16 16 0 0 0-16-16Z'],
  E: [82, 'M0 0H82V34H36V53H74V87H36V106H82V140H0Z'],
  L: [78, 'M0 0H36V104H78V140H0Z'],
  I: [36, 'M0 0H36V140H0Z'],
  V: [112, 'M0 0H39L56 82L73 0H112L77 140H35Z'],
  Y: [108, 'M0 0H41L54 45L67 0H108L72 90V140H36V90Z'],
};

export function word(s: string, x: number, y: number, k: number, gap: number, kern: Record<string, number> = {}): { svg: string; end: number } {
  let svg = '', at = x;
  for (let i = 0; i < s.length; i++) {
    const [w, d] = G[s[i]];
    svg += `<path fill-rule="evenodd" transform="translate(${at.toFixed(1)} ${y}) scale(${k})" d="${d}"/>`;
    at += (w + gap + (kern[s.slice(i, i + 2)] ?? 0)) * k;
  }
  return { svg, end: at - gap * k };
}

const LETTERS = word('0UT', 0, 0, 1.5, 7).svg + word('FOR', 548, 116, 0.67, 8).svg
  + word('DELIVERY', 0, 226, 1, 8, { LI: 0, IV: -2, VE: -4, RY: -10 }).svg
  + '<path d="M-74 38H-14V56H-74ZM-112 92H-18V110H-112ZM-62 146H-10V164H-62Z"/>';


const TILT = 'rotate(-5) skewX(-9)';
const VIEW = '-178 -92 990 510';

/** The hand-set logo: paper sticker, slipped pink plate, violet key plate. */
export function logo(): string {
  return `<svg class="logo" viewBox="${VIEW}" role="img" aria-label="Out for Delivery"><g transform="${TILT}" stroke-linejoin="round">
    <g class="lg-die" fill="${INK}" stroke="${INK}" stroke-width="42" transform="translate(9 13)">${LETTERS}</g>
    <g class="lg-paper" fill="${CREAM}" stroke="${CREAM}" stroke-width="38">${LETTERS}<path d="M20 60H730V330H30ZM440 6H700V200H400V30ZM-66 47H40V155H-58Z"/></g>
    <g class="lg-pink" fill="${PINK}" transform="translate(9 9)">${LETTERS}</g>
    <g class="lg-ink" fill="${INK}">${LETTERS}</g>
    <g class="lg-mark" transform="translate(568 -20) skewX(9) scale(1.24)">${markBody}</g>
  </g></svg>`;
}

/** Loader: the same letters as an outline, with ink rising inside them. */
export function logoLoader(): string {
  return `<svg class="logo" viewBox="${VIEW}" aria-hidden="true"><defs><clipPath id="ld-clip"><rect data-k="fill" x="-240" y="-110" width="1200" height="560"/></clipPath></defs>
    <g transform="${TILT}" fill="none" stroke="${INK}" stroke-width="3" stroke-linejoin="round" opacity=".55">${LETTERS}</g>
    <g clip-path="url(#ld-clip)"><g transform="${TILT}"><g fill="${PINK}" transform="translate(9 8)">${LETTERS}</g><g fill="${INK}">${LETTERS}</g></g></g></svg>`;
}

// ---------------------------------------------------------------- small marks
const svg = (body: string, box = '0 0 100 100', cls = ''): string => `<svg class="${cls}" viewBox="${box}" aria-hidden="true"><g stroke="${INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`;

const FLAME = 'M20 2C23 11 34 16 34 30C34 41 28 47 20 47C12 47 6 41 6 31C6 24 10 21 11 14C15 16 17 19 17 23C21 18 22 10 20 2Z';
export const flame = (i: number): string => `<svg viewBox="-2 -2 44 53" aria-hidden="true"><defs><clipPath id="fl${i}"><rect class="fl-clip" x="-2" y="-2" width="44" height="53"/></clipPath></defs>
  <path d="${FLAME}" stroke="${CREAM}" stroke-width="11" stroke-linejoin="round"/><path d="${FLAME}" fill="${INK}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/><path d="${FLAME}" fill="#5a4c86"/>
  <g clip-path="url(#fl${i})"><path d="${FLAME}" fill="#ffae1f"/><path d="M20 24C22 30 27 32 27 38C27 43 24 46 20 46C16 46 13 43 13 38C13 34 18 31 20 24Z" fill="#e2603f"/></g></svg>`;

const STAR = 'M12 1.5L15.2 8.4L22.8 9.3L17.2 14.4L18.7 21.9L12 18.2L5.3 21.9L6.8 14.4L1.2 9.3L8.8 8.4Z';
export function stars(n: number, cls = 'stars'): string {
  let s = '';
  for (let i = 0; i < 5; i++) s += `<path d="${STAR}" transform="translate(${i * 25 + 1} 1) rotate(${(i % 2 ? 4 : -5)} 12 12)" fill="${i < Math.round(n) ? INK : 'none'}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round" ${i < Math.round(n) ? '' : 'opacity=".4"'}/>`;
  return `<svg class="${cls}" viewBox="0 0 127 26" role="img" aria-label="${Math.round(n)} of 5 stars">${s}</svg>`;
}

export const scooterIcon = `<svg viewBox="0 0 74 48" aria-hidden="true"><g fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M50 6H58L64 32" /><path d="M56 16L48 30H34L30 20H12" /></g><rect x="4" y="2" width="22" height="17" rx="2" fill="${PINK}" stroke="${INK}" stroke-width="3"/><path d="M9 21H33L37 31H8Z" fill="${INK}"/><circle cx="16" cy="37" r="8" fill="${CREAM}" stroke="${INK}" stroke-width="5"/><circle cx="63" cy="37" r="8" fill="${CREAM}" stroke="${INK}" stroke-width="5"/></svg>`;
export const bagIcon = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M16 16V11a8 8 0 0 1 16 0V16" fill="none" stroke="${INK}" stroke-width="4.5"/><path d="M7 15H41L44 45H4Z" fill="${INK}"/><path d="M14 27H34" stroke="${CREAM}" stroke-width="4" stroke-linecap="round"/></svg>`;

/** Edge-arrow marks: one silhouette per kind so they never depend on colour alone. */
export const KIND_ICON: Record<ChaserKind, string> = {
  dogs: `<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="${INK}"><ellipse cx="20" cy="27" rx="9.5" ry="8"/><ellipse cx="7.5" cy="18.5" rx="4" ry="5.2" transform="rotate(-24 7.5 18.5)"/><ellipse cx="15" cy="10.5" rx="4" ry="5.6" transform="rotate(-8 15 10.5)"/><ellipse cx="25" cy="10.5" rx="4" ry="5.6" transform="rotate(8 25 10.5)"/><ellipse cx="32.5" cy="18.5" rx="4" ry="5.2" transform="rotate(24 32.5 18.5)"/></g></svg>`,
  cop: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M3 13H23A10.5 10.5 0 1 1 12.500 23.500V20H3Z" fill="${CREAM}"/><circle cx="23" cy="23.500" r="4.200" fill="${INK}"/><path d="M28 9L31 4M34 13L38 10" stroke="${CREAM}" stroke-width="3" stroke-linecap="round"/></svg>`,
  uncle: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M4 30V20L8 18L12 9H28L32 18L36 20V30Z" fill="${CREAM}"/><path d="M11 18L14.500 12H25.500L29 18Z" fill="${INK}"/><path d="M6 30H13V35H6ZM27 30H34V35H27Z" fill="${CREAM}"/><path d="M8 21.500L14 24M32 21.500L26 24" stroke="${INK}" stroke-width="3" stroke-linecap="round"/></svg>`,
  rival: `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M14 13V10a6 6 0 0 1 12 0V13" fill="none" stroke="${INK}" stroke-width="3.500"/><path d="M7 13H33L35.500 36H4.500Z" fill="${INK}"/><path d="M23 16L14 26H20L17 34L27 23H21Z" fill="#ffd21f"/></svg>`,
};
export const KIND_COLOUR: Record<ChaserKind, string> = { dogs: '#d98a4b', cop: '#2f6bff', uncle: '#e8342f', rival: '#ffd21f' };

/** Nemesis portraits: matchbox-label heads. */
export const PORTRAIT: Record<ChaserKind, string> = {
  dogs: svg(`<path d="M20 46C8 30 8 14 16 8C26 12 34 18 38 26" fill="#8f5227"/><path d="M80 46C92 30 92 14 84 8C74 12 66 18 62 26" fill="#8f5227"/><path d="M50 20C74 20 82 38 80 54C79 66 70 70 68 80C66 90 58 94 50 94C42 94 34 90 32 80C30 70 21 66 20 54C18 38 26 20 50 20Z" fill="#d98a4b"/><path d="M50 50C62 54 68 64 66 76C64 88 58 92 50 92C42 92 36 88 34 76C32 64 38 54 50 50Z" fill="${CREAM}" stroke="none"/><path d="M28 38L41 45M72 38L59 45"/><circle cx="37" cy="51" r="4" fill="${INK}"/><circle cx="63" cy="51" r="4" fill="${INK}"/><path d="M42 60H58L50 69Z" fill="${INK}"/><path d="M50 69V75M37 77C44 74 56 74 63 77" fill="none"/><path d="M41 77L44 84L47 76M59 77L56 84L53 76" fill="#fff" stroke-width="3"/>`),
  cop: svg(`<path d="M24 44V62C24 82 36 94 50 94C64 94 76 82 76 62V44Z" fill="#b9774a"/><path d="M12 32C14 14 34 6 50 6C66 6 86 14 88 32L78 44H22Z" fill="${CREAM}"/><path d="M20 38H80V49H20Z" fill="#2f6bff"/><path d="M16 49H84C78 58 66 59 50 59C34 59 22 58 16 49Z" fill="${INK}"/><circle cx="50" cy="26" r="7" fill="#ffae1f"/><path d="M33 65L44 67M67 65L56 67"/><path d="M50 74C42 70 28 74 23 86C34 87 44 85 50 80C56 85 66 87 77 86C72 74 58 70 50 74Z" fill="${INK}"/>`),
  uncle: svg(`<path d="M22 40C18 60 22 94 50 94C78 94 82 60 78 40C76 20 64 8 50 8C36 8 24 20 22 40Z" fill="#e0905f"/><path d="M22 36C12 38 12 56 21 60M78 36C88 38 88 56 79 60" fill="#e0905f"/><path d="M21 34C20 44 21 48 23 52L28 38ZM79 34C80 44 79 48 77 52L72 38Z" fill="${CREAM}"/><path d="M36 15C44 9 58 9 66 17" fill="none" stroke-width="3"/><path d="M27 37L45 45M73 37L55 45" stroke-width="7"/><rect x="26" y="46" width="20" height="16" rx="5" fill="${CREAM}"/><rect x="54" y="46" width="20" height="16" rx="5" fill="${CREAM}"/><path d="M46 52H54"/><circle cx="38" cy="54" r="2" fill="${INK}"/><circle cx="62" cy="54" r="2" fill="${INK}"/><path d="M50 68C42 64 34 67 31 74C38 77 45 76 50 73C55 76 62 77 69 74C66 67 58 64 50 68Z" fill="${CREAM}"/><path d="M37 82H63C60 88 40 88 37 82Z" fill="#e8342f"/>`),
  rival: svg(`<path d="M30 72H70V94H30Z" fill="#b9774a"/><path d="M50 6C78 6 90 28 88 50C87 68 80 80 72 82H28C20 80 13 68 12 50C10 28 22 6 50 6Z" fill="#ffd21f"/><path d="M20 38C30 32 70 32 80 38L77 62C66 68 34 68 23 62Z" fill="${INK}"/><path d="M29 45L41 41M27 54L49 46" stroke="${CREAM}" stroke-width="4"/><path d="M54 8L42 26H51L46 38" fill="none" stroke-width="6"/><path d="M34 75H66"/>`),
};

/** Tarot-size upgrade art. Each one is drawn on a flat plate of the given ink. */
export const UPGRADE_ART: Record<UpgradeId, { plate: string; art: string }> = {
  nitro: { plate: '#8fc4e6', art: svg(`<g transform="rotate(38 50 50)"><path d="M38 72C30 84 44 86 42 98C52 92 52 88 54 84C58 90 57 92 62 95C70 84 62 78 62 72Z" fill="#ffae1f"/><rect x="33" y="24" width="34" height="50" rx="10" fill="#e2603f"/><path d="M33 40H67V56H33Z" fill="${CREAM}"/><path d="M42 24V15H58V24" fill="${INK}"/><path d="M50 15V7M42 7H58"/></g><path d="M8 30H24M4 44H16M14 16H28" />`) },
  biscuits: { plate: '#f2c14e', art: svg(`<g transform="rotate(-14 40 44)"><path d="M20 14L25 9L30 14L35 9L40 14L45 9L50 14L55 9L60 14V72L55 77L50 72L45 77L40 72L35 77L30 72L25 77L20 72Z" fill="#e2603f"/><path d="M20 28H60V52H20Z" fill="${CREAM}"/><circle cx="40" cy="40" r="8" fill="#d98a4b" stroke-width="4"/></g><circle cx="74" cy="66" r="17" fill="#d98a4b"/><circle cx="68" cy="61" r="1.500"/><circle cx="78" cy="60" r="1.500"/><circle cx="73" cy="70" r="1.500"/><circle cx="82" cy="70" r="1.500"/><path d="M42 82A12 12 0 0 1 64 90Z" fill="#d98a4b"/>`) },
  oil: { plate: '#9fd8b8', art: svg(`<path d="M12 86C12 76 30 78 40 76C54 73 58 80 72 78C92 76 94 92 76 93H26C16 93 12 91 12 86Z" fill="${INK}"/><g transform="rotate(-52 50 42)"><path d="M34 36C34 28 42 28 42 20V12H58V20C58 28 66 28 66 36V72H34Z" fill="#ffae1f"/><path d="M34 42H66V60H34Z" fill="${CREAM}"/><path d="M42 12H58" stroke-width="9"/><path d="M50 45C54 51 55 52 55 54A5 5 0 0 1 45 54C45 52 46 51 50 45Z" fill="${INK}" stroke="none"/></g><path d="M17 50C22 58 23 61 23 64A6 6 0 0 1 11 64C11 61 12 58 17 50Z" fill="${INK}" stroke-width="2"/><path d="M50 85H66" stroke="${CREAM}" stroke-width="4"/>`) },
  airhorn: { plate: '#ffb98f', art: svg(`<rect x="22" y="48" width="28" height="42" rx="7" fill="#e8342f"/><path d="M22 62H50V74H22Z" fill="${CREAM}"/><path d="M30 48V38H42V48" fill="${INK}"/><path d="M26 25H46L74 10V52L46 38H26Z" fill="${CREAM}"/><path d="M74 6V56" stroke-width="8"/><path d="M84 20L95 14M86 31H98M84 42L95 48"/>`) },
  decoy: { plate: '#c3a6e0', art: svg(`<path d="M36 32V22A14 14 0 0 1 64 22V32" fill="none" stroke-width="6"/><path d="M20 32H80L88 90H12Z" fill="#e9b983"/><path d="M20 32H80L82 44H18Z" fill="${CREAM}"/><path d="M41 60C41 49 60 49 60 60C60 67 51 67 51 74" fill="none" stroke-width="8"/><circle cx="51" cy="83" r="2.500" stroke-width="4" fill="${INK}"/><path d="M6 44L2 38M94 44L98 38M4 60H-1"/>`) },
  handbrake: { plate: '#8fc4e6', art: svg(`<path d="M22 92V44A25 25 0 0 1 72 44V58" fill="none" stroke-width="22"/><path d="M22 92V44A25 25 0 0 1 72 44V58" fill="none" stroke="#ffae1f" stroke-width="12"/><path d="M52 58H92L72 84Z" fill="#ffae1f"/><path d="M36 92V84M36 74V66M36 56V48" stroke-width="4"/>`) },
  longarm: { plate: '#9fd8b8', art: svg(`<path d="M4 92L20 62L56 40" fill="none" stroke-width="25"/><path d="M4 92L20 62L56 40" fill="none" stroke="#e2603f" stroke-width="15"/><path d="M52 32L66 24L80 27L78 34L70 36L66 47L56 51Z" fill="#b9774a"/><path d="M68 38H92L95 64H65Z" fill="${CREAM}"/><path d="M74 38V33A6 6 0 0 1 86 33V38" fill="none"/><path d="M73 50H87"/><path d="M30 28L22 20M44 20L41 9M16 40L6 36"/>`) },
  thermal: { plate: '#f2c14e', art: svg(`<path d="M16 34H70L76 90H10Z" fill="#e8342f"/><path d="M16 34L24 20H64L70 34Z" fill="${CREAM}"/><path d="M34 20V12H54V20" fill="none"/><path d="M28 78C22 68 34 64 28 54M43 78C37 68 49 64 43 54M58 78C52 68 64 64 58 54" fill="none" stroke="${CREAM}"/><path d="M78 16A7 7 0 0 1 92 16V48A12 12 0 1 1 78 48Z" fill="${CREAM}"/><path d="M85 26V56" stroke="#e8342f" stroke-width="7"/>`) },
  bone: { plate: '#ffb98f', art: svg(`<g transform="rotate(-38 50 50)"><path d="M26 40C20 26 2 32 8 46C0 54 8 72 22 64C26 66 28 60 30 60H70C72 60 74 66 78 64C92 72 100 54 92 46C98 32 80 26 74 40Z" fill="${CREAM}"/><path d="M34 51H50" stroke-width="4"/></g><path d="M14 22L24 28M30 8L36 18M84 88L74 82"/>`) },
  helmet: { plate: '#c3a6e0', art: svg(`<path d="M10 62C6 30 26 10 52 10C78 10 92 30 90 54L88 66H60L54 78H20C12 76 11 70 10 62Z" fill="#e2603f"/><path d="M50 36H90C91 46 90 56 88 64H58C50 60 48 48 50 36Z" fill="${INK}"/><path d="M60 44H74M59 52H66" stroke="${CREAM}" stroke-width="4"/><path d="M24 18C30 34 30 58 24 77M38 12C44 24 45 30 44 36" fill="none" stroke="${CREAM}" stroke-width="7"/><path d="M54 78C62 92 76 88 80 78" fill="none"/>`) },
  tatkal: { plate: '#9fd8b8', art: svg(`<g transform="rotate(-10 50 50)"><path d="M6 26H94V42A8 8 0 0 0 94 58V74H6V58A8 8 0 0 0 6 42Z" fill="${CREAM}"/><path d="M66 28V72" stroke-dasharray="1 9"/><rect x="73" y="33" width="14" height="34" rx="5" fill="${INK}"/><circle cx="80" cy="41" r="2.500" fill="#e8342f" stroke="none"/><circle cx="80" cy="50" r="2.500" fill="#f2c14e" stroke="none"/><circle cx="80" cy="59" r="4" fill="#9fd8b8" stroke="none"/><path d="M40 30L20 54H35L30 70L52 46H37Z" fill="#ffae1f"/></g>`) },
};

/** The four things you can wear on the scooter, drawn like stock on a toy-shop shelf. */
export const TOY_ART: Record<'kite' | 'rangoli' | 'nodder' | 'streamers', { plate: string; art: string }> = {
  kite: { plate: '#8fc4e6', art: svg(`<path d="M56 6L90 38L52 74L22 34Z" fill="${PINK}"/><path d="M56 6L52 74L22 34Z" fill="#ffae1f"/><path d="M22 34Q56 24 90 38M56 6L52 74" fill="none"/><path d="M52 74C46 84 34 78 28 86C22 94 12 88 8 96" fill="none"/><path d="M36 74L42 86L28 84ZM16 82L22 96L8 92Z" fill="#9fd8b8" stroke-width="4"/>`) },
  rangoli: { plate: '#c3a6e0', art: svg(`${[0, 45, 90, 135, 180, 225, 270, 315].map((a, i) => `<path transform="rotate(${a} 50 50)" d="M50 34C38 24 42 10 50 4C58 10 62 24 50 34Z" fill="${i % 2 ? '#ffae1f' : PINK}" stroke-width="4"/>`).join('')}<circle cx="50" cy="50" r="17" fill="${INK}"/><circle cx="50" cy="50" r="8" fill="${CREAM}" stroke-width="3"/>`) },
  nodder: { plate: '#9fd8b8', art: svg(`<path d="M30 92C24 70 36 60 52 60C70 60 80 72 76 92Z" fill="#d98a4b"/><path d="M42 54L46 60L40 63L48 67" fill="none" stroke-width="4"/><path d="M24 16C10 14 8 34 16 44L28 34ZM70 14C84 10 90 30 82 42L70 32Z" fill="#8f5227"/><path d="M48 8C66 8 76 20 74 36C72 52 60 58 48 58C36 58 24 52 22 36C20 20 30 8 48 8Z" fill="#e09450"/><path d="M48 32C58 34 62 42 60 48C56 56 40 56 36 48C34 42 38 34 48 32Z" fill="${CREAM}" stroke="none"/><circle cx="37" cy="28" r="3" fill="${INK}"/><circle cx="60" cy="28" r="3" fill="${INK}"/><path d="M42 38H54L48 44Z" fill="${INK}"/><path d="M8 58Q4 50 8 42M90 58Q95 50 90 44" fill="none" stroke-width="4"/>`) },
  streamers: { plate: '#ffb98f', art: svg(`<path d="M8 22H34V52H8Z" fill="${PINK}"/><path d="M34 26C50 10 58 40 74 24C82 16 90 18 96 24L92 34C80 28 72 48 56 42C46 38 42 34 34 38Z" fill="#ffae1f"/><path d="M34 42C48 34 54 64 70 54C80 48 86 54 94 58L88 68C76 62 68 76 54 68C44 62 42 52 34 52Z" fill="#9fd8b8"/><path d="M22 52C20 68 38 70 40 84C42 92 50 94 56 90" fill="none" stroke="#e8342f" stroke-width="8"/>`) },
};

/** Halftone laid by a coverage function: 0 leaves paper, 1 is solid. Drawn once per resize. */
export function halftone(c: HTMLCanvasElement, w: number, h: number, colour: string, pitch: number, cover: (u: number, v: number) => number): void {
  for (const _ of halftoneRows(c, w, h, colour, pitch, cover));
}
/** The same screen a few rows at a time, for printing in idle moments. It rasters on the CPU, so each step costs what it takes and nothing is left for the frame that shows it. */
export function* halftoneRows(c: HTMLCanvasElement, w: number, h: number, colour: string, pitch: number, cover: (u: number, v: number) => number, idle = false): Generator<void> {
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: idle })!, half = pitch * Math.SQRT1_2;
  g.fillStyle = colour; g.beginPath();
  for (let row = -1; row * half <= h + pitch; row++) {
    const y = row * half;
    for (let i = row & 1 ? -1 : 0; i * half <= w + pitch; i += 2) {
      const x = i * half, k = cover(x / w, y / h);
      if (k <= 0.02) continue;
      const r = Math.min(1, k) * pitch * 0.74;
      g.moveTo(x + r, y); g.arc(x, y, r, 0, Math.PI * 2);
    }
    if (idle && row % 3 === 0) { g.fill(); g.beginPath(); yield; }
  }
  g.fill();
}
