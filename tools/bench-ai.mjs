// Times every AI job through the running game server and prints what came back.
// Usage: node tools/bench-ai.mjs [calls per job] [base url] [pause ms]. The pause keeps us under the provider's 25 a minute.
// Needs no key: only the server has one.
const runs = Number(process.argv[2] ?? 10), url = `${process.argv[3] ?? 'http://localhost:5173'}/api/ai`;
const pause = Number(process.argv[4] ?? 4600);
const riders = [
  { customer: 'Farah, 3rd floor', dish: 'Birthday cake, 1 kg', note: 'The name is spelled right for once. Do not smudge it.', traits: ['fragile'], drop: 'Lotus Apartments' },
  { customer: 'Library desk', dish: 'Lemon tea', note: 'We can hear you thinking about the horn.', traits: ['quiet'], drop: 'Town Library' },
  { customer: 'Tarun and dog', dish: 'Fish fry, two plates', note: 'My dog ordered this. I only have the phone.', traits: ['smelly'], drop: 'Beach Road' },
  { customer: 'Mr. Dsouza', dish: 'Atta 10 kg, rice 10 kg', note: 'No lift. There used to be hope, also gone.', traits: ['heavy'], drop: 'Colony Gate' },
];
const zones = ['underpass', 'market', 'maidan', 'beach'];
const jobs = {
  orders: (i) => ({ kind: 'orders', count: 4, maxTraits: i % 3 ? 2 : 1, condition: ['clear_evening', 'match_day', 'wedding_season'][i % 3], avoid: ['Rajma chawal', 'Mango kulfi'] }),
  'reviews at pickup': (i) => ({ kind: 'reviews', want: ['perfect', 'good', 'late', 'damaged', 'ruined', 'stolen'], ...riders[i % 4], ride: null }),
  'reviews on approach': (i) => ({ kind: 'reviews', want: i % 4 === 1 ? ['honked', 'good', 'late'] : ['good', 'damaged', 'late'], ...riders[i % 4], ride: { secondsLeft: 7, condition: 58, bites: i % 3, hits: 2, nearMisses: 4, horns: i % 2 * 5, driftSeconds: 6, chasers: ['dogs', 'cop'].slice(i % 2) } }),
  debrief: (i) => ({
    kind: 'debrief', end: i % 2 ? { cause: i % 4 === 1 ? 'busted' : 'wrecked', by: i % 4 === 1 ? 'cop' : 'uncle', zone: zones[i % 4] } : null, earnings: 640 + i * 70, deliveries: 3 + (i % 4), failures: 1, seconds: 210,
    orders: [{ dish: 'Birthday cake, 1 kg', outcome: 'damaged', bites: 2, honked: false }, { dish: 'Lemon tea', outcome: 'good', bites: 0, honked: true }],
    style: { side: i % 2 ? 'left' : null, sideShare: 0.7, driftShare: 0.1 * (i % 4), favourite: 'market', hideout: zones[i % 4], topSpeed: 19 },
    stats: { nearMisses: 14, wrecks: 3, chaserOnChaser: 1, redLights: 4, bites: 2 },
    nemeses: [{ kind: 'cop', name: 'SI Verghese', meetings: 3, lastTactic: 'wait_at_favourite', lastOutcome: 'lost you' }, { kind: 'dogs', name: 'The Maidan Boys', meetings: 1, lastTactic: null, lastOutcome: '' }, { kind: 'uncle', name: 'Uncle Mathur', meetings: 2, lastTactic: 'spawn_on_sight', lastOutcome: 'got wrecked' }, { kind: 'rival', name: 'Bunty', meetings: 1, lastTactic: null, lastOutcome: '' }].slice(0, 1 + (i % 4)),
  }),
  daily: (i) => ({ kind: 'daily', condition: ['evening_rush', 'wedding_season', 'dog_day', 'vip_movement', 'road_work', 'match_day'][i % 6], weekday: i % 7 }),
};
const rows = [];
for (const [name, make] of Object.entries(jobs)) {
  const ms = [], models = {}; let missed = 0;
  console.log(`\n## ${name}`);
  for (let i = 0; i < runs; i++) {
    await new Promise((r) => setTimeout(r, pause));
    const t = performance.now();
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(make(i)) }), body = await res.json();
    if (!body.ok) { missed++; console.log(`fallback (${res.status})`); continue; }
    ms.push(performance.now() - t); models[body.model] = (models[body.model] ?? 0) + 1;
    console.log(JSON.stringify(body.data));
  }
  ms.sort((a, b) => a - b);
  const at = (p) => (ms.length ? Math.round(ms[Math.min(ms.length - 1, Math.ceil(ms.length * p) - 1)]) : NaN);
  rows.push({ name, p50: at(0.5), p95: at(0.95), missed, models: Object.entries(models).map(([m, n]) => `${m} ${n}`).join(', ') });
}
console.log('\n| Job | p50 ms | p95 ms | Fallbacks | Answered by |\n|---|---|---|---|---|');
for (const r of rows) console.log(`| ${r.name} | ${r.p50} | ${r.p95} | ${r.missed} of ${runs} | ${r.models} |`);
