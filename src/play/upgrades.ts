import type { GameCtx, System, UpgradeId } from '../types';
import { CFG } from '../game/config';
import { addHeat } from '../game/heat';
import { Rng } from '../game/rng';

const U = CFG.upgrades;

export const UPGRADE_INFO: Record<UpgradeId, { name: string; type: 'active' | 'passive'; line: string }> = {
  nitro: { name: 'Nitro', type: 'active', line: 'Press E for a burst. Near misses refill it.' },
  biscuits: { name: 'Biscuit packet', type: 'active', line: 'Press E to scatter. Dogs stop to eat.' },
  oil: { name: 'Leaky oil bottle', type: 'passive', line: 'Drifting leaves a slick that spins chasers out.' },
  airhorn: { name: 'Air horn', type: 'passive', line: 'Your horn stuns dogs and parts traffic.' },
  decoy: { name: 'Decoy bag', type: 'active', line: 'Press E to drop a fake order. Everyone falls for it.' },
  handbrake: { name: 'Handbrake turn', type: 'passive', line: 'Tap brake while drifting for an instant 180.' },
  longarm: { name: 'Long arm', type: 'passive', line: 'Deliver from twice as far away.' },
  thermal: { name: 'Thermal bag', type: 'passive', line: 'Your multiplier never decays. Hits still hurt.' },
  bone: { name: 'Big bone', type: 'active', line: 'Press E to throw. The pack chases whoever it hits.' },
  helmet: { name: 'Better helmet', type: 'passive', line: 'One more heavy hit, and whoever rams you gets wrecked too.' },
  tatkal: { name: 'Tatkal pass', type: 'passive', line: 'Red lights raise your multiplier, not your heat.' },
};

/** Owned upgrades and the one held active. */
export class Upgrades implements System {
  private cooldown = 0; private hornCd = 0; private useHeld = false; private hornHeld = false; private oilT = 0; private spinT = 0; private nextId = 1;

  constructor(ctx: GameCtx) {
    ctx.bus.on('nearMiss', () => { const a = ctx.run.active; if (a?.id === 'nitro') a.charge = Math.min(1, a.charge + U.nitroPerNearMiss); });
  }

  offer(ctx: GameCtx): UpgradeId[] {
    const have = new Set(ctx.run.upgrades); if (ctx.run.active) have.add(ctx.run.active.id);
    // Drawn from the seed and the drop number alone, so the daily deals everyone the same cards.
    const rng = new Rng(ctx.run.seed ^ Math.imul(ctx.run.results.length + 1, 0x85ebca6b));
    // The first pick always shows the three clearest verbs.
    if (ctx.run.deliveries <= 1 && have.size === 0) return rng.shuffle(['nitro', 'biscuits', 'oil'] as UpgradeId[]);
    return rng.shuffle(Object.keys(UPGRADE_INFO) as UpgradeId[]).filter((u) => !have.has(u)).slice(0, 3);
  }

  take(ctx: GameCtx, id: UpgradeId): void {
    if (UPGRADE_INFO[id].type === 'active') ctx.run.active = { id, charge: 1, uses: 0 };
    else {
      ctx.run.upgrades.push(id);
      if (id === 'helmet') { ctx.run.maxHp++; ctx.run.scooterHp++; }
    }
    ctx.bus.emit('upgradePicked', { id });
  }

  reset(ctx: GameCtx): void { this.cooldown = this.hornCd = this.oilT = this.spinT = 0; ctx.items.length = 0; }

  drop(ctx: GameCtx, kind: 'biscuits' | 'oil' | 'decoy' | 'bone', x: number, z: number, r: number, ttl: number, y = 0): void {
    ctx.items.push({ id: this.nextId++, kind, x, z, r, ttl, y });
    if (ctx.items.length > 60) ctx.items.shift();
  }

  control(ctx: GameCtx, use: boolean, horn: boolean, brake: boolean, dt: number): void {
    const { run, player: p } = ctx;
    this.hornCd -= dt; this.cooldown -= dt; this.spinT -= dt;
    for (let i = ctx.items.length - 1; i >= 0; i--) {
      const it = ctx.items[i]; it.ttl -= dt; it.y = Math.max(0, it.y - dt * 6);
      if (it.ttl <= 0) ctx.items.splice(i, 1);
    }
    if (!p.alive) return;
    if (horn && !this.hornHeld && this.hornCd <= 0) {
      this.hornCd = U.hornCooldown;
      const radius = U.hornRadius * (run.upgrades.includes('airhorn') ? 1.6 : 1);
      ctx.bus.emit('horn', { x: p.x, z: p.z, radius });
      const o = run.order;
      if (o?.phase === 'toDrop' && Math.hypot(o.drop.x - p.x, o.drop.z - p.z) < 40) o.honkedAtDrop = true;
      addHeat(run, CFG.heat.horn);
    }
    this.hornHeld = horn;

    if (run.upgrades.includes('oil') && p.driftTime > 0.15) {
      this.oilT -= dt;
      if (this.oilT <= 0) { this.oilT = 0.16; this.drop(ctx, 'oil', p.x - Math.sin(p.h) * 1.2, p.z - Math.cos(p.h) * 1.2, 1.5, 9); }
    }
    if (run.upgrades.includes('handbrake') && p.drifting && brake && p.speed > 8 && this.spinT <= 0) {
      this.spinT = 1.5; p.h += Math.PI; p.vx *= -0.75; p.vz *= -0.75;
      ctx.bus.emit('upgradeUsed', { id: 'handbrake', x: p.x, z: p.z });
    }

    const a = run.active;
    if (a) {
      a.charge = Math.min(1, a.charge + dt / (a.id === 'nitro' ? U.nitroRecharge : U.itemRecharge));
      if (use && !this.useHeld && a.charge >= 1 && this.cooldown <= 0) {
        a.charge = 0; a.uses++; this.cooldown = 0.3;
        const bx = p.x - Math.sin(p.h) * 2, bz = p.z - Math.cos(p.h) * 2;
        if (a.id === 'nitro') p.nitro = U.nitroTime;
        else if (a.id === 'biscuits') for (let i = 0; i < 5; i++) this.drop(ctx, 'biscuits', bx + ctx.rng.range(-2, 2), bz + ctx.rng.range(-2, 2), 1.4, 8, 1.2);
        else if (a.id === 'decoy') this.drop(ctx, 'decoy', bx, bz, 2, 9, 1);
        else if (a.id === 'bone') {
          // Thrown at the nearest non-dog chaser, or ahead when there is none.
          let tx = p.x + Math.sin(p.h) * 14, tz = p.z + Math.cos(p.h) * 14, best = 30;
          for (const c of ctx.chasers) if (c.kind !== 'dogs' && !c.dead) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < best) { best = d; tx = c.x; tz = c.z; } }
          this.drop(ctx, 'bone', tx, tz, 2, 8, 2.5);
        }
        ctx.bus.emit('upgradeUsed', { id: a.id, x: p.x, z: p.z });
      }
    }
    this.useHeld = use;
  }

  step(): void {}
}
