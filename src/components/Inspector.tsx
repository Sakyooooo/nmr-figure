import { tr, trk } from '../i18n';
import { setInspectorTab, useEditor, type InspectorTab } from '../state/store';
import { HNumberPanel } from './HNumberPanel';
import { ImpurityPanel, MarkerPanel } from './ImpurityPanel';
import { IntegralPanel } from './IntegralPanel';
import { CouplingFinder } from './CouplingFinder';
import { PeakPanel } from './PeakPanel';
import { Plot2dPanel } from './Plot2dPanel';
import { ProcessingPanel } from './ProcessingPanel';
import { FigurePanel, PropertiesPanel } from './PropertiesPanel';
import { SiPanel } from './SiPanel';
import { SyncPanel } from './SyncPanel';
import { TemplatePanel } from './TemplatePanel';
import { TrendPanel } from './TrendPanel';
import { YieldPanel } from './YieldPanel';

const TABS: { id: InspectorTab; label: string }[] = [
  { id: 'analysis', label: trk('解析') },
  { id: 'figure', label: trk('図') },
  { id: 'record', label: trk('記録') },
];

/**
 * 右のパネル。解析 (積分・ピーク値・不純物…) / 図 (図に入れるもの・大きさ・テンプレート) / 記録 (Delta との同期・編集記録)。
 * 選んだものの設定は、そのタブの一番上に出る (選ぶとタブも切り替わる)
 */
export function Inspector() {
  const tab = useEditor((s) => s.inspectorTab);
  const canvasTab = useEditor((s) => s.canvasTab);
  const is2d = useEditor((s) => !!s.doc.plot2d);

  if (is2d) {
    return (
      <div className="inspector-body">
        <PropertiesPanel only="analysis" />
        <Plot2dPanel />
        <MarkerPanel />
        <FigurePanel />
        <TemplatePanel />
      </div>
    );
  }
  if (canvasTab === 'trend') {
    return (
      <div className="inspector-body">
        <TrendPanel />
      </div>
    );
  }
  return (
    <>
      <div className="tabs" role="tablist" aria-label={tr('右のパネル')}>
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`inspector-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls="inspector-panel"
            className={`tab${tab === t.id ? ' on' : ''}`}
            onClick={() => setInspectorTab(t.id)}
          >
            {tr(t.label)}
          </button>
        ))}
      </div>
      <div className="inspector-body" role="tabpanel" id="inspector-panel" aria-labelledby={`inspector-tab-${tab}`}>
        {tab === 'analysis' && (
          <>
            <PropertiesPanel only="analysis" />
            <ProcessingPanel />
            <IntegralPanel />
            <YieldPanel />
            <PeakPanel />
            <CouplingFinder />
            <ImpurityPanel />
            <MarkerPanel />
            <HNumberPanel />
            <SiPanel />
            <TrendPanel />
          </>
        )}
        {tab === 'figure' && (
          <>
            <PropertiesPanel only="figure" />
            <FigurePanel />
            <TemplatePanel />
          </>
        )}
        {tab === 'record' && <SyncPanel />}
      </div>
    </>
  );
}
