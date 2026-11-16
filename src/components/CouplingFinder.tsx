/**
 * 結合 (J) を探す (本人の希望 2026-11-16)。離れた線どうしの多重線 (¹³C の C–F など) も自動で見つける。
 * 候補をクリックすると、その線にピーク値を付けて選ぶ (図で確かめられ、「選択中のピーク値」に J が出る)
 */
import { tr } from '../i18n';
import { useDeferredValue, useMemo, useState } from 'react';
import { foundText, layerCouplings, type CouplingOptions } from '../lib/couplings';
import { ppmDecimals } from '../lib/peaks';
import { pickedPeakIds, pickLines, pointSpacing, useEditor } from '../state/store';
import { copyText } from './CouplingBox';
import { Check, NumberInput, Section } from './inputs';

export function CouplingFinder() {
  const doc = useEditor((s) => s.doc);
  const data = useEditor((s) => s.data);
  const settings = useEditor((s) => s.settings);
  const activeLayerId = useEditor((s) => s.activeLayerId);
  const selection = useEditor((s) => s.selection);
  const peakPicks = useEditor((s) => s.peakPicks);
  const [visibleOnly, setVisibleOnly] = useState(true);
  // J の範囲は核ごとに覚える (¹H と ¹³C で既定が違う)
  const [overs, setOvers] = useState<Record<string, Partial<CouplingOptions>>>({});
  const layer = doc.layers.find((l) => l.id === activeLayerId);
  const meta = layer && doc.spectra.find((s) => s.id === layer.spectrumId);
  const nucleus = meta?.nucleus ?? '';
  const over = overs[nucleus];
  // 拡大・スクロールのあいだは探すのを後回しにする
  const xMin = useDeferredValue(doc.view.xMin);
  const xMax = useDeferredValue(doc.view.xMax);
  const markers = doc.markers;
  const spectra = doc.spectra;
  const result = useMemo(
    () => (layer ? layerCouplings(doc, data, layer.id, settings, visibleOnly ? [xMin, xMax] : null, over) : null),
    // 図の編集のたびに探し直さないよう、効くものだけ
    [layer?.id, layer?.spectrumId, data, settings, visibleOnly, xMin, xMax, over, markers, spectra],
  );
  if (!layer || !meta || !result) return null;
  const si = doc.si;
  const pd = ppmDecimals(nucleus, si);
  const { found, options } = result;
  const setOver = (patch: Partial<CouplingOptions>) => setOvers((o) => ({ ...o, [nucleus]: { ...o[nucleus], ...patch } }));

  // 選んでいるピーク値が全部入っている候補を色付けする (1 本だけ選べば、その線の相手が分かる)
  const tol = pointSpacing(meta) * 1.5;
  const picked = pickedPeakIds({ selection, peakPicks, doc })
    .map((id) => doc.peakLabels.find((p) => p.id === id))
    .filter((p) => p && p.layerId === layer.id)
    .map((p) => p!.ppm + meta.refOffset);
  const holds = (ppms: number[]) => picked.length > 0 && picked.every((p) => ppms.some((q) => Math.abs(p - q) <= tol));

  return (
    <Section
      id="analysis-coupling"
      defaultOpen={false}
      title={tr('結合 (J) を探す ({n})', { n: found.length })}
      help={tr(
        '線の並びと高さの比 (1:1, 1:2:1, 1:3:3:1 …) から多重線を探します。線と線のあいだに別の信号が挟まっていても見つけます (¹³C の C–F など)。溶媒と不純物マーカーの所は除きます。候補をクリックすると線にピーク値を付けて選びます。',
      )}
    >
      <div className="row wrap">
        <label className="field" title={tr('探す結合定数の範囲')}>
          J
          <NumberInput value={options.jMin} min={0.1} max={2000} step={0.5} width={52} onCommit={(v) => setOver({ jMin: v ?? undefined })} />
          –
          <NumberInput value={options.jMax} min={0.5} max={2000} step={10} width={60} onCommit={(v) => setOver({ jMax: v ?? undefined })} />
          Hz
        </label>
        <Check checked={visibleOnly} onChange={setVisibleOnly}>
          {tr('表示範囲だけ')}
        </Check>
      </div>
      {found.length > 0 ? (
        <>
          <div className="table-wrap">
            <table className="table compact">
              <tbody>
                {found.map((f, i) => {
                  const ppms = f.lines.map((l) => l.ppm);
                  return (
                    <tr
                      key={i}
                      className={holds(ppms) ? 'selected' : ''}
                      onClick={() => pickLines(layer.id, ppms)}
                      title={tr('線 {n} 本・高さの比のずれ {fit}%。クリックで線を選びます', { n: f.lines.length, fit: Math.round(f.fit * 100) })}
                    >
                      <td className="nowrap num">δ {foundText(f, pd, si.jDecimals)}</td>
                      <td className="hint" title={f.alternatives ? tr('この線はほかの線とも d になりえます ({n} 通り)', { n: f.alternatives }) : undefined}>
                        {f.alternatives ? '?' : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="row wrap">
            <button onClick={() => void copyText(found.map((f) => foundText(f, pd, si.jDecimals)).join(', '))} title={tr('SI の書き方でコピー')}>
              {tr('まとめてコピー')}
            </button>
          </div>
          <p className="hint">{tr('同じ高さの別々の信号 2 本を d と読むこともあります。図で確かめてください (? はほかの線とも組になりうる d)。')}</p>
        </>
      ) : (
        <p className="hint">{tr('この範囲には見つかりませんでした。J の範囲を広げるか、拡大している所を変えてみてください。')}</p>
      )}
    </Section>
  );
}
