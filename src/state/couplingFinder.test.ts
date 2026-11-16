import { describe, expect, it } from 'vitest';
import { layerCouplings } from '../lib/couplings';
import { pickedCoupling } from '../lib/peaks';
import { loadDocument, pickLines, pickedPeakIds, useEditor } from './store';
import { emptyDocument, type NmrDocument, type SpectrumMeta } from './types';

const FREQ = 100;

/** 二項の比の線 (Hz のずれと高さ) */
function pattern(center: number, J: number, n: number, h: number) {
  const c = [1, 1, 2, 6][n];
  return Array.from({ length: n + 1 }, (_, k) => ({ ppm: center + ((n / 2 - k) * J) / FREQ, h: (h * c) / (fact(k) * fact(n - k)) }));
}
const fact = (k: number): number => (k <= 1 ? 1 : k * fact(k - 1));

/** CDCl₃ で測った、フッ素の入った化合物の ¹³C{¹H} (100 MHz) */
function setup() {
  const doc = emptyDocument() as NmrDocument;
  const meta = { id: 'S', fileName: 'S.jdf', title: 'S', nucleus: '13C', freqMHz: FREQ, first: 200, last: 0, n: 65537, refOffset: 0, maxAbs: 1, solvent: 'CDCl3' } as SpectrumMeta;
  const lines = [
    ...pattern(124.2, 272, 3, 0.3), // CF₃
    ...pattern(130.5, 32.5, 3, 0.5), // CF₃ の付いた芳香環の炭素
    ...pattern(162.0, 245, 1, 1.0), // C–F
    ...pattern(115.5, 21.5, 1, 1.8), // C–F のオルト
    { ppm: 140.0, h: 1.0 },
    { ppm: 128.7, h: 2.6 },
    { ppm: 126.1, h: 0.7 },
    ...pattern(77.16, 32, 2, 3).map((l, i) => ({ ...l, h: [3, 3, 3][i] })), // CDCl₃ (1:1:1)
  ];
  const data = new Float32Array(meta.n);
  const step = (meta.first - meta.last) / (meta.n - 1);
  const g = 0.5 / FREQ; // 半値半幅 0.5 Hz
  for (const l of lines) {
    const c = Math.round((meta.first - l.ppm) / step);
    for (let i = Math.max(0, c - 300); i <= Math.min(meta.n - 1, c + 300); i++) {
      const ppm = meta.first - i * step;
      data[i] += (l.h * g * g) / ((ppm - l.ppm) ** 2 + g * g);
    }
  }
  for (let i = 0; i < meta.n; i++) data[i] += (((i * 7919) % 101) / 101 - 0.5) * 2e-3;
  doc.spectra.push(meta);
  doc.layers.push({ id: 'L', spectrumId: 'S', visible: true, color: '#000', label: '', scale: 1, lineWidth: 1 });
  loadDocument(doc, { S: data }, null, null);
}

describe('結合を探す (スペクトルから)', () => {
  it('C–F の d・CF₃ の q を、あいだの信号や溶媒に惑わされずに見つける', () => {
    setup();
    const s = useEditor.getState();
    const r = layerCouplings(s.doc, s.data, 'L', s.settings, null)!;
    const got = r.found.map((f) => `${f.mult} ${f.J.map((j) => j.toFixed(1)).join(',')} @${f.center.toFixed(1)}`).sort();
    expect(got.join(" | ")).toEqual(['d 21.5 @115.5', 'd 245.0 @162.0', 'q 272.0 @124.2', 'q 32.5 @130.5'].join(" | "));
  });

  it('候補をクリックすると線にピーク値が付いて選ばれ、選んだピークの J としても読める', () => {
    setup();
    const s = useEditor.getState();
    const q = layerCouplings(s.doc, s.data, 'L', s.settings, null)!.found.find((f) => f.J[0] > 200 && f.mult === 'q')!;
    pickLines('L', q.lines.map((l) => l.ppm));
    const ids = pickedPeakIds(useEditor.getState());
    expect(ids).toHaveLength(4);
    expect(useEditor.getState().doc.peakLabels).toHaveLength(4);
    const c = pickedCoupling(useEditor.getState().doc, useEditor.getState().data, ids)!;
    expect(c.mult).toBe('q');
    expect(c.J[0]).toBeCloseTo(272, 0);
    // 2 回目は付け足さない
    pickLines('L', q.lines.map((l) => l.ppm));
    expect(useEditor.getState().doc.peakLabels).toHaveLength(4);
  });
});
