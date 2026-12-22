import type * as THREE from 'three';
import type { Debrief, GameCtx, ModeId, RunSummary, Settings, UpgradeId } from '../types';
import type { Input } from '../game/input';
import type { Store } from '../save/store';
import type { FlowField } from '../world/flow';

export interface UiActions {
  start(mode: ModeId): void;
  restart(): void;
  pick(id: UpgradeId): void;
  pause(on: boolean): void;
  title(): void;
  settings(s: Settings): void;
}

/** Every DOM screen: title, HUD, upgrade picker, pause, summary. Reads ctx, listens to the bus, calls actions. */
export class UI {
  constructor(private root: HTMLElement, _ctx: GameCtx, _input: Input, _store: Store, private actions: UiActions) {}
  loading(_progress: number): void {}
  showTitle(): void { this.root.textContent = 'OUT FOR DELIVERY: press Enter'; }
  showHud(): void { this.root.textContent = ''; }
  showPicker(choices: UpgradeId[]): void { this.actions.pick(choices[0]); }
  showPause(_on: boolean): void {}
  showSummary(s: RunSummary, d: Debrief): void { this.root.textContent = `${s.cause} Rs ${s.earnings} ${d.headline}: press R`; }
  updateDebrief(_d: Debrief): void {}
  /** Once per rendered frame. */
  update(_ctx: GameCtx, _camera: THREE.PerspectiveCamera, _route: FlowField, _dt: number): void {}
}
