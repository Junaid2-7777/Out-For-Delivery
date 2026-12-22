import type { ModeId } from '../types';
import { el, refs } from './dom';
import './tailgate.css';

export type Signal = 'red' | 'amber' | 'green';

/** The back of the truck: loading screen, menu and curtain in one. Slots are filled by the menu. */
export class Tailgate {
  readonly root: HTMLElement;
  readonly slots: { title: HTMLElement; modes: HTMLElement; tabs: HTMLElement; plate: HTMLElement; slogan: HTMLElement };
  constructor() {
    this.root = el(`<section class="tg"><div class="tg-truck"><div data-k="title"></div><div data-k="modes"></div><div data-k="slogan"></div><div data-k="tabs"></div><div data-k="plate"></div></div></section>`);
    const k = refs(this.root);
    this.slots = { title: k.title, modes: k.modes, tabs: k.tabs, plate: k.plate, slogan: k.slogan };
  }
  progress(_n: number): void {}
  signal(_s: Signal, _count?: number): void {}
  async ready(): Promise<void> {}
  paint(_mode: ModeId): void {}
  honk(): void {}
  async leave(_quick: boolean): Promise<void> { this.root.hidden = true; }
  show(): void { this.root.hidden = false; }
}
