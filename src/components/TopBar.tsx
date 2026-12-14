import { locale, tr } from '../i18n';
import type { RefObject } from 'react';
import { useSync } from '../state/deltaSync';
import { openInChemDraw } from '../state/chemdrawExport';
import { makeWordFigure } from '../state/wordFigure';
import { copyFigure, exportPng, exportSvg, openDialog, openFolderDialog, saveProject } from '../state/fileOps';
import { printFigure, setCanvasTab, togglePanel, useEditor } from '../state/store';
import { Icon } from './Icon';
import { IconButton, Kbd, MenuButton } from './ui';

const time = (t: number) => new Date(t).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });

/**
 * 編集画面の上の帯。置くのは ホーム・パネルの開閉・図の名前 (ファイルの操作)・表示の切り替え・操作を探す・
 * Delta との同期・書き出し・図をコピー・設定 だけ。道具は図の下 (Dock)
 */
export function TopBar({
  svgRef,
  onSettings,
  onImportSi,
  onCommand,
}: {
  svgRef: RefObject<SVGSVGElement | null>;
  onSettings: () => void;
  onImportSi: () => void;
  onCommand: () => void;
}) {
  const ui = useEditor((s) => s.settings.ui);
  const hasData = useEditor((s) => s.doc.layers.length > 0 || !!s.doc.plot2d);
  const is2d = useEditor((s) => !!s.doc.plot2d);
  const tab = useEditor((s) => s.canvasTab);
  const withSvg = (fn: (svg: SVGSVGElement) => unknown) => () => svgRef.current && fn(svgRef.current);

  return (
    <header className="topbar">
      <IconButton icon="house" label={tr('ホーム (測定の一覧)。編集中の図はそのまま残ります')} onClick={() => useEditor.setState({ screen: 'home' })} />
      <IconButton icon="panel-left" label={tr('スペクトルの一覧')} shortcut="[" pressed={ui.leftOpen} onClick={() => togglePanel('left')} />
      <span className="topbar-sep" aria-hidden="true" />
      <FileMenu onImportSi={onImportSi} />
      {hasData && !is2d && (
        <div className="segmented" role="tablist" aria-label={tr('表示の切り替え')}>
          <button type="button" role="tab" aria-selected={tab === 'spectrum'} className={tab === 'spectrum' ? 'on' : ''} onClick={() => setCanvasTab('spectrum')}>
            {tr('スペクトル')}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'trend'} className={tab === 'trend' ? 'on' : ''} onClick={() => setCanvasTab('trend')}>
            {tr('推移グラフ')}
          </button>
        </div>
      )}
      <span className="grow" />
      <button type="button" className="command-search" onClick={onCommand} aria-keyshortcuts="Control+K">
        <Icon name="search" size={16} />
        <span className="grow">{tr('操作を探す')}</span>
        <Kbd>Ctrl+K</Kbd>
      </button>
      <span className="grow" />
      <SyncPill />
      <MenuButton
        label={tr('書き出し')}
        className="btn"
        placement="bottom-end"
        disabled={!hasData}
        items={[
          { label: tr('SVG で保存'), icon: 'download', hint: tr('PowerPoint で「図形に変換」すると線や文字を直せます'), onSelect: withSvg(exportSvg) },
          { label: tr('PNG で保存'), icon: 'image', onSelect: withSvg(exportPng) },
          {
            label: tr('Word に貼る図 (直すと F9 で更新)'),
            icon: 'file-text',
            hint: tr('図の写しを作ります。Word で Ctrl+クリックすると写しが開き、直して保存すると F9 で新しくなります (元のデータは変わりません)'),
            onSelect: withSvg(makeWordFigure),
          },
          {
            label: tr('ChemDraw で開く'),
            icon: 'hexagon',
            hint: tr('ChemDraw でコピーして Word に貼ると、Word の上で構造式を ChemDraw で直せます'),
            onSelect: withSvg(openInChemDraw),
          },
          'divider',
          { label: tr('印刷 (図と測定条件)'), icon: 'printer', hint: tr('PDF で保存もできます'), onSelect: printFigure },
        ]}
      >
        <Icon name="download" size={16} />
        <span className="btn-label">{tr('書き出し')}</span>
        <Icon name="chevron-down" size={16} />
      </MenuButton>
      <button
        type="button"
        className="btn primary"
        data-tour="copy"
        onClick={withSvg(copyFigure)}
        disabled={!hasData}
        title={tr('表示中の図をコピー。Word / PowerPoint にはベクターの図として貼られます (Ctrl+Shift+C)')}
      >
        <Icon name="copy" size={16} />
        <span>{tr('図をコピー')}</span>
      </button>
      <IconButton icon="settings" label={tr('設定 (研究室の基準値・自作の不純物など)')} onClick={onSettings} />
      <IconButton icon="panel-right" label={tr('右のパネル')} shortcut="]" pressed={ui.rightOpen} onClick={() => togglePanel('right')} />
    </header>
  );
}

/** 図の名前。押すと 開く・保存・別名で保存・文献値から足す */
function FileMenu({ onImportSi }: { onImportSi: () => void }) {
  const projectName = useEditor((s) => s.projectName);
  const dirty = useEditor((s) => s.dirty);
  const autoSavedAt = useEditor((s) => s.autoSavedAt);
  const hasData = useEditor((s) => s.doc.layers.length > 0 || !!s.doc.plot2d);
  const name = projectName ?? tr('無題の図');
  const state = projectName ? (dirty ? tr('未保存の変更あり') : tr('保存済み')) : tr('ファイルに未保存');
  return (
    <MenuButton
      label={tr('{name} (ファイルの操作)', { name })}
      className="file-menu"
      items={[
        { label: tr('開く'), icon: 'folder-open', shortcut: 'Ctrl+O', hint: tr('.jdf は今の図に足す、図のファイルは開く'), onSelect: () => void openDialog() },
        { label: tr('TopSpin の測定を開く'), icon: 'folder-open', hint: tr('Bruker の測定のフォルダ (データ名か実験番号のフォルダ) を選びます。今の図に足します'), onSelect: () => void openFolderDialog() },
        { label: projectName ? tr('上書き保存') : tr('保存'), icon: 'save', shortcut: 'Ctrl+S', disabled: !hasData, onSelect: () => saveProject() },
        { label: tr('名前を付けて保存'), icon: 'save', shortcut: 'Ctrl+Shift+S', disabled: !hasData, onSelect: () => saveProject(true) },
        'divider',
        { label: tr('文献値からスペクトルを作る'), icon: 'book-open', hint: tr('論文の SI の NMR データから比較用のスペクトルを作ります'), onSelect: onImportSi },
      ]}
    >
      <span className="file-name">
        {name}
        <Icon name="chevron-down" size={16} />
      </span>
      <span className="file-state">
        {state}
        {autoSavedAt ? tr(' · 自動保存 {time}', { time: time(autoSavedAt) }) : ''}
      </span>
    </MenuButton>
  );
}

/** Delta との同期の状態 (同期しているスペクトルがあるときだけ)。押すと右の「記録」 */
function SyncPill() {
  const links = useSync((s) => s.links);
  const list = Object.values(links).filter((v) => v.status !== 'duplicate');
  if (!list.length) return null;
  const bad = list.find((v) => v.status === 'need-permission' || v.status === 'error');
  const writing = list.some((v) => v.status === 'pending');
  const waiting = list.find((v) => v.status === 'waiting');
  const last = Math.max(0, ...list.map((v) => v.lastSyncAt ?? 0));
  // 相手のソフト (Delta と TopSpin が混ざっていれば両方)
  const app = [...new Set(list.map((v) => v.app))].join('・');
  const text = bad
    ? bad.status === 'need-permission'
      ? tr('{app} へは許可が必要', { app: bad.app })
      : tr('{app}: エラー', { app: bad.app })
    : writing
      ? tr('{app} に書き込み中…', { app })
      : waiting && !last
        ? tr('{app}: 待機中', { app })
        : tr('{app} と同期{v0}', { app, v0: last ? ` ${time(last)}` : '' });
  const tone = bad ? ' warn' : waiting && !last ? ' idle' : '';
  return (
    <button
      type="button"
      className={`sync-pill${tone}`}
      aria-label={text}
      title={bad?.message || waiting?.message || tr('{text} (右の「記録」で詳しく見られます)', { text })}
      onClick={() => {
        useEditor.setState({ inspectorTab: 'record' });
        if (!useEditor.getState().settings.ui.rightOpen) togglePanel('right');
      }}
    >
      <span className="dot" aria-hidden="true" />
      <span className="sync-text">{text}</span>
    </button>
  );
}
