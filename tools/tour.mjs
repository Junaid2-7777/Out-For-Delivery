// Location scout: freezes the game, stands the scooter and camera on each spot, and saves contact sheets.
// node tools/tour.mjs --out C:/path/prefix [--night 0|1|0.5] [--spots "market,-25,-125;x,0,0"] [--cols 2] [--per 4] [--size 1600x900] [--stats 1]
import { chromium } from 'playwright-core';
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const [w, h] = arg('size', '1600x900').split('x').map(Number), night = arg('night', '0'), out = arg('out', 'tour'), cols = +arg('cols', '2'), per = +arg('per', '4');
const ALL = 'beachN,-115,-120;beachM,-115,-45;beachS,-115,60;light,-118,88;bazaarN,-65,-125;bazaarW,-85,-105;biryani,-85,-105;bazaarE,-25,-105;temple,-60,-75;bazaarS,-50,-45;aveN,0,-110;mg,0,-10;mgW,-70,-10;colony,45,-100;colonyS,45,-45;via7,85,-75;viaMG,85,-10;eastN,125,-105;eastS,125,50;maidanN,-55,30;maidanS,-55,65;banyan,-98,62;college,45,30;plaza,28,52;hub,0,88;depot,60,95;stationS,85,125;club,-60,105;southW,-70,125;south,0,125;seE,125,125;north,20,-135;neE,125,-135;polW,145,-45;polE,255,-85;kund,205,-55;chandan,175,-115;cloudW,155,55;cloudMid,205,60;pool,245,45;poolS,240,68;site,170,85;melaBazaar,215,155;fairGate,205,195;fairMid,215,235;stunt,170,245;slide,240,232;ring,275,200;harbour,-75,215;jetty,-55,235;crane,-30,225;mole,-110,250;bandar,-60,185;colonyS2,-60,155;bandarX,0,190;mill,45,215;millAlley,45,175;ferry,60,255;swBeach,-115,165';
const spots = arg('spots', ALL).split(';').map((s) => { const [n, x, z] = s.split(','); return { n, x: +x, z: +z }; });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: w, height: h } }), errs = [];
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 500)); }); p.on('pageerror', (e) => errs.push(e.message));
await p.routeWebSocket(/./, () => {}); // no hot reloads in the middle of a tour
await p.goto(`http://localhost:${arg('port', '5173')}/?mode=shift&auto=1&night=${night}`);
await p.waitForFunction(() => window.__game?.ctx.run.phase === 'playing', null, { timeout: 40000 });
await p.waitForTimeout(+arg('warm', '1500'));
await p.evaluate(() => {
  const g = window.__game, c = window.__cam; g.frame = () => 0; document.querySelector('#ui').style.display = 'none';
  const u = c.update.bind(c); window.__at = (x, z) => { const q = g.ctx.player; q.x = q.px = x; q.z = q.pz = z; q.vx = q.vz = 0; c.snap(g.ctx); };
  c.update = (ctx, x, z) => u(ctx, x, z, 0); // hold the shot
});
const shots = [];
for (const s of spots) {
  const st = await p.evaluate(async ([x, z, stats]) => {
    const r = () => new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f))), S = window.__stage, i = S.renderer.info.render;
    window.__at(x, z); await r(); await r(); const all = [i.calls, i.triangles]; if (!stats) return all;
    const city = S.scene.children.find((o) => o.isGroup), hid = S.scene.children.filter((o) => o.isGroup && o !== city && o.visible);
    hid.forEach((o) => { o.visible = false; }); await r(); const c = [i.calls, i.triangles]; hid.forEach((o) => { o.visible = true; }); return [...all, ...c];
  }, [s.x, s.z, arg('stats', '1') === '1']);
  await p.waitForTimeout(60); shots.push({ ...s, st, img: (await p.screenshot({ type: 'jpeg', quality: 88 })).toString('base64') });
}
console.log(shots.map((s) => `${s.n} all ${s.st[0]}c ${(s.st[1] / 1000).toFixed(0)}k city ${s.st[2]}c ${(s.st[3] / 1000).toFixed(0)}k`).join('\n'));
const cw = Math.round(1600 / cols), sheet = await b.newPage({ viewport: { width: cw * cols, height: 400 } });
for (let i = 0; i < shots.length; i += per) {
  await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},${cw}px)">${shots.slice(i, i + per).map((s) => `<div style="position:relative"><img style="width:100%;display:block" src="data:image/jpeg;base64,${s.img}"><b style="position:absolute;left:4px;top:4px;background:#fff;font:14px sans-serif">${s.n} ${s.x},${s.z}</b></div>`).join('')}</body>`);
  await sheet.screenshot({ path: `${out}-${i / per}.png`, fullPage: true });
}
console.log(errs.length ? [...new Set(errs)].join('\n') : 'clean'); await b.close();
