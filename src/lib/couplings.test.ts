import { describe, expect, it } from 'vitest';
import { defaultCouplingOptions, findCouplings } from './couplings';
import type { Line } from './multiplet';

const FREQ = 100; // ¹³C (400 MHz の装置)
const opts = defaultCouplingOptions('13C', FREQ, 0.4);

/** 一次の多重線の線 (center は ppm、J は Hz)。高さは二項の比 × h */
function lines(center: number, cs: { J: number; n: number }[], h = 1): Line[] {
  let ls = [{ hz: 0, a: h }];
  for (const { J, n } of cs) {
    const next: { hz: number; a: number }[] = [];
    for (const l of ls) for (let k = 0; k <= n; k++) next.push({ hz: l.hz + (k - n / 2) * J, a: (l.a * binom(n, k)) / 2 ** n });
    ls = next;
  }
  return ls.map((l) => ({ ppm: center - l.hz / FREQ, height: l.a }));
}
const binom = (n: number, k: number): number => (k === 0 || k === n ? 1 : binom(n - 1, k - 1) + binom(n - 1, k));
const s = (ppm: number, height: number): Line => ({ ppm, height });

describe('離れた結合を探す', () => {
  it('C–F の ¹J (245 Hz) の d を、あいだに別の信号が挟まっていても見つける', () => {
    const input = [...lines(162.0, [{ J: 245, n: 1 }], 1), s(161.4, 2.3), s(160.9, 0.37), s(162.6, 1.7)];
    const r = findCouplings(input, FREQ, opts);
    const d = r.find((x) => x.mult === 'd');
    expect(d).toBeDefined();
    expect(d!.J[0]).toBeCloseTo(245, 1);
    expect(d!.center).toBeCloseTo(162.0, 3);
    expect(r).toHaveLength(1);
  });

  it('CF₃ の q (272 Hz、1:3:3:1) と、ipso の q (32 Hz)', () => {
    const input = [...lines(124.2, [{ J: 272, n: 3 }], 1), ...lines(130.5, [{ J: 32.5, n: 3 }], 0.8), s(129.0, 1.9), s(125.8, 2.6), s(122.5, 1.2)];
    const r = findCouplings(input, FREQ, opts);
    const qs = r.filter((x) => x.mult === 'q').sort((a, b) => b.J[0] - a.J[0]);
    expect(qs).toHaveLength(2);
    expect(qs[0].J[0]).toBeCloseTo(272, 1);
    expect(qs[0].center).toBeCloseTo(124.2, 3);
    expect(qs[1].J[0]).toBeCloseTo(32.5, 1);
    // 内側の 2 本を d と読まない
    expect(r.some((x) => x.mult === 'd')).toBe(false);
  });

  it('F 2 つと結合した炭素の dd (250, 12 Hz) と、CF₂ の t', () => {
    const input = [...lines(150.3, [{ J: 250, n: 1 }, { J: 12, n: 1 }], 1), ...lines(116.0, [{ J: 240, n: 2 }], 1.2), s(149.0, 3.1), s(117.5, 2.2)];
    const r = findCouplings(input, FREQ, opts);
    const dd = r.find((x) => x.mult === 'dd');
    expect(dd?.J[0]).toBeCloseTo(250, 1);
    expect(dd?.J[1]).toBeCloseTo(12, 1);
    const t = r.find((x) => x.mult === 't');
    expect(t?.J[0]).toBeCloseTo(240, 1);
    expect(t?.center).toBeCloseTo(116.0, 3);
  });

  it('高さのそろわない一重線だけなら何も出さない', () => {
    const input = [s(140.1, 1), s(138.2, 2.2), s(135.7, 0.45), s(131.0, 3.4), s(128.4, 1.6)];
    expect(findCouplings(input, FREQ, opts)).toEqual([]);
  });

  it('位置が少しずれていても J は最小二乗で求め直す', () => {
    const input = lines(124.2, [{ J: 272, n: 3 }], 1).map((l, i) => ({ ...l, ppm: l.ppm + [0.002, -0.003, 0.003, -0.002][i] }));
    const r = findCouplings(input, FREQ, opts);
    expect(r[0].mult).toBe('q');
    expect(r[0].J[0]).toBeCloseTo(272, 0);
  });
  it('ほかの線とも d になりうるときは、その数を出して後ろに並べる', () => {
    const input = [...lines(162.0, [{ J: 245, n: 1 }], 1), ...lines(118.0, [{ J: 21, n: 1 }], 1.4), s(119.3, 0.7)];
    const r = findCouplings(input, FREQ, opts);
    expect(r.map((x) => x.alternatives)).toEqual([0, 2]);
    expect(r[0].J[0]).toBeCloseTo(245, 1);
    expect(r[1].J[0]).toBeCloseTo(21, 1);
  });
});
