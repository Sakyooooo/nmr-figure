/**
 * 選んだピーク値 (Shift で 2 本以上) の間隔と結合定数 (本人の希望 2026-11-16)。
 * 右の「ピーク値」の欄 (詳しく) と、選んだときのバー (短く) に出す
 */
import { tr } from '../i18n';
import { useMemo } from 'react';
import { couplingText, pickedCoupling, ppmDecimals } from '../lib/peaks';
import { notify, pickedPeakIds, useEditor } from '../state/store';

export function usePickedCoupling() {
  const doc = useEditor((s) => s.doc);
  const data = useEditor((s) => s.data);
  const selection = useEditor((s) => s.selection);
  const peakPicks = useEditor((s) => s.peakPicks);
  return useMemo(() => {
    const ids = pickedPeakIds({ selection, peakPicks, doc });
    return ids.length >= 2 ? pickedCoupling(doc, data, ids) : null;
  }, [doc, data, selection, peakPicks]);
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    notify(tr('{what}をコピーしました', { what: text }));
  } catch (e) {
    notify(tr('コピーできませんでした: {message}', { message: (e as Error).message }), 'error');
  }
}

export function CouplingBox({ compact = false }: { compact?: boolean }) {
  const c = usePickedCoupling();
  const si = useEditor((s) => s.doc.si);
  if (!c) return null;
  const hz = (v: number) => v.toFixed(si.jDecimals);
  const text = couplingText(c, si);
  const reading = c.mult ? `${c.mult}, J = ${c.J.map(hz).join(', ')} Hz` : null;
  if (compact) {
    return (
      <>
        <span className="sel-label num" title={tr('隣どうしの間隔: {gaps} Hz', { gaps: c.gaps.map(hz).join(', ') })}>
          {tr('{n} 本のピーク', { n: c.rows.length })}: {reading ?? `Δ ${c.gaps.map(hz).join(', ')} Hz`}
        </span>
        <button type="button" className="btn ghost sm" onClick={() => void copyText(text)}>
          {tr('コピー')}
        </button>
      </>
    );
  }
  return (
    <div className="coupling-box">
      <div className="row wrap">
        <strong>{tr('選んだ {n} 本の結合定数', { n: c.rows.length })}</strong>
      </div>
      <div className="row wrap num">
        {tr('間隔')}: {c.gaps.map(hz).join(', ')} Hz{c.rows.length > 2 ? ` (${tr('外側の幅')} ${hz(c.span)} Hz)` : ''}
      </div>
      <div className="row wrap num">
        {reading ? (
          <>
            δ {c.center.toFixed(ppmDecimals(c.nucleus, si))} ({reading})
          </>
        ) : (
          <span className="hint">{tr('一次の多重線としては読めませんでした (線が足りない・高さの比が合わない)。間隔だけ出しています')}</span>
        )}
      </div>
      <div className="row wrap">
        <button onClick={() => void copyText(text)} title={tr('SI の書き方でコピー')}>
          {tr('コピー')}
        </button>
      </div>
    </div>
  );
}
