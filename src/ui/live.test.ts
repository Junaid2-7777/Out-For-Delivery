import { describe, expect, it } from 'vitest';
import { Berth, sameShape } from './live';

describe('a tab on the edge', () => {
  it('stays where it wants to be when that is free', () => { const b = new Berth(); b.block(0, 50); expect(b.find(80, 0, 200, NaN, 0)).toBe(80); });
  it('stands still against a box while its target moves behind it', () => {
    const b = new Berth(); b.block(100, 200);
    for (let at = 101; at < 145; at++) expect(b.find(at, 0, 400, 100, 20)).toBe(100);
  });
  it('keeps its side of a box until the other is clearly nearer', () => {
    const b = new Berth(); b.block(100, 200);
    expect(b.find(155, 0, 400, 100, 20)).toBe(100); expect(b.find(165, 0, 400, 100, 20)).toBe(200); expect(b.find(145, 0, 400, 200, 20)).toBe(200);
  });
  it('steps past two boxes that touch, and says when the edge is full', () => {
    const b = new Berth(); b.block(100, 200); b.block(180, 260);
    expect(b.find(190, 0, 400, NaN, 0)).toBe(260); expect(b.find(190, 120, 240, NaN, 0)).toBe(-1);
  });
});
describe('running figures', () => {
  it('knows when only figures turned', () => { expect(sameShape('1,250', '9,041')).toBe(true); expect(sameShape('990 m', '1000 m')).toBe(false); expect(sameShape('12', '+2')).toBe(false); });
});
