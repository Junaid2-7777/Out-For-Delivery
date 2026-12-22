import type { GameCtx, System } from '../types';
import { CFG } from '../game/config';
import { addHeat } from '../game/heat';

const S = CFG.score;

/** The multiplier: near misses, drifts and wrecks feed it, hits halve it, a delivery banks it. */
export class Scoring implements System {
  private lastZone = ''; private pairAt = -9;
  constructor(ctx: GameCtx) {
    const { bus } = ctx;
    bus.on('nearMiss', (e) => {
      ctx.run.stats.nearMisses++; if (ctx.run.order) ctx.run.order.nearMisses++;
      this.add(ctx, S.nearMiss * Math.min(3, e.count), e.count > 1 ? `Close call x${e.count}` : 'Close call');
    });
    bus.on('drift', (e) => { ctx.run.stats.bestDrift = Math.max(ctx.run.stats.bestDrift, e.seconds); this.add(ctx, e.seconds * S.driftPerSecond, `Drift ${e.seconds.toFixed(1)}s`); });
    bus.on('chaserWreck', (e) => {
      if (ctx.run.phase !== 'playing') return;
      ctx.run.stats.wrecks++; if (e.by === 'chaser') ctx.run.stats.chaserOnChaser++;
      ctx.run.earnings += S.wreckPay;
      addHeat(ctx.run, CFG.heat.wreck);
      // Two riders meeting head on is one joke: both pay cash, the multiplier rises once.
      if (e.by === 'chaser') { if (ctx.time - this.pairAt < 0.1) return; this.pairAt = ctx.time; }
      this.add(ctx, e.by === 'chaser' ? S.wreckByChaser : S.wreck, e.by === 'chaser' ? 'They hit each other' : e.by === 'traffic' ? 'Traffic got them' : 'Wrecked');
    });
    bus.on('chaserLost', (e) => { const l = ctx.run.style.lostChasersAt; l[e.zone] = (l[e.zone] ?? 0) + 1; });
    bus.on('propBreak', () => { ctx.run.stats.propsBroken++; });
    bus.on('bigAir', (e) => this.add(ctx, S.airPerSecond * e.seconds, `Big air ${e.seconds.toFixed(1)}s`));
    bus.on('redLight', () => { ctx.run.stats.redLights++; if (ctx.run.upgrades.includes('tatkal')) this.add(ctx, S.tatkal, 'Tatkal'); });
    bus.on('orderRecovered', () => this.add(ctx, S.recover, 'Got it back'));
  }

  add(ctx: GameCtx, delta: number, reason: string): void {
    const r = ctx.run;
    if (r.phase !== 'playing') return;
    r.multiplier = Math.min(S.max, r.multiplier + delta); r.multiplierHold = 1;
    r.stats.bestMultiplier = Math.max(r.stats.bestMultiplier, r.multiplier);
    ctx.bus.emit('multiplier', { value: r.multiplier, delta, reason });
  }

  halve(ctx: GameCtx, reason: string): void {
    const r = ctx.run, before = r.multiplier;
    r.multiplier = Math.max(1, 1 + (r.multiplier - 1) / 2);
    if (before - r.multiplier > 0.04) ctx.bus.emit('multiplier', { value: r.multiplier, delta: r.multiplier - before, reason });
  }

  bank(ctx: GameCtx): void { ctx.run.multiplier = 1; ctx.run.multiplierHold = 0; }

  reset(): void { this.lastZone = ''; this.pairAt = -9; }

  step(ctx: GameCtx, dt: number): void {
    const r = ctx.run, p = ctx.player, st = r.style;
    if (p.skidding && p.drifting && p.speed > 7) p.driftTime += dt;
    else {
      if (p.driftTime > S.driftMin && p.alive) ctx.bus.emit('drift', { seconds: p.driftTime });
      p.driftTime = 0;
    }
    if (r.multiplier > 1) {
      if (p.driftTime > 0) r.multiplierHold = 1;
      r.multiplierHold = Math.max(0, r.multiplierHold - dt / S.holdSeconds);
      if (r.multiplierHold <= 0 && !r.upgrades.includes('thermal')) r.multiplier = Math.max(1, r.multiplier - S.decayPerSecond * dt);
    }
    r.stats.topSpeed = Math.max(r.stats.topSpeed, p.speed); r.stats.distance += p.speed * dt;
    if (p.steer < -0.4) st.leftTurns += dt; else if (p.steer > 0.4) st.rightTurns += dt;
    if (p.drifting) st.driftTime += dt;
    const zone = ctx.map.zone(p.x, p.z);
    st.zoneTime[zone] = (st.zoneTime[zone] ?? 0) + dt;
    this.lastZone = zone;
  }
}
