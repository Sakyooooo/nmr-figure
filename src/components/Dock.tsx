import { tr, trk } from '../i18n';
import { drawStructure } from '../state/chemdraw';
import { redo, setTool, undo, useEditor } from '../state/store';
import type { Tool } from '../state/types';
import { Icon, type IconName } from './Icon';
import { IconButton, MenuButton } from './ui';

/** 道具。hint の [ ] で囲んだ所はキーとして枠付きで出す */
export const TOOLS: { id: Tool; label: string; key: string; icon: IconName; hint: string }[] = [
  { id: 'select', label: trk('選択・移動'), key: 'V', icon: 'pointer', hint: trk('選択: 選んで動かす · 背景を左右にドラッグで移動、上下で高さ ([Shift] で全体)') },
  { id: 'zoom', label: trk('範囲を拡大'), key: 'Z', icon: 'zoom-in', hint: trk('拡大: 四角で囲んだ所を拡大 (縦は四角の上端まで) · ダブルクリックで全体') },
  { id: 'height', label: trk('ピークの高さ'), key: 'H', icon: 'nmr-height', hint: trk('高さ: 上下にドラッグ ([Shift] でそのスペクトルだけ)') },
  { id: 'peak', label: trk('ピーク値'), key: 'P', icon: 'nmr-peak', hint: trk('ピーク値: クリックで付け外し') },
  { id: 'integral', label: trk('積分'), key: 'I', icon: 'nmr-integral', hint: trk('積分: 左右にドラッグして範囲を選ぶ · 続けて何本でも · [Esc] で終わる') },
  { id: 'marker', label: trk('マーカー'), key: 'M', icon: 'nmr-marker', hint: trk('マーカー: 右のパネルで種類を選び、ピークをクリック') },
  {
    id: 'hnum',
    label: trk('H の番号'),
    key: 'N',
    icon: 'nmr-hnum',
    hint: trk('H の番号: 構造式の H をクリックして選び、ピークをクリック (もう一度で外す) · 番号がなければ構造式をクリックで振る'),
  },
  { id: 'region', label: trk('推移グラフの範囲'), key: 'G', icon: 'nmr-region', hint: trk('推移の範囲: 左右にドラッグ') },
  { id: 'reference', label: trk('基準合わせ'), key: 'B', icon: 'nmr-reference', hint: trk('基準合わせ: 溶媒のピークをクリック') },
  { id: 'ellipse', label: trk('楕円'), key: 'O', icon: 'ellipse', hint: trk('楕円: ドラッグで描く · [Shift] で正円') },
  { id: 'rect', label: trk('四角'), key: 'R', icon: 'rect', hint: trk('四角: ドラッグで描く · [Shift] で正方形') },
  { id: 'arrow', label: trk('矢印'), key: 'A', icon: 'arrow', hint: trk('矢印: ドラッグで描く · [Shift] で水平・垂直') },
  { id: 'line', label: trk('線'), key: 'L', icon: 'line', hint: trk('線: ドラッグで描く · [Shift] で水平・垂直') },
  { id: 'text', label: trk('文字'), key: 'T', icon: 'type', hint: trk('文字: クリックした所に置く') },
  { id: 'cross', label: trk('交点の線'), key: 'X', icon: 'nmr-cross', hint: trk('交点の線: クロスピークをクリック (いちばん近い山に合わせて、上と右の投影まで線を引く)') },
];

/** 2D で使える道具 (図形・文字・交点の線・マーカーと、移動・拡大)。交点の線は 2D だけ */
const TOOLS_2D: Tool[] = ['select', 'zoom', 'ellipse', 'rect', 'arrow', 'line', 'text', 'cross', 'marker'];
export function toolUsable(id: Tool, is2d: boolean): boolean {
  return is2d ? TOOLS_2D.includes(id) : id !== 'cross';
}

const VIEW_TOOLS: Tool[] = ['select', 'zoom', 'height'];
const ANALYSIS_TOOLS: Tool[] = ['peak', 'integral', 'marker', 'hnum', 'region', 'reference'];
const SHAPE_TOOLS: Tool[] = ['ellipse', 'rect', 'arrow', 'line'];
/** 道具 (名前と説明は今の言語で) */
const tool = (id: Tool) => {
  const t = TOOLS.find((x) => x.id === id)!;
  return { ...t, label: tr(t.label), hint: tr(t.hint) };
};

/** 図の下の中央に浮かぶ道具の帯と、その左の「元に戻す・やり直す」 */
export function Dock() {
  const current = useEditor((s) => s.tool);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const onTrend = useEditor((s) => s.canvasTab === 'trend');
  const is2d = useEditor((s) => !!s.doc.plot2d);
  const usable = (id: Tool) => !onTrend && toolUsable(id, is2d);
  const toolButton = (id: Tool) => {
    const t = tool(id);
    return <IconButton key={id} icon={t.icon} label={t.label} shortcut={t.key} pressed={current === id} disabled={!usable(id)} onClick={() => setTool(id)} className="tool" />;
  };
  const shape = SHAPE_TOOLS.includes(current) ? tool(current) : tool('ellipse');

  return (
    <div className="dock-row">
      <div className="bar" role="toolbar" aria-label={tr('元に戻す・やり直す')}>
        <IconButton icon="undo" label={tr('元に戻す')} shortcut="Ctrl+Z" onClick={undo} disabled={!canUndo} className="tool" />
        <IconButton icon="redo" label={tr('やり直す')} shortcut="Ctrl+Y" onClick={redo} disabled={!canRedo} className="tool" />
      </div>
      {/* 推移グラフでは道具は使わないので、元に戻す・やり直すだけ */}
      <div className="bar" role="toolbar" aria-label={tr('道具')} hidden={onTrend} data-tour="tools">
        {VIEW_TOOLS.filter((id) => usable(id)).map(toolButton)}
        {is2d && (
          <>
            <span className="bar-sep" aria-hidden="true" />
            {toolButton('cross')}
            {toolButton('marker')}
            <MenuButton
              label={tr('図形 ({join})', { join: SHAPE_TOOLS.map((id) => tool(id).key).join(tr('・')) })}
              className={`ibtn md tool${SHAPE_TOOLS.includes(current) ? ' on' : ''}`}
              placement="top"
              items={SHAPE_TOOLS.map((id) => ({ label: tool(id).label, icon: tool(id).icon, shortcut: tool(id).key, onSelect: () => setTool(id) }))}
            >
              <Icon name={shape.icon} />
              <span className="tool-caret" aria-hidden="true" />
            </MenuButton>
            {toolButton('text')}
          </>
        )}
        {!is2d && (
          <>
            <span className="bar-sep" aria-hidden="true" />
            {ANALYSIS_TOOLS.map(toolButton)}
            <span className="bar-sep" aria-hidden="true" />
            <MenuButton
              label={tr('図形 ({join})', { join: SHAPE_TOOLS.map((id) => tool(id).key).join(tr('・')) })}
              className={`ibtn md tool${SHAPE_TOOLS.includes(current) ? ' on' : ''}`}
              placement="top"
              disabled={onTrend}
              items={SHAPE_TOOLS.map((id) => ({ label: tool(id).label, icon: tool(id).icon, shortcut: tool(id).key, onSelect: () => setTool(id) }))}
            >
              <Icon name={shape.icon} />
              <span className="tool-caret" aria-hidden="true" />
            </MenuButton>
            {toolButton('text')}
            <IconButton icon="hexagon" label={tr('構造式を描いて置く')} onClick={() => void drawStructure()} disabled={onTrend} className="tool" tour="structure" />
          </>
        )}
      </div>
    </div>
  );
}

/** 選んでいる道具の使い方 (図の上に一行) */
export function ToolHint() {
  const current = useEditor((s) => s.tool);
  const onTrend = useEditor((s) => s.canvasTab === 'trend');
  const is2d = useEditor((s) => !!s.doc.plot2d);
  if (onTrend) return null;
  const text = is2d
    ? current === 'zoom'
      ? tr('範囲を拡大: ドラッグ · ダブルクリックで全体')
      : current === 'select'
        ? tr('ドラッグで移動 · ホイールで拡大縮小 · 図形・線は押して選ぶ')
        : tool(current)?.hint
    : tool(current)?.hint;
  if (!text) return null;
  return (
    <div className="tool-hint" role="status" aria-live="polite" title={text.replace(/[[\]]/g, '')}>
      {text.split(/(\[[^\]]+\])/).map((part, i) =>
        part.startsWith('[') ? (
          <kbd key={i} className="kbd inverse">
            {part.slice(1, -1)}
          </kbd>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </div>
  );
}
