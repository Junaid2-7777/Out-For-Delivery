import * as THREE from 'three';
import type { GameCtx, ZoneId } from '../types';

/** Multiplies the shadow ink, so every quarter prints a little differently. All sit within a fifth of the plain ink's strength. */
const TINT: Record<ZoneId, THREE.Color> = {
  main: new THREE.Color(1, 1, 1), street: new THREE.Color(1, 1, 1), hub: new THREE.Color(1.12, 0.9, 1.02),
  market: new THREE.Color(1.24, 0.86, 0.94), colony: new THREE.Color(0.78, 1.2, 0.92), beach: new THREE.Color(0.6, 1.3, 1.02),
  maidan: new THREE.Color(1.26, 1.0, 0.76), underpass: new THREE.Color(0.8, 0.8, 0.88),
  harbour: new THREE.Color(0.68, 1.22, 1.06), oldtown: new THREE.Color(0.86, 0.96, 1.2), techpark: new THREE.Color(0.8, 1.16, 1.06), fair: new THREE.Color(1.26, 0.94, 0.82),
};
const NAME: Partial<Record<ZoneId, string>> = { market: 'The Market', colony: 'The Colony', underpass: 'The Underpass', maidan: 'The Maidan', beach: 'The Beach', main: 'The Avenue', hub: 'Sijjy Depot', harbour: 'Jhinga Bandar', oldtown: 'Chandan Pol', techpark: 'Baadal Park', fair: 'Chakkar Maidan' };

/** Knows which part of the city the rider is in: eases the shadow tint, and says so when he crosses over. */
export class District {
  readonly tint = new THREE.Color(1, 1, 1);
  private want = TINT.main; private tick = 0; private now = ''; private maybe = ''; private held = 0; private seen = new Set<string>();

  reset(): void { this.now = this.maybe = ''; this.held = this.tick = 0; this.seen.clear(); }

  update(ctx: GameCtx, x: number, z: number, dt: number): void {
    const k = Math.min(1, dt * 2.4); this.tint.lerp(this.want, k);
    if ((this.tick -= dt) > 0) return; this.tick = 0.25;
    const zone = ctx.map.zone(x, z), names = ctx.map as unknown as { districtName?: (x: number, z: number) => string | null };
    this.want = TINT[zone] ?? TINT.main;
    const name = names.districtName ? names.districtName(x, z) : NAME[zone];
    if (!name || ctx.run.phase !== 'playing') return;
    // A place counts once he has been in it for a moment, so riding a boundary does not flicker.
    if (name !== this.maybe) { this.maybe = name; this.held = 0; return; }
    if ((this.held += 0.25) < 0.5 || name === this.now) return;
    this.now = name; const first = !this.seen.has(name); this.seen.add(name);
    ctx.bus.emit('district', { name, zone, first });
  }
}
