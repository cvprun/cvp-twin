/**
 * 헤드셋 안 패널의 바닥 — 위젯 사각형의 히트 테스트와 Canvas2D 그리기.
 *
 * 무엇을 어디에 놓는가(레이아웃)와 눌렀을 때 무슨 일이 나는가(명령)는 소비자가
 * 정한다(트윈은 `lib/twin/xr-panel.ts`). 여기는 "u·v 가 어느 위젯인가" 와 "위젯 배열을
 * 캔버스에 어떻게 그리는가" 만 안다 — 둘 다 순수라 jsdom 에서 촘촘히 검사된다.
 *
 * 좌표는 **위가 0** 인 정규화 uv 다. three 의 `PlaneGeometry` uv 는 아래가 0 이라
 * 메시 쪽(`panel-mesh.ts`)이 뒤집어 넘긴다.
 */

export interface PanelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type PanelTone = 'default' | 'muted' | 'ok' | 'warn' | 'alarm' | 'accent';

export type PanelWidgetKind = 'label' | 'button' | 'toggle' | 'row';

export interface PanelWidget {
  id: string;
  kind: PanelWidgetKind;
  rect: PanelRect;
  text: string;
  /** 토글의 켜짐, 행의 값 문자열. */
  value?: string | boolean;
  tone?: PanelTone;
  /** false 면 눌리지 않고 흐리게 그린다. 라벨은 언제나 눌리지 않는다. */
  enabled?: boolean;
}

export interface PanelSize {
  w: number;
  h: number;
}

export interface PanelTheme {
  background: string;
  surface: string;
  surfaceHover: string;
  text: string;
  muted: string;
  tones: Record<PanelTone, string>;
  font: string;
  fontBold: string;
}

/** 어두운 현장 화면에 맞춘 기본 테마. 상태색은 `STATUS_COLORS` 와 같은 계열이다. */
export const PANEL_THEME: PanelTheme = {
  background: 'rgba(15, 23, 42, 0.92)',
  surface: 'rgba(30, 41, 59, 0.95)',
  surfaceHover: 'rgba(51, 65, 85, 0.95)',
  text: '#f1f5f9',
  muted: '#94a3b8',
  tones: {
    default: '#f1f5f9',
    muted: '#94a3b8',
    ok: '#34d399',
    warn: '#fbbf24',
    alarm: '#f87171',
    accent: '#38bdf8',
  },
  font: '22px system-ui, "Noto Sans KR", sans-serif',
  fontBold: 'bold 24px system-ui, "Noto Sans KR", sans-serif',
};

/** 누를 수 있는 위젯인가. */
export function isInteractive(widget: PanelWidget): boolean {
  return widget.kind !== 'label' && widget.enabled !== false;
}

/**
 * 정규화 uv(위가 0)가 닿은 **누를 수 있는** 위젯. 겹치면 뒤에 그린 것이 이긴다.
 * 경계는 포함이다 — 레이 커서는 흔들리므로 모서리에서 끊기면 못 누른다.
 */
export function hitWidget(
  widgets: readonly PanelWidget[],
  u: number,
  v: number,
  size: PanelSize
): PanelWidget | null {
  if (u < 0 || u > 1 || v < 0 || v > 1) {
    return null;
  }
  const x = u * size.w;
  const y = v * size.h;
  for (let index = widgets.length - 1; index >= 0; index -= 1) {
    const widget = widgets[index];
    if (!isInteractive(widget)) {
      continue;
    }
    const {rect} = widget;
    if (x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h) {
      return widget;
    }
  }
  return null;
}

/** 그리기에 필요한 Canvas2D 의 부분 집합. jsdom 스텁으로도 맞출 수 있게 좁혔다. */
export type PanelContext = Pick<
  CanvasRenderingContext2D,
  | 'clearRect'
  | 'fillRect'
  | 'fillText'
  | 'beginPath'
  | 'arc'
  | 'fill'
  | 'save'
  | 'restore'
  | 'measureText'
> & {
  fillStyle: string | CanvasGradient | CanvasPattern;
  font: string;
  textBaseline: CanvasTextBaseline;
  textAlign: CanvasTextAlign;
  globalAlpha: number;
};

const PAD = 12;
const DOT_RADIUS = 6;

function fitText(ctx: PanelContext, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) {
    return text;
  }
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}

/**
 * 위젯 배열을 캔버스에 그린다. 상태가 바뀔 때만 부르는 것이 호출측의 책임이다 —
 * 90 Hz 마다 캔버스를 다시 올리면 헤드셋이 못 버틴다.
 */
export function drawPanel(
  ctx: PanelContext,
  widgets: readonly PanelWidget[],
  size: PanelSize,
  theme: PanelTheme = PANEL_THEME,
  hoverId: string | null = null
): void {
  ctx.save();
  ctx.clearRect(0, 0, size.w, size.h);
  ctx.fillStyle = theme.background;
  ctx.fillRect(0, 0, size.w, size.h);
  ctx.textBaseline = 'middle';

  for (const widget of widgets) {
    const {rect} = widget;
    const tone = theme.tones[widget.tone ?? 'default'];
    const disabled = widget.kind !== 'label' && widget.enabled === false;
    ctx.globalAlpha = disabled ? 0.45 : 1;

    if (widget.kind === 'button' || widget.kind === 'toggle' || widget.kind === 'row') {
      ctx.fillStyle = widget.id === hoverId ? theme.surfaceHover : theme.surface;
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    }

    const centerY = rect.y + rect.h / 2;
    if (widget.kind === 'toggle') {
      // 왼쪽에 켜짐 점, 오른쪽에 글.
      ctx.fillStyle = widget.value === true ? theme.tones.accent : theme.muted;
      ctx.beginPath();
      ctx.arc(rect.x + PAD + DOT_RADIUS, centerY, DOT_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.text;
      ctx.font = theme.font;
      ctx.textAlign = 'left';
      ctx.fillText(
        fitText(ctx, widget.text, rect.w - PAD * 3 - DOT_RADIUS * 2),
        rect.x + PAD * 2 + DOT_RADIUS * 2,
        centerY
      );
    } else if (widget.kind === 'row') {
      // 상태 점 + 이름, 오른쪽 끝에 값.
      ctx.fillStyle = tone;
      ctx.beginPath();
      ctx.arc(rect.x + PAD + DOT_RADIUS, centerY, DOT_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = theme.font;
      const value = typeof widget.value === 'string' ? widget.value : '';
      const valueWidth = value ? ctx.measureText(value).width : 0;
      ctx.fillStyle = theme.text;
      ctx.textAlign = 'left';
      ctx.fillText(
        fitText(ctx, widget.text, rect.w - PAD * 4 - DOT_RADIUS * 2 - valueWidth),
        rect.x + PAD * 2 + DOT_RADIUS * 2,
        centerY
      );
      if (value) {
        ctx.fillStyle = tone;
        ctx.textAlign = 'right';
        ctx.fillText(value, rect.x + rect.w - PAD, centerY);
      }
    } else if (widget.kind === 'button') {
      ctx.fillStyle = tone;
      ctx.font = theme.fontBold;
      ctx.textAlign = 'center';
      ctx.fillText(
        fitText(ctx, widget.text, rect.w - PAD * 2),
        rect.x + rect.w / 2,
        centerY
      );
    } else {
      ctx.fillStyle = tone;
      ctx.font = widget.tone === 'muted' ? theme.font : theme.fontBold;
      ctx.textAlign = 'left';
      ctx.fillText(fitText(ctx, widget.text, rect.w - PAD), rect.x + PAD, centerY);
    }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}
