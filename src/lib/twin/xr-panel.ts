/**
 * 손목 패널의 내용 — 모드·상태·알람·이동 방식 토글·나가기.
 *
 * 순수 함수다. 상태와 문구를 받아 위젯 배열을 내고, 눌린 위젯을 명령으로 바꾼다.
 * 그리기·히트는 공용 `lib/xr/panel.ts`, 메시는 `lib/xr/panel-mesh.ts`, 조립은
 * `immersive-rig.ts` 가 한다. 문구는 i18n 문자열을 `labels` 로 주입한다 — 캔버스에
 * 그리는 글이라 `t` 를 넘길 수 없다(코드 스타일 규칙).
 */

import type {TwinStatus} from '@/lib/twin/binding';
import type {TwinProviderMode, TwinProviderStatus} from '@/lib/twin/provider';
import type {PanelSize, PanelTone, PanelWidget} from '@/lib/xr/panel';

export const TWIN_PANEL_PX: PanelSize = {w: 512, h: 384};
/** 손목 패널 폭(m). 손등 위에 얹히는 크기. */
export const TWIN_PANEL_WIDTH_M = 0.18;
/** 알람 행 최대 수. 더 많으면 알람 수만 는다. */
export const TWIN_PANEL_MAX_ALARMS = 6;

/** 패널·라벨이 그리는 읽기 한 줄. `TwinNodeReading` 과 같은 모양이다. */
export interface TwinPanelReading {
  nodeId: string;
  nodeName: string;
  slot: string;
  status: TwinStatus;
  label: string;
}

export interface TwinPanelLabels {
  title: string;
  modes: Record<TwinProviderMode, string>;
  status: Record<TwinProviderStatus, string>;
  alarms: (count: number) => string;
  noAlarms: string;
  smooth: string;
  teleport: string;
  follow: string;
  shadows: string;
  exit: string;
  noReadings: string;
  /** 시점 높이 줄의 이름. 값은 `eyeLiftValue` 가 만든다. */
  eyeLift: string;
  /** "+0.15 m" 처럼 부호를 붙인 보정값. */
  eyeLiftValue: (meters: number) => string;
}

export interface TwinPanelState {
  mode: TwinProviderMode;
  status: TwinProviderStatus;
  alarms: readonly TwinPanelReading[];
  smooth: boolean;
  follow: boolean;
  /** 그림자를 드리우는가. 헤드셋에서 프레임이 모자랄 때 끄는 레버다. */
  shadows: boolean;
  /** 따라갈 캐릭터가 있는가(아바타 + travel 바인딩). */
  canFollow: boolean;
  /** 시점 높이 보정(m). ± 버튼이 한 칸씩 옮긴다. */
  eyeLift: number;
}

export type TwinPanelCommand =
  | {type: 'exit'}
  | {type: 'toggleSmooth'}
  | {type: 'toggleFollow'}
  | {type: 'toggleShadows'}
  | {type: 'nudgeEye'; dir: -1 | 1}
  | {type: 'pin'; nodeId: string};

const PAD = 8;
const HEADER_H = 36;
const COUNT_H = 28;
const ROW_H = 32;
const ROW_GAP = 2;
const BUTTON_H = 36;
/** 시점 높이 줄. 버튼 줄 바로 위에 한 칸 둔다. */
const EYE_H = 32;
const EYE_GAP = 6;
const EYE_BUTTON_W = 64;

export const STATUS_TONE: Record<TwinStatus, PanelTone> = {
  ok: 'ok',
  warn: 'warn',
  alarm: 'alarm',
  unknown: 'muted',
};

const PROVIDER_TONE: Record<TwinProviderStatus, PanelTone> = {
  idle: 'muted',
  connecting: 'muted',
  ready: 'ok',
  degraded: 'warn',
  error: 'alarm',
};

const ALARM_PREFIX = 'alarm:';

export function layoutTwinPanel(
  state: TwinPanelState,
  labels: TwinPanelLabels
): PanelWidget[] {
  const {w, h} = TWIN_PANEL_PX;
  const widgets: PanelWidget[] = [];
  let y = PAD;

  widgets.push({
    id: 'header',
    kind: 'label',
    rect: {x: PAD, y, w: w - PAD * 2, h: HEADER_H},
    text: `${labels.title} · ${labels.modes[state.mode]} · ${labels.status[state.status]}`,
    tone: PROVIDER_TONE[state.status],
  });
  y += HEADER_H;

  widgets.push({
    id: 'count',
    kind: 'label',
    rect: {x: PAD, y, w: w - PAD * 2, h: COUNT_H},
    text:
      state.alarms.length === 0 ? labels.noAlarms : labels.alarms(state.alarms.length),
    tone: state.alarms.length === 0 ? 'muted' : 'alarm',
  });
  y += COUNT_H;

  state.alarms.slice(0, TWIN_PANEL_MAX_ALARMS).forEach(reading => {
    widgets.push({
      id: `${ALARM_PREFIX}${reading.nodeId}`,
      kind: 'row',
      rect: {x: PAD, y, w: w - PAD * 2, h: ROW_H},
      text: `${reading.nodeName} · ${reading.slot}`,
      value: reading.label,
      tone: STATUS_TONE[reading.status],
    });
    y += ROW_H + ROW_GAP;
  });

  // 시점 높이 — 앉아서 놀거나 바닥 기준이 어긋난 헤드셋을 손으로 맞추는 자리다.
  // 자동 맞춤이 못 잡은 나머지를 사람이 한 칸씩 옮긴다.
  const eyeY = h - PAD - BUTTON_H - EYE_GAP - EYE_H;
  widgets.push({
    id: 'eyeDown',
    kind: 'button',
    rect: {x: PAD, y: eyeY, w: EYE_BUTTON_W, h: EYE_H},
    text: '−',
  });
  widgets.push({
    id: 'eyeValue',
    kind: 'row',
    rect: {
      x: PAD * 2 + EYE_BUTTON_W,
      y: eyeY,
      w: w - PAD * 4 - EYE_BUTTON_W * 2,
      h: EYE_H,
    },
    text: labels.eyeLift,
    value: labels.eyeLiftValue(state.eyeLift),
    tone: state.eyeLift === 0 ? 'muted' : 'accent',
  });
  widgets.push({
    id: 'eyeUp',
    kind: 'button',
    rect: {x: w - PAD - EYE_BUTTON_W, y: eyeY, w: EYE_BUTTON_W, h: EYE_H},
    text: '+',
  });

  const buttonY = h - PAD - BUTTON_H;
  // 네 칸 — 이동 방식 · 따라가기 · 그림자 · 나가기. 512 px 폭이라 한 칸이 120 px 남는다.
  const buttonW = (w - PAD * 5) / 4;
  widgets.push({
    id: 'smooth',
    kind: 'toggle',
    rect: {x: PAD, y: buttonY, w: buttonW, h: BUTTON_H},
    text: state.smooth ? labels.smooth : labels.teleport,
    value: state.smooth,
  });
  widgets.push({
    id: 'follow',
    kind: 'toggle',
    rect: {x: PAD * 2 + buttonW, y: buttonY, w: buttonW, h: BUTTON_H},
    text: labels.follow,
    value: state.follow && state.canFollow,
    enabled: state.canFollow,
  });
  widgets.push({
    id: 'shadows',
    kind: 'toggle',
    rect: {x: PAD * 3 + buttonW * 2, y: buttonY, w: buttonW, h: BUTTON_H},
    text: labels.shadows,
    value: state.shadows,
  });
  widgets.push({
    id: 'exit',
    kind: 'button',
    rect: {x: PAD * 4 + buttonW * 3, y: buttonY, w: buttonW, h: BUTTON_H},
    text: labels.exit,
    tone: 'alarm',
  });
  return widgets;
}

export function twinPanelCommand(widget: PanelWidget): TwinPanelCommand | null {
  if (widget.id === 'exit') {
    return {type: 'exit'};
  }
  if (widget.id === 'smooth') {
    return {type: 'toggleSmooth'};
  }
  if (widget.id === 'follow') {
    return widget.enabled === false ? null : {type: 'toggleFollow'};
  }
  if (widget.id === 'shadows') {
    return {type: 'toggleShadows'};
  }
  if (widget.id === 'eyeUp' || widget.id === 'eyeDown') {
    return {type: 'nudgeEye', dir: widget.id === 'eyeUp' ? 1 : -1};
  }
  if (widget.id.startsWith(ALARM_PREFIX)) {
    return {type: 'pin', nodeId: widget.id.slice(ALARM_PREFIX.length)};
  }
  return null;
}

/** 손목 패널 머리줄에 쓰는 제공자 상태. three 없는 모듈에 두어 공개 선언이 three 의 타입을 끌어오지 않게 한다. */
export interface ImmersiveHud {
  mode: keyof TwinPanelLabels['modes'];
  status: keyof TwinPanelLabels['status'];
}
