/**
 * ピーク値の一覧 (ピークピックアップ)。
 * 図に付けたピーク値ラベルを、ppm と高さの表にして、Excel や文章に持ち出せるようにする。
 */
import { tr } from '../i18n';
import type { NmrDocument, SiOptions } from '../state/types';
import { readPickedLines, type PickedLines } from './multiplet';
import { snapToPeak } from './spectrum';

export interface PeakRow {
  /** ピーク値ラベルの id */
  id: string;
  /** 図に出る ppm (基準合わせ後) */
  ppm: number;
  height: number;
  /** 一番高いピークを 100 とした高さ */
  relative: number;
}

/** 選んでいるスペクトルのピーク値ラベルを、ppm の大きい順に並べる。高さは今のデータから読む */
export function peakRows(doc: NmrDocument, dataMap: Record<string, Float32Array>, layerId: string): PeakRow[] {
  const layer = doc.layers.find((l) => l.id === layerId);
  const meta = layer && doc.spectra.find((s) => s.id === layer.spectrumId);
  const data = meta && dataMap[meta.id];
  if (!meta || !data) return [];
  // 頂点を探す幅はデータ点 2つぶん (ラベルの ppm は頂点に付いている)
  const window = (Math.abs(meta.last - meta.first) / (meta.n - 1)) * 2;
  const rows = doc.peakLabels
    .filter((p) => p.layerId === layerId)
    .map((p) => {
      const ppm = p.ppm + meta.refOffset;
      return { id: p.id, ppm, height: snapToPeak(data, meta, ppm, window)?.height ?? 0 };
    })
    .sort((a, b) => b.ppm - a.ppm);
  const top = Math.max(0, ...rows.map((r) => r.height));
  return rows.map((r) => ({ ...r, relative: top > 0 ? (r.height / top) * 100 : 0 }));
}

/** 表計算に貼れる形 (タブ区切り) */
export function peakTableText(rows: PeakRow[], decimals: number): string {
  const lines = [tr('δ (ppm)	高さ (%)')];
  for (const r of rows) lines.push(`${r.ppm.toFixed(decimals)}\t${r.relative.toFixed(1)}`);
  return lines.join('\n');
}

/** 値だけ並べた形 (7.262, 3.451, 1.253) */
export function peakValuesText(rows: PeakRow[], decimals: number): string {
  return rows.map((r) => r.ppm.toFixed(decimals)).join(', ');
}

export interface PickedCoupling extends PickedLines {
  layerId: string;
  nucleus: string;
  /** 選んだピーク (ppm の大きい順) */
  rows: PeakRow[];
}

/** 選んだピーク値 (2 本以上、同じスペクトル) の間隔と結合定数。最初のピークのスペクトルのものだけ使う */
export function pickedCoupling(doc: NmrDocument, dataMap: Record<string, Float32Array>, ids: string[]): PickedCoupling | null {
  const first = doc.peakLabels.find((p) => ids.includes(p.id));
  if (!first) return null;
  const layer = doc.layers.find((l) => l.id === first.layerId);
  const meta = layer && doc.spectra.find((s) => s.id === layer.spectrumId);
  if (!meta) return null;
  const rows = peakRows(doc, dataMap, first.layerId).filter((r) => ids.includes(r.id));
  const r = readPickedLines(rows, meta.freqMHz);
  return r && { ...r, layerId: first.layerId, nucleus: meta.nucleus, rows };
}

/** SI の書き方 (7.262 (dd, J = 8.0, 2.0 Hz))。一次で読めなければ間隔だけ */
export function couplingText(c: PickedCoupling, si: Pick<SiOptions, 'hDecimals' | 'xDecimals' | 'jDecimals'>): string {
  const hz = (v: number) => v.toFixed(si.jDecimals);
  if (!c.mult) return `Δ = ${c.gaps.map(hz).join(', ')} Hz`;
  return `${c.center.toFixed(ppmDecimals(c.nucleus, si))} (${c.mult}, J = ${c.J.map(hz).join(', ')} Hz)`;
}

/** SI の δ の小数桁 (¹H とそれ以外で別) */
export const ppmDecimals = (nucleus: string, si: Pick<SiOptions, 'hDecimals' | 'xDecimals'>) => (nucleus === '1H' ? si.hDecimals : si.xDecimals);
