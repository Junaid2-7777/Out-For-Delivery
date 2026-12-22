// Headless balance report. A robot (clean analogue autopilot) and a human (digital keys, slow, sloppy) play many shifts.
// Run: npx vitest run --dir tools   then read node_modules/.balance.txt. PILOT=human|robot and N=20 narrow it, FROM=20 starts at a later seed so shards can run side by side.
import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { Game } from '../src/game/game';
import { Rng } from '../src/game/rng';
import { HumanPilot } from './pilot';

const FROM = Number(process.env.FROM ?? 0), LIMIT = 240, DT = 1 / 60;
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : -1; };
const f1 = (n: number) => n.toFixed(1);

function report(who: 'human' | 'robot', N: number): string {
  const zones: Set<string>[] = [], rows: string[] = [], cause: Record<string, number> = {}, hurt: Record<string, number> = {}, wreckBy: Record<string, number> = {}, fails: Record<string, number> = {};
  const col: Record<string, number[]> = {}, put = (k: string, v: number) => (col[k] ??= []).push(v);
  const real = Math.random;
  for (let i = FROM; i < FROM + N; i++) {
    const rng = new Rng(1000 + i * 77); Math.random = () => rng.next();
    const g = new Game(), { ctx } = g, { bus } = ctx; let done = false, pickT = 0, how = 'alive';
    const at: Record<string, number> = {}, first = (k: string) => { at[k] ??= ctx.run.time; };
    g.onOffer = (c) => { if (who === 'robot') g.pick(c[0]); else pickT = 1.2; }; g.onSummary = () => { done = true; };
    // FIRST=1 rides as somebody's first ever shift; otherwise they have done a few.
    g.store.data.runs = process.env.FIRST ? 0 : 6;
    // Longest ride to a pickup, and the districts the jobs led to.
    const been = new Set<string>(); zones.push(been); let empty = 0, asked = 0;
    bus.on('orderNew', (e) => { asked = ctx.run.time; been.add(e.order.pickup.zone); been.add(e.order.drop.zone); }); bus.on('orderPickup', () => { empty = Math.max(empty, ctx.run.time - asked); });
    g.street.build(ctx); g.start('shift'); g.autopilot = who === 'robot';
    const pilot = new HumanPilot(g, i + 1, (i % 5) / 4);
    let flag: string | null = null, hot = 0, hotWrecks = 0, dogT = 0, stuck = 0, stuckMax = 0, walls = 0, over = 0, frames = 0, lastBeat = 0, gapBeat = 0;
    const beat = () => { gapBeat = Math.max(gapBeat, ctx.run.time - lastBeat); lastBeat = ctx.run.time; };
    bus.on('nearMiss', () => first('near')); bus.on('bite', () => first('bite')); bus.on('orderDone', (e) => { if (e.result.delivered) first('drop'); else { const k = `${e.result.outcome}:${e.result.condition <= 0 ? 'smashed' : ctx.run.order === null && e.result.lateBy > 90 ? 'stolen' : 'time'}`; fails[k] = (fails[k] ?? 0) + 1; } });
    bus.on('playerHurt', (e) => { first('hit'); flag = e.by ?? 'none'; });
    bus.on('impact', (e) => { if (e.with === 'wall' && e.strength > 7) walls++; if (flag) { const k = e.with === 'chaser' ? flag : e.with; hurt[k] = (hurt[k] ?? 0) + 1; flag = null; } });
    bus.on('chaserWreck', (e) => { const k = `${e.chaser.kind}:${e.by}`; wreckBy[k] = (wreckBy[k] ?? 0) + 1; if (ctx.run.heat >= 3) hotWrecks++; });
    bus.on('chaserSpawn', beat); bus.on('heat', beat); bus.on('chaserWake', beat);
    // Anything worth a gasp: how long does the player ever go without one, and does the theft story get told?
    let thrillAt = 0, dull = 0; let dullAt = ''; const thrill = () => { const d = ctx.run.time - thrillAt; if (d > dull) { dull = d; dullAt = `@${thrillAt.toFixed(0)}`; } thrillAt = ctx.run.time; };
    for (const k of ['nearMiss', 'bite', 'chaserWreck', 'orderStolen', 'orderRecovered', 'orderDone', 'chaserWake', 'playerHurt', 'special'] as const) bus.on(k, thrill);
    let steals = 0, back = 0; bus.on('orderStolen', () => { steals++; first('steal'); }); bus.on('orderRecovered', () => { back++; });
    const specials: string[] = []; bus.on('special', (e) => specials.push(`${ctx.run.time.toFixed(0)}:${e.name}`)); bus.on('specialEnd', (e) => specials.push(`${ctx.run.time.toFixed(0)}:${e.wiped ? 'WIPED' : 'outlasted'} ${e.pay}`));
    let most = 0; bus.on('chaserWake', (e) => { if (/Strays|Three|Back Lane|Regulars/.test(e.chaser.name)) specials.push(`${ctx.run.time.toFixed(0)}:strays`); });
    bus.on('popup', (e) => { if (e.tone === 'bad' || /police|challan/.test(e.text)) specials.push(`${ctx.run.time.toFixed(0)}:${e.text.split(/[!:]/)[0]}`); });
    bus.on('runEnd', (e) => { how = e.cause; });
    const idle = { steer: 0, drift: false, brake: false, horn: false, use: false };
    for (let f = 0; f < (LIMIT + 60) / DT && !done && ctx.run.time < LIMIT; f++) {
      if (ctx.run.phase === 'picking' && who === 'human') { if ((pickT -= DT) <= 0) { const o = ctx.run.upgrades; g.pick(rng.pick(['nitro', 'biscuits', 'oil', 'helmet', 'airhorn', 'longarm'].filter((u) => !o.includes(u as never))) as never); } }
      g.frame(DT, who === 'human' ? pilot.step(DT) : idle);
      if (ctx.run.phase !== 'playing') continue;
      if (ctx.run.heat >= 3) hot += DT; most = Math.max(most, ctx.chasers.length);
      const p = ctx.player;
      if (f % 30 === 0) { // pairs of vehicles drawn inside each other, on screen
        frames++; const vs = ctx.vehicles.filter((v) => Math.abs(v.x - p.x) < 45 && Math.abs(v.z - p.z) < 32);
        const pts = (v: (typeof vs)[number]) => [-1, 0, 1].map((k) => [v.x + Math.sin(v.h) * v.halfLen * k, v.z + Math.cos(v.h) * v.halfLen * k]);
        for (let a = 0; a < vs.length; a++) for (let b = a + 1; b < vs.length; b++) if (pts(vs[a]).some(([x, z]) => pts(vs[b]).some(([X, Z]) => Math.hypot(x - X, z - Z) < (vs[a].r + vs[b].r) * 0.75))) { over++; break; }
      }
      if (ctx.chasers.some((c) => c.kind === 'dogs' && c.state === 'chase' && Math.hypot(c.x - p.x, c.z - p.z) < 9)) { dogT += DT; first('dog'); }
      if (p.speed < 3) { stuck += DT; stuckMax = Math.max(stuckMax, stuck); } else stuck = 0;
    }
    const r = ctx.run, s = r.stats; cause[how] = (cause[how] ?? 0) + 1;
    put('time', r.time); put('del', r.deliveries); put('rs', r.earnings); put('near', s.nearMisses); put('bites', s.bites); put('mult', s.bestMultiplier); put('stuckMax', stuckMax); put('wallsPerMin', walls / r.time * 60);
    put('overlapPct', 100 * over / Math.max(1, frames)); put('hot', hot); put('hotWrecks', hotWrecks); put('quiet', gapBeat); put('dull', dull); put('steals', steals); put('back', back); put('empty', empty); put('zones', been.size);
    for (const k of ['near', 'dog', 'bite', 'drop', 'hit']) if (at[k] !== undefined) put(`first_${k}`, at[k]);
    rows.push(`${r.time.toFixed(0)}s ${how} del=${r.deliveries} fail=${r.failures} rs=${r.earnings} heat=${f1(r.heat)} near=${s.nearMisses} wreck=${s.wrecks} bites=${s.bites} mult=${f1(s.bestMultiplier)} dogT=${f1(dogT)} stuck=${f1(stuckMax)} walls=${walls} empty=${f1(empty)} dull=${f1(dull)}${dullAt} most=${most} steals=${steals}/${back} first ${Object.entries(at).map(([k, v]) => `${k}=${f1(v)}`).join(' ')} | ${specials.join(', ')}`);
  }
  Math.random = real;
  const sum = (k: string) => (col[k] ?? []).reduce((a, b) => a + b, 0);
  return `== ${who}\n${rows.join('\n')}\nMEDIAN ${Object.entries(col).filter(([k]) => k !== 'hot' && k !== 'hotWrecks' && k !== 'steals' && k !== 'back').map(([k, v]) => `${k}=${f1(med(v))}`).join(' ')}\nMEAN bites=${f1(sum('bites') / N)} del=${f1(sum('del') / N)}  one wreck per ${f1(sum('hot') / Math.max(1, sum('hotWrecks')))}s at heat 3+  steals=${sum('steals')} recovered=${sum('back')}  no delivery: ${col.del.filter((d) => !d).length}/${N}\nENDS ${JSON.stringify(cause)} SEGMENTS ${JSON.stringify(hurt)} FAILS ${JSON.stringify(fails)} WRECKS ${JSON.stringify(wreckBy)}\nDISTRICTS ${zones.map((z) => [...z].map((k) => k.slice(0, 4)).join('+')).join(' | ')}  all together ${new Set(zones.flatMap((z) => [...z])).size}\n`;
}

it('balance', () => {
  const N = Number(process.env.N ?? 16), who = process.env.PILOT;
  let out = '';
  if (who !== 'robot') out += report('human', N);
  if (who !== 'human') out += report('robot', Math.min(N, who ? N : 8));
  writeFileSync(process.env.OUT ?? 'node_modules/.balance.txt', out);
}, 90000);
