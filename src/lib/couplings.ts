/**
 * 離れた結合を探す (本人の希望 2026-11-16「フッ素の入った化合物のカーボンのような場合など、
 * 離れたカップリングを確認できるように。自動で見つけてほしい」)。
 *
 * 線の並びから、一次の多重線 (d・t・q とその組み合わせ) になっている組を探す。
 * 線と線のあいだにほかの信号が挟まっていてもよい (¹³C の C–F の ¹J ≈ 250 Hz など)。
 * 二項の強度比 (1:1, 1:2:1, 1:3:3:1 …) が合うものだけを残す。
 */
import type { Settings } from './settings';
import type { NmrDocument } from '../state/types';
import type { Line } from './multiplet';
import { exclusions } from './siText';
import { findPeaks, noiseLevel } from './spectrum';

const NAMES = ['', 'd', 't', 'q', 'quint', 'sext', 'sept'];

export interface CouplingOptions {
  /** 探す J の範囲 (Hz) */
  jMin: number;
  jMax: number;
  /** 線の位置の許し (Hz) */
  tolHz: number;
  /** 強度比のずれの許し (各線の相対誤差) */
  intensityTol: number;
  /** いくつの結合まで組み合わせるか */
  maxCouplings?: number;
  /** 1 つの結合で等価な核をいくつまで (3 で q、CF₃) */
  maxN?: number;
}

export interface FoundCoupling {
  /** 使った線 (高 ppm → 低 ppm) */
  lines: Line[];
  /** 大きい J から。n は等価な核の数 (1 で d、3 で q) */
  couplings: { J: number; n: number }[];
  /** dd・q・dq … (大きい J の順) */
  mult: string;
  J: number[];
  /** 多重線の中心 (表示 ppm) */
  center: number;
  /** 強度比のずれ (一番ずれた線の相対誤差) */
  fit: number;
  score: number;
  /**
   * 2 本の d で、どちらかの線がほかの線とも d になりうる数 (0 なら相手は一通り)。
   * 高さのそろった別々の信号 2 本も d に見えるので、多いほど疑わしい
   */
  alternatives: number;
}

/** 核ごとの既定 (¹³C は C–F の ¹J まで、¹H は H–F の ²J まで、³¹P は P–H の ¹J まで) */
export function defaultCouplingOptions(nucleus: string, freqMHz: number, pointHz: number): CouplingOptions {
  const tolHz = Math.max(0.3, pointHz * 1.5);
  const j = nucleus === '13C' ? [1.5, 350] : nucleus === '1H' ? [1, 60] : nucleus === '31P' ? [1, 1000] : nucleus === '19F' ? [1, 400] : [1, 350];
  void freqMHz;
  return { jMin: Math.max(j[0], tolHz * 2), jMax: j[1], tolHz, intensityTol: nucleus === '1H' ? 0.3 : 0.22, maxCouplings: 3, maxN: 3 };
}

const binom = (n: number, k: number) => {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - i + 1)) / i;
  return r;
};

interface Combo {
  /** 結合ごとに、上がった数 */
  m: number[];
  w: number;
  offset: number;
}

/**
 * 線の並びから多重線の組を探す。返すのは重ならない組 (1 本の線は 1 つの組にだけ)、よさの順。
 * 強い線の d が、たまたま同じ高さの別の信号 2 本ということもある (図で確かめてもらう)
 */
export function findCouplings(input: Line[], freqMHz: number, o: CouplingOptions): FoundCoupling[] {
  const ls = [...input].filter((l) => l.height > 0).sort((a, b) => b.ppm - a.ppm);
  if (ls.length < 2 || !(freqMHz > 0)) return [];
  const x = ls.map((l) => (ls[0].ppm - l.ppm) * freqMHz);
  const maxK = o.maxCouplings ?? 3;
  const maxN = o.maxN ?? 3;
  const tol = o.tolHz;

  /** 位置 t (Hz) に一番近い線 (tol 以内)。なければ -1 */
  const near = (t: number, tol: number) => {
    let lo = 0;
    let hi = x.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (x[mid] < t) lo = mid + 1;
      else hi = mid;
    }
    let best = -1;
    for (const i of [lo - 1, lo]) if (i >= 0 && i < x.length && Math.abs(x[i] - t) <= tol && (best < 0 || Math.abs(x[i] - t) < Math.abs(x[best] - t))) best = i;
    return best;
  };

  const found: FoundCoupling[] = [];
  const seen = new Set<string>();

  for (let a = 0; a < x.length; a++) {
    const partners: number[] = [];
    for (let b = a + 1; b < x.length && x[b] - x[a] <= o.jMax + tol; b++) if (x[b] - x[a] >= o.jMin - tol) partners.push(b);

    const dfs = (combos: Combo[], cs: { J: number; n: number }[]) => {
      if (cs.length >= maxK) return;
      const lastJ = cs.length ? cs[cs.length - 1].J : Infinity;
      for (const b of partners) {
        const J = x[b] - x[a];
        // 大きい J から順に足す (同じ J なら n を増やす方で数える)
        if (J > lastJ - 2 * tol) continue;
        for (let n = 1; n <= maxN; n++) {
          const next: Combo[] = [];
          for (const c of combos) for (let k = 0; k <= n; k++) next.push({ m: [...c.m, k], w: c.w * binom(n, k), offset: c.offset + k * J });
          if (next.length > 32) break;
          // J は始まりの線からの距離で仮に置くので、遠い線ほどずれを広く許す (あとで最小二乗で合わせ直す)
          const idx = next.map((c) => near(x[a] + c.offset, tol * Math.max(1, c.m.reduce((p, q) => p + q, 0))));
          // n で足りない線があれば n+1 でも足りない
          if (idx.some((i) => i < 0)) break;
          const cs2 = [...cs, { J, n }];
          const r = evaluate(ls, x, a, next, idx, cs2, freqMHz, o);
          if (r) {
            const key = r.lines.map((l) => l.ppm.toFixed(5)).join(',') + '|' + r.mult;
            if (!seen.has(key)) {
              seen.add(key);
              found.push(r);
            }
          }
          dfs(next, cs2);
        }
      }
    };
    dfs([{ m: [], w: 1, offset: 0 }], []);
  }

  // よいものから、線を重ねずに選ぶ
  found.sort((p, q) => q.score - p.score);
  const used = new Set<Line>();
  const out: FoundCoupling[] = [];
  for (const f of found) {
    if (f.lines.some((l) => used.has(l))) continue;
    for (const l of f.lines) used.add(l);
    out.push(f);
  }
  const pairs = found.filter((f) => f.lines.length === 2);
  for (const f of out) {
    if (f.lines.length !== 2) continue;
    f.alternatives = pairs.filter((g) => g !== f && (g.lines.includes(f.lines[0]) || g.lines.includes(f.lines[1]))).length;
  }
  // 線の多い (偶然では合いにくい) ものから。d は相手が一通りのものを先に
  return out.sort((p, q) => q.lines.length - p.lines.length || p.alternatives - q.alternatives || q.score - p.score);
}

function evaluate(ls: Line[], x: number[], a: number, combos: Combo[], idx: number[], cs: { J: number; n: number }[], freqMHz: number, o: CouplingOptions): FoundCoupling | null {
  // 同じ線に当たる予想はまとめる (J₁ = 2J₂ の dd など)
  const weight = new Map<number, number>();
  combos.forEach((c, i) => weight.set(idx[i], (weight.get(idx[i]) ?? 0) + c.w));
  if (weight.size < 2) return null;
  const ids = [...weight.keys()];
  const sumH = ids.reduce((s, i) => s + ls[i].height, 0);
  const sumW = ids.reduce((s, i) => s + weight.get(i)!, 0);
  const scale = sumH / sumW;
  let fit = 0;
  for (const i of ids) fit = Math.max(fit, Math.abs(ls[i].height - scale * weight.get(i)!) / (scale * weight.get(i)!));
  // 2 本だけの d は偶然でもそろいやすいので、高さの一致を厳しく見る (¹³C–¹⁹F の d は 2 本がほぼ同じ高さ)
  const limit = o.intensityTol * (ids.length === 2 ? 0.5 : 1);
  if (fit > limit) return null;

  // 位置から J を最小二乗で求め直す (未知数は始まりの位置と各 J)
  const k = cs.length;
  const A: number[][] = Array.from({ length: k + 1 }, () => new Array(k + 2).fill(0));
  combos.forEach((c, i) => {
    const row = [1, ...c.m];
    const y = x[idx[i]] - x[a];
    for (let p = 0; p <= k; p++) {
      for (let q = 0; q <= k; q++) A[p][q] += c.w * row[p] * row[q];
      A[p][k + 1] += c.w * row[p] * y;
    }
  });
  const sol = solve(A);
  const J = sol ? sol.slice(1) : cs.map((c) => c.J);
  if (J.some((j, i) => !(j > 0) || Math.abs(j - cs[i].J) > o.tolHz * 2)) return null;
  const x0 = sol ? sol[0] : 0;
  for (let i = 0; i < combos.length; i++) {
    const pred = x0 + combos[i].m.reduce((s, m, q) => s + m * J[q], 0);
    if (Math.abs(x[idx[i]] - x[a] - pred) > o.tolHz) return null;
  }
  // 等しい J が 2 つ並んだら (d が 2 つ = t のはず) 数えない
  for (let i = 1; i < k; i++) if (J[i - 1] - J[i] < o.tolHz) return null;

  const mid = x[a] + x0 + cs.reduce((s, c, i) => s + (c.n * J[i]) / 2, 0);
  const lines = ids.sort((p, q) => p - q).map((i) => ls[i]);
  const mult = cs.map((c) => NAMES[c.n] ?? `${c.n + 1}`).join('');
  // 線が多いほど偶然では合わない。結合が多いほど少し引く
  // 同じよさなら、近い線どうしの組を先に (隣り合う線の方が組になりやすい)
  const score = ids.length * (1 - (0.5 * fit) / limit) - 0.4 * (k - 1) - 1e-5 * (x[ids[ids.length - 1]] - x[ids[0]]);
  return { lines, couplings: cs.map((c, i) => ({ J: J[i], n: c.n })), mult, J, center: ls[0].ppm - mid / freqMHz, fit, score, alternatives: 0 };
}

/** 小さな連立一次方程式 (拡大係数行列)。解けなければ null */
function solve(m: number[][]): number[] | null {
  const n = m.length;
  const a = m.map((r) => [...r]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    if (Math.abs(a[p][c]) < 1e-9) return null;
    [a[c], a[p]] = [a[p], a[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = a[r][c] / a[c][c];
      for (let q = c; q <= n; q++) a[r][q] -= f * a[c][q];
    }
  }
  return a.map((r, i) => r[n] / r[i]);
}

export interface LayerCouplings {
  found: FoundCoupling[];
  options: CouplingOptions;
  /** 探した線の数 */
  lineCount: number;
}

/**
 * スペクトル (レイヤー) の範囲 [lo, hi] (表示 ppm) で結合を探す。溶媒の残存ピークと不純物マーカーの所は除く
 * (CDCl₃ の 1:1:1 の三重線を d と読まないため)
 */
export function layerCouplings(
  doc: NmrDocument,
  dataMap: Record<string, Float32Array>,
  layerId: string,
  settings: Settings,
  range: [number, number] | null,
  over: Partial<CouplingOptions> = {},
): LayerCouplings | null {
  const layer = doc.layers.find((l) => l.id === layerId);
  const meta = layer && doc.spectra.find((s) => s.id === layer.spectrumId);
  const data = meta && dataMap[meta.id];
  if (!layer || !meta || !data || !(meta.freqMHz > 0)) return null;
  const pointHz = (Math.abs(meta.last - meta.first) / (meta.n - 1)) * meta.freqMHz;
  const options = { ...defaultCouplingOptions(meta.nucleus, meta.freqMHz, pointHz), ...over };
  const full: [number, number] = [Math.min(meta.first, meta.last) + meta.refOffset, Math.max(meta.first, meta.last) + meta.refOffset];
  const [lo, hi] = range ? [Math.max(full[0], Math.min(...range)), Math.min(full[1], Math.max(...range))] : full;
  const ex = exclusions(doc, meta, layerId, settings);
  const noise = noiseLevel(data);
  // 大きなピークの裾に乗ったノイズの山を線と数えないよう、まわりからの出っ張りで見る
  const reach = Math.max(5, Math.round(5 / pointHz));
  const idxOf = (ppm: number) => Math.round(((ppm - meta.refOffset - meta.first) / (meta.last - meta.first)) * (meta.n - 1));
  let peaks = findPeaks(data, meta, lo, hi, noise * 6).filter(
    (p) => !ex.some((e) => Math.abs(e.ppm - p.ppm) <= e.tol) && prominence(data, idxOf(p.ppm), reach) >= noise * 6,
  );
  // 線が多すぎると探すのに時間がかかるので、高い方から
  if (peaks.length > 200) peaks = [...peaks].sort((a, b) => b.height - a.height).slice(0, 200);
  return { found: findCouplings(peaks, meta.freqMHz, options), options, lineCount: peaks.length };
}

/** SI の書き方 (124.2 (q, J = 272.0 Hz)) */
export function foundText(f: FoundCoupling, ppmDecimals: number, jDecimals: number) {
  return `${f.center.toFixed(ppmDecimals)} (${f.mult}, J = ${f.J.map((j) => j.toFixed(jDecimals)).join(', ')} Hz)`;
}

/** 点 i の山の出っ張り (左右 reach 点までの、より高い点に当たるまでの谷の低い方との差) */
function prominence(data: Float32Array, i: number, reach: number) {
  const h = data[i];
  let left = h;
  for (let k = i - 1; k >= Math.max(0, i - reach) && data[k] <= h; k--) left = Math.min(left, data[k]);
  let right = h;
  for (let k = i + 1; k <= Math.min(data.length - 1, i + reach) && data[k] <= h; k++) right = Math.min(right, data[k]);
  return h - Math.max(left, right);
}
