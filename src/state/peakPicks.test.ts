import { describe, expect, it } from 'vitest';
import { couplingText, pickedCoupling } from '../lib/peaks';
import { deleteSelection, loadDocument, pickPeak, pickedPeakIds, select, useEditor } from './store';
import { emptyDocument, type NmrDocument, type SpectrumMeta } from './types';

/** 400 MHz の 1H に dd (7.00 ppm、J = 8.0・2.0 Hz) の 4 本と、離れた 1 本。ピーク値を 4 本に付ける */
function setup() {
  const doc = emptyDocument() as NmrDocument;
  const meta = { id: 'S', fileName: 'S.jdf', title: 'S', nucleus: '1H', freqMHz: 400, first: 8, last: 6, n: 40001, refOffset: 0, maxAbs: 1 } as SpectrumMeta;
  const centers = [5, 3, -3, -5].map((hz) => 7 + hz / 400);
  const data = new Float32Array(meta.n);
  for (let i = 0; i < meta.n; i++) {
    const ppm = meta.first + ((meta.last - meta.first) * i) / (meta.n - 1);
    for (const c of [...centers, 6.5]) data[i] += Math.exp(-(((ppm - c) / 0.0005) ** 2) / 2);
  }
  doc.spectra.push(meta);
  doc.layers.push({ id: 'L', spectrumId: 'S', visible: true, color: '#000', label: '', scale: 1, lineWidth: 1 });
  doc.layers.push({ id: 'L2', spectrumId: 'S', visible: true, color: '#000', label: '', scale: 1, lineWidth: 1 });
  doc.peakLabels = centers.map((ppm, i) => ({ id: `p${i}`, layerId: 'L', ppm }));
  doc.peakLabels.push({ id: 'other', layerId: 'L2', ppm: 6.5 });
  loadDocument(doc, { S: data }, null, null);
}

const picked = () => pickedPeakIds(useEditor.getState());

describe('選んだピークの結合定数', () => {
  it('Shift で足して 4 本選ぶと dd, J = 8.0, 2.0 Hz', () => {
    setup();
    pickPeak('p2', false);
    for (const id of ['p0', 'p3', 'p1']) pickPeak(id, true);
    expect(picked().sort()).toEqual(['p0', 'p1', 'p2', 'p3']);
    const s = useEditor.getState();
    const c = pickedCoupling(s.doc, s.data, picked())!;
    expect(c.mult).toBe('dd');
    expect(couplingText(c, s.doc.si)).toBe('7.00 (dd, J = 8.0, 2.0 Hz)');
  });

  it('Shift でもう一度押すと外れる・Shift なしは選び直し', () => {
    setup();
    pickPeak('p0', false);
    pickPeak('p1', true);
    pickPeak('p1', true);
    expect(picked()).toEqual(['p0']);
    pickPeak('p1', true);
    pickPeak('p3', false);
    expect(picked()).toEqual(['p3']);
  });

  it('ほかのスペクトルのピークを足すと選び直す', () => {
    setup();
    pickPeak('p0', false);
    pickPeak('p1', true);
    pickPeak('other', true);
    expect(picked()).toEqual(['other']);
  });

  it('ほかのものを選ぶと外れ、消すと選んだものをまとめて消す', () => {
    setup();
    pickPeak('p0', false);
    pickPeak('p1', true);
    select(null);
    expect(picked()).toEqual([]);
    pickPeak('p0', false);
    pickPeak('p1', true);
    deleteSelection();
    expect(useEditor.getState().doc.peakLabels.map((p) => p.id)).toEqual(['p2', 'p3', 'other']);
  });
});
