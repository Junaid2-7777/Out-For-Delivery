import { describe, expect, it } from 'vitest';
import { BEATS, FILLS } from './kit';
import { FALLBACK, LINES, Picker, again, arrangement, bassAt, book, droneAt, hits, near, pc, seconds, under, type Book, type Entry } from './score';
import { PLAYLIST } from './songs';
import type { Level } from './songs/song';
import { SPECIALS } from './songs/specials';

const LEVELS = Object.keys(FALLBACK) as Level[], specials = Object.values(SPECIALS), songs = [...PLAYLIST, ...specials];
const entries = (b: Book) => [...Object.values(b.play).flat(), ...(b.out ? [b.out] : [])] as Entry[];
/** the notes a composer marked as passing, by pitch class */
const passing = (b: Book) => new Set([...JSON.stringify(b.song).matchAll(/~([A-G][#b]?)/g)].map((m) => pc({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1][0]]! + (m[1][1] === '#' ? 1 : m[1][1] === 'b' ? -1 : 0))));

describe('the playlist', () => {
  it('has names of its own and opens with the theme', () => { expect(new Set(songs.map((s) => s.name)).size).toBe(songs.length); expect(PLAYLIST[0].name).toBe('theme'); });
  it('keeps the hook everybody knows, and shows it first', () => {
    const t = book(PLAYLIST[0]).parts.get('hook')!; expect([...t.lead[0][0].n.subarray(0, 32)].filter(Boolean)).toEqual([74, 74, 78, 81, 79, 78, 75, 78, 74]);
  });
});
describe.each(songs.map((s) => [s.name, s] as const))('%s', (_, song) => {
  const b = book(song), ok = (n: number) => b.scale.includes(pc(n)), loose = passing(b), main = PLAYLIST.includes(song); // book() itself throws on a wrong length, a wrong note or an unknown name
  it('stays in its scale, but for notes marked as passing', () => {
    for (const p of b.parts.values()) {
      for (const c of p.harmony) for (const n of [c.root, c.third, c.fifth, ...c.v]) expect(ok(n), `${p.name} chord ${c.name} note ${n}`).toBe(true);
      for (const [what, take] of [...p.lead.flat().map((t) => ['lead', t] as const), ...p.second.map((t) => ['second', t] as const)]) take.n.forEach((n, i) => { if (n) expect(ok(n) || loose.has(pc(n)), `${p.name} ${what} bar ${i >> 4} step ${i % 16} note ${n}`).toBe(true); });
    }
    for (const l of b.licks) for (const n of l.n) if (n) expect(ok(n) || loose.has(pc(n))).toBe(true);
    for (const e of entries(b)) if (e.player.bass) for (let i = 0; i < e.part.bars * 16; i++) { const h = i >> 3, n = bassAt(b, e.player.bass, i >> 4, i % 16, e.part.harmony[h], e.part.harmony[h + 1] ?? e.part.harmony[0]); if (n) expect(ok(n), `${e.name} bass bar ${i >> 4} step ${i % 16} note ${n}`).toBe(true); }
  });
  it('writes in the range the band can play, in whole phrases', () => {
    for (const p of b.parts.values()) {
      expect([4, 8, 12, 16], p.name).toContain(p.bars);
      for (const t of p.lead.flat()) for (const n of t.n) if (n) { expect(n, `${p.name} lead`).toBeGreaterThanOrEqual(60); expect(n, `${p.name} lead`).toBeLessThanOrEqual(93); }
      for (const t of p.second) for (const n of t.n) if (n) { expect(n, `${p.name} second`).toBeGreaterThanOrEqual(55); expect(n, `${p.name} second`).toBeLessThanOrEqual(90); }
      for (const c of p.harmony) { expect(c.root, c.name).toBeGreaterThanOrEqual(33); expect(c.root, c.name).toBeLessThanOrEqual(50); for (const n of c.v) { expect(n, c.name).toBeGreaterThanOrEqual(55); expect(n, c.name).toBeLessThanOrEqual(76); } }
    }
  });
  it('lands on chord notes where the chords change, nearly always', () => {
    let good = 0, all = 0; for (const p of b.parts.values()) for (const [t] of p.lead) t.n.forEach((n, i) => { if (n && i % 8 === 0) { all++; if (p.harmony[i >> 3].v.some((v) => pc(v) === pc(n)) || pc(n) === pc(b.scale[0] + 7)) good++; } });
    expect(good / Math.max(1, all)).toBeGreaterThanOrEqual(0.85);
  });
  it('gives the voice under the tune and the open strings notes that agree', () => {
    for (const p of b.parts.values()) { for (const [t] of p.lead) t.n.forEach((n, i) => { if (n) { const c = p.harmony[i >> 3], u = under(n, c); expect(n - u).toBeGreaterThanOrEqual(3); } }); for (const c of p.harmony) for (let s = 0; s < 16; s++) { const d = droneAt(b, c, s); if (d) expect([1, 11], `${p.name} drone under ${c.name}`).not.toContain(pc(d - c.root)); } }
  });
  it('never holds the second voice a semitone against the tune', () => {
    for (const p of b.parts.values()) for (const [t] of p.lead) for (const u of p.second) { let run = 0, a = 0, c = 0; for (let i = 0; i < t.n.length; i++) { if (i % 16 === 0) run = 0; if (t.n[i]) a = i; if (u.n[i]) c = i; const on = t.n[a] && u.n[c] && i < a + t.len[a] && i < c + u.len[c] && [1, 11].includes(pc(t.n[a] - u.n[c])); run = on ? run + 1 : 0; expect(run, `${p.name} bar ${i >> 4} step ${i % 16}: ${t.n[a]} against ${u.n[c]}`).toBeLessThan(4); } }
  });
  it('leaves room: no lead fills two bars running', () => {
    for (const p of b.parts.values()) for (const [t] of p.lead) for (let i = 0; i + 1 < p.bars; i++) expect([...t.n.subarray(i * 16, i * 16 + 32)].filter(Boolean).length, `${p.name} bars ${i} and ${i + 1}`).toBeLessThan(29);
  });
  it('never plays the same thing twice running, and never the same section with the same band in one arrangement', () => {
    for (const l of LEVELS) { const a = arrangement(b, l); expect(new Set(a.map((e) => e.name)).size, l).toBe(a.length); a.forEach((e, i) => { const next = a[i + 1] ?? a[again(a)]; if (a.length > 1) { expect(next.name).not.toBe(e.name); if (main) expect(next.part.name === e.part.name && next.up === e.up, `${l}: ${e.name} then ${next.name}`).toBe(false); } }); }
  });
  if (main) {
    it('runs at least ninety seconds at each heat, and says how it ends', () => { for (const l of ['calm', 'chase', 'boil'] as const) { expect(b.play[l], l).toBeDefined(); expect(seconds(b, l), l).toBeGreaterThanOrEqual(90); } expect(b.out).not.toBeNull(); expect(b.out!.part.bars).toBeLessThanOrEqual(8); });
    it('has contrast: four bands a level, and each level sounds of its own', () => { for (const l of ['calm', 'chase', 'boil'] as const) expect(new Set(b.play[l]!.map((e) => e.player.name)).size, l).toBeGreaterThanOrEqual(4); expect(song.play.calm).not.toBe(song.play.chase); expect(song.play.chase).not.toBe(song.play.boil); });
  }
});
describe('the late-shift specials', () => {
  it('go a minute without coming round, and open on something new each visit', () => { for (const x of specials) { const b = book(x), a = arrangement(b, 'calm'); expect(seconds(b, 'calm'), x.name).toBeGreaterThanOrEqual(60); expect(new Set(a.map((e) => e.part.name)).size, x.name).toBeGreaterThanOrEqual(4); expect(new Set(a.map((e) => e.player.name)).size, x.name).toBeGreaterThanOrEqual(4); } });
});
describe('the band', () => {
  it('knows patterns of whole bars', () => {
    for (const [k, x] of Object.entries(LINES)) expect(x.replace(/\|/g, '').length % 16, k).toBe(0);
    for (const [k, x] of [...Object.entries(BEATS), ...Object.values(FILLS).flat().map((f, i) => [`fill ${i}`, f] as const)]) for (const [lane, s] of Object.entries(x)) if (lane !== 'fill') { expect(s.replace(/[|\s]/g, '').length % 16, `${k} ${lane}`).toBe(0); expect(s, `${k} ${lane}`).toMatch(/^[x.1-9| ]+$/); }
    for (const f of Object.values(FILLS)) { expect(f.length).toBe(8); f.forEach((x, i) => { const h = hits(x); for (let s = 0; s < (i < 4 ? 12 : 8); s++) expect(h.steps[s].length, `fill ${i} step ${s}`).toBe(0); }); }
  });
  it('never picks the same thing twice running', () => { const p = new Picker(); for (const n of [2, 3, 4]) { let was = -1; for (let i = 0; i < 200; i++) { const k = p.pick('x' + n, n); expect(k).not.toBe(was); expect(k).toBeLessThan(n); was = k; } } });
  it('finds the next note of a scale', () => { expect(near([2, 3, 6], 62, 1)).toBe(63); expect(near([2, 3, 6], 62, -1)).toBe(54); });
});
