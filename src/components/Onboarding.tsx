/**
 * 初めて開いたときの使い方の説明 (本人の希望 2026-12-10「計算ノートに入れたような、周りを暗くして説明箇所を目立たせる初回説明」)。
 * 画面全体を暗くし、説明する部品だけを明るく抜いて、その横に説明を出す。
 * - ホーム画面: 初めて開いたとき (settings.ui.onboardingDone)。1 枚目で言語 (日本語 / English) を選べる
 * - 編集画面: 初めて図を開いたとき (settings.ui.editorTourDone)。タッチの説明が出ているときは、閉じてから
 * ホーム画面の「使い方」・設定・操作を探す (Ctrl+K) から、今の画面の説明をいつでも見直せる。
 * 画面に無い部品 (閉じたパネル・同期していないときの同期の札など) の説明は飛ばす。
 * 書くのは本当にある操作だけ (以前、見本に無い操作を描いてしまったことがある)。
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { tr, trk, useLang } from '../i18n';
import { setupChemDrawLink, useChemDrawLink } from '../state/chemdraw';
import { setEditorTourDone, setLanguage, setOnboardingDone, useEditor } from '../state/store';

type TourKind = 'home' | 'editor';

export const useOnboarding = create<{ open: TourKind | null }>(() => ({ open: null }));

/** 今の画面 (ホーム / 編集) の説明を出す */
export function openOnboarding() {
  const s = useEditor.getState();
  const editor = s.screen === 'editor' && (s.doc.layers.length > 0 || !!s.doc.plot2d);
  useOnboarding.setState({ open: editor ? 'editor' : 'home' });
}

/** 開発の画面の見本 (?demo=…) では、編集画面の説明を勝手に出さない */
let autoEditorTour = true;
export function setAutoEditorTour(on: boolean) {
  autoEditorTour = on;
}

interface TourStep {
  /** 明るく抜く部品 (CSS セレクタ)。無ければ画面の真ん中に説明だけ */
  target?: string;
  title: string;
  text: string;
  extra?: () => ReactNode;
}

const HOME_STEPS: TourStep[] = [
  {
    title: trk('NMR Figure Editor へようこそ'),
    text: trk('JEOL Delta (.jdf)・Bruker TopSpin のスペクトルから、Word・PowerPoint に貼るきれいな図を作ります。データは外に送らず、このパソコンの中だけで扱います。開発者には、開いた回数と編集した回数だけを送ります (設定で止められます)。'),
    extra: LanguageChoice,
  },
  {
    target: '[data-tour=folder]',
    title: trk('データフォルダを選ぶ'),
    text: trk('ここで .jdf (または TopSpin のデータ) の入ったフォルダを選びます。Chrome・Edge では選んだフォルダを覚えていて、次に開いたときも同じ一覧が出ます。'),
  },
  {
    target: '[data-tour=list]',
    title: trk('測定の一覧'),
    text: trk('測定日・サンプルごとに並びます。ダブルクリックで開きます。チェックを付けてまとめて開くと、重ね書きになります。'),
  },
  {
    target: '[data-tour=detail]',
    title: trk('選んだ測定の詳細'),
    text: trk('クリックした測定のスペクトルと測定条件が出ます。サンプルごとにメモ・タグ・反応式を残せます。'),
  },
  {
    target: '[data-tour=open]',
    title: trk('ファイルを開く'),
    text: trk('フォルダの外のファイルや、保存した図はここから開きます。画面にドロップしても開けます。'),
  },
  {
    target: '[data-tour=help]',
    title: trk('使い方はいつでも'),
    text: trk('このボタンで、この説明をもう一度見られます。図を開くと、編集画面の説明も出ます。'),
  },
];

const EDITOR_STEPS: TourStep[] = [
  {
    target: '[data-tour=layers]',
    title: trk('スペクトルの一覧'),
    text: trk('開いたスペクトルが並びます。色・名前・表示を変えられます。.jdf を画面にドロップすると、重ねて足せます。'),
  },
  {
    target: '[data-tour=tools]',
    title: trk('道具'),
    text: trk('下の道具で、ピーク値・積分・図形・文字を付けます。ボタンにマウスを載せると、名前と切り替えのキーが出ます。'),
  },
  {
    target: '[data-tour=structure]',
    title: trk('ChemDraw で構造式を描く'),
    text: trk('このボタンで構造式を描いて図に置きます。ChemDraw を使うなら、ここで連携を準備します (この PC で 1 回だけ)。描いた内容が保存しなくてもそのまま図に入ります。'),
    extra: ChemDrawLinkChoice,
  },
  {
    target: '[data-tour=inspector]',
    title: trk('右のパネル'),
    text: trk('「解析」では積分・ピーク値・不純物の候補・結合 (J)・SI のテキストなど、「図」では図に入れるものや大きさ、「記録」では Delta との同期の記録を扱います。'),
  },
  {
    target: '.topbar .file-menu',
    title: trk('図の名前 (開く・保存)'),
    text: trk('押すと、開く・保存・文献値からスペクトルを作る が出ます。保存すると図の入った .jdf になり、ダブルクリックすると Delta でも開けます。'),
  },
  {
    target: '.topbar .sync-pill',
    title: trk('Delta と同期'),
    text: trk('ピーク値と積分は、開いた .jdf と自動で同期します (Delta で保存した中身もこちらに入ります)。押すと右の「記録」で詳しく見られます。'),
  },
  {
    target: '.topbar .command-search',
    title: trk('操作を探す'),
    text: trk('操作が見つからないときは、Ctrl+K で名前から探せます。この説明も「使い方」で探すと、もう一度見られます。'),
  },
  {
    target: '[data-tour=copy]',
    title: trk('Word・PowerPoint に貼る'),
    text: trk('「図をコピー」を押して貼り付けます。ベクターの図なので、拡大しても荒くなりません。PowerPoint では「図形に変換」すると、文字や線を直せます。'),
  },
];

export function Onboarding({ blocked = false }: { blocked?: boolean }) {
  const open = useOnboarding((s) => s.open);
  const screen = useEditor((s) => s.screen);
  // 編集画面の説明は、初めて図を開いたときに (タッチの説明や設定などが出ていない間に) 出す
  const autoEditor = useEditor((s) => s.screen === 'editor' && (s.doc.layers.length > 0 || !!s.doc.plot2d) && !s.settings.ui.editorTourDone);
  useEffect(() => {
    if (!autoEditor || blocked || open || !autoEditorTour) return;
    const t = setTimeout(() => useOnboarding.setState({ open: 'editor' }), 600);
    return () => clearTimeout(t);
  }, [autoEditor, blocked, open]);
  // 説明の途中で画面が変わったら (ドロップで図を開いたなど)、その説明はやめる
  const kind = open === 'home' ? (screen === 'home' ? 'home' : null) : open === 'editor' ? (screen === 'editor' ? 'editor' : null) : null;
  if (!kind) return null;
  return <Tour key={kind} kind={kind} />;
}

type Rect = { top: number; left: number; width: number; height: number };
const PAD = 6;
const GAP = 12;
const TIP_W = 340;

/** 部品の見えている範囲 (少し余白を付ける)。無い・隠れているときは null */
function rectOf(sel: string | undefined): Rect | null {
  if (!sel) return null;
  const el = document.querySelector<HTMLElement>(sel);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  // 画面からはみ出す大きな枠は、見えている部分だけを囲む
  const top = Math.max(r.top - PAD, 4);
  const left = Math.max(r.left - PAD, 4);
  const bottom = Math.min(r.bottom + PAD, vh - 4);
  const right = Math.min(r.right + PAD, vw - 4);
  if (bottom <= top || right <= left) return null;
  return { top, left, width: right - left, height: bottom - top };
}

/** 説明の札の置き場所: 下 → 上 → 右 → 左 → (大きな枠なら) 枠の中の下のほう */
function placeTip(r: Rect | null, tipH: number) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.min(TIP_W, vw - 24);
  const clampX = (x: number) => Math.max(12, Math.min(x, vw - w - 12));
  const clampY = (y: number) => Math.max(12, Math.min(y, vh - tipH - 12));
  if (!r) return { top: clampY((vh - tipH) / 2), left: clampX((vw - w) / 2), width: w };
  if (r.top + r.height + GAP + tipH < vh - 8) return { top: r.top + r.height + GAP, left: clampX(r.left), width: w };
  if (r.top - GAP - tipH > 8) return { top: r.top - GAP - tipH, left: clampX(r.left), width: w };
  if (r.left + r.width + GAP + w < vw - 8) return { top: clampY(r.top), left: r.left + r.width + GAP, width: w };
  if (r.left - GAP - w > 8) return { top: clampY(r.top), left: r.left - GAP - w, width: w };
  return { top: clampY(r.top + r.height - tipH - 16), left: clampX(r.left + 16), width: w };
}

function Tour({ kind }: { kind: TourKind }) {
  // 開いたときに画面にある部品の説明だけ (途中で数が変わらないように最初に決める)
  const [steps] = useState(() => (kind === 'home' ? HOME_STEPS : EDITOR_STEPS).filter((s) => !s.target || rectOf(s.target)));
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [tipH, setTipH] = useState(180);
  const tipRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const step = steps[i];
  useLang((s) => s.lang); // 1 枚目で言語を変えたら説明も訳し直す

  const finish = useCallback(() => {
    if (kind === 'home') setOnboardingDone(true);
    else setEditorTourDone(true);
    useOnboarding.setState({ open: null });
  }, [kind]);
  const last = i === steps.length - 1;
  const next = useCallback(() => (last ? finish() : setI((x) => x + 1)), [last, finish]);
  const back = useCallback(() => setI((x) => Math.max(0, x - 1)), []);

  const measure = useCallback(() => {
    if (!step) return;
    setRect(rectOf(step.target));
    if (tipRef.current) setTipH(tipRef.current.offsetHeight);
  }, [step]);

  useLayoutEffect(() => {
    if (!step) return;
    if (step.target) document.querySelector<HTMLElement>(step.target)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    measure();
  }, [step, measure]);

  useEffect(() => {
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    const t = setInterval(measure, 400); // 中身の読み込みやパネルの開閉で大きさが変わっても追いかける
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
      clearInterval(t);
    };
  }, [measure]);

  useEffect(() => {
    nextRef.current?.focus();
  }, [i]);

  // キーは説明が先に受け取り、後ろの画面の操作 (道具の切り替え・矢印で動かすなど) には渡さない
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // 説明の中から出した確認の窓 (ChemDraw の連携など) のキーはそのまま
      if (e.target instanceof Element && e.target.closest('dialog[open]')) return;
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        finish();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        next();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        back();
      } else if (e.key === 'Tab') {
        // フォーカスは説明の札の中だけで回す
        const items = [...(tipRef.current?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? [])];
        if (!items.length) return;
        e.preventDefault();
        const at = items.indexOf(document.activeElement as HTMLElement);
        items[(at + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [finish, next, back]);

  useEffect(() => {
    if (!step) useOnboarding.setState({ open: null });
  }, [step]);
  if (!step) return null;
  const tip = placeTip(rect, tipH);
  const Extra = step.extra;

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text">
      {/* 暗い幕 (クリックしても後ろの画面には届かない)。説明する部品の所だけ角を丸めて抜く。
          抜く部品が無い (ようこそ) ときも同じ幕で全体を暗くする */}
      <svg className="tour-block" aria-hidden="true">
        <defs>
          <mask id="tour-mask">
            <rect width="100%" height="100%" fill="#fff" />
            {rect && <rect className="tour-cut" style={{ x: rect.left, y: rect.top, width: rect.width, height: rect.height }} rx={10} fill="#000" />}
          </mask>
        </defs>
        <rect width="100%" height="100%" className="tour-scrim" mask="url(#tour-mask)" />
      </svg>
      {rect && <div className="tour-hole" style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }} />}
      <div ref={tipRef} className="tour-tip" style={{ top: tip.top, left: tip.left, width: tip.width }}>
        <p className="tour-count">{tr('{n} / {total}', { n: i + 1, total: steps.length })}</p>
        <h2 id="tour-title">{tr(step.title)}</h2>
        <p id="tour-text">{tr(step.text)}</p>
        {Extra && <Extra />}
        <div className="tour-dots" aria-hidden="true">
          {steps.map((s, k) => (
            <span key={s.title} className={k === i ? 'on' : ''} />
          ))}
        </div>
        <div className="tour-foot">
          {!last && (
            <button type="button" className="btn ghost sm" onClick={finish}>
              {tr('スキップ')}
            </button>
          )}
          <span className="spacer" />
          {i > 0 && (
            <button type="button" className="btn sm" onClick={back}>
              {tr('戻る')}
            </button>
          )}
          <button type="button" className="btn primary sm" onClick={next} ref={nextRef}>
            {last ? tr('はじめる') : tr('次へ')}
          </button>
        </div>
      </div>
    </div>
  );
}

/** 言語を選ぶ (ホームの説明の 1 枚目)。どちらの言語でも読めるように、名前はそれぞれの言葉で出す */
function LanguageChoice() {
  const lang = useLang((s) => s.lang);
  const setting = useEditor((s) => s.settings.ui.lang);
  return (
    <div className="tour-extra">
      <span className="muted">Language / 言語</span>
      <div className="segmented" role="group" aria-label="Language / 言語">
        <button type="button" className={lang === 'ja' ? 'on' : ''} aria-pressed={lang === 'ja'} onClick={() => setLanguage('ja')}>
          日本語
        </button>
        <button type="button" className={lang === 'en' ? 'on' : ''} aria-pressed={lang === 'en'} onClick={() => setLanguage('en')}>
          English
        </button>
      </div>
      {setting === 'auto' && <span className="muted">{tr('(ブラウザの言語に合わせています)')}</span>}
    </div>
  );
}

/** ChemDraw との連携を準備する (説明の中から) */
function ChemDrawLinkChoice() {
  const ready = useChemDrawLink((s) => s.ready);
  return (
    <div className="tour-extra">
      <button type="button" className="btn sm" onClick={() => void setupChemDrawLink()}>
        {ready ? tr('ChemDraw と連携し直す') : tr('ChemDraw と連携する')}
      </button>
      {ready && <span className="muted">{tr('連携できています')}</span>}
    </div>
  );
}
