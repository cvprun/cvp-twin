/**
 * 저장된 바인딩의 견본. host 의 `useScene` 이 주는 `bindings` 의 꼴을 손으로 적었다.
 */
import type {TwinBinding} from '@/types/twin';

type ValueBinding = Extract<TwinBinding, {kind: 'value'}>;
type ScreenImageBinding = Extract<TwinBinding, {kind: 'screen_image'}>;

export const IMAGE_ID = '5c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f';

export const TEMPERATURE: ValueBinding = {
  id: 'b-temp',
  nodeId: 'node_oven0001',
  slot: 'temp',
  kind: 'value',
  key: 'oven-1.temp',
  target: {
    initial: 80,
    input: {kind: 'number', min: 0, max: 300, step: 0.5},
    staleAfterSec: 5,
  },
  rules: {warnAbove: 180, alarmAbove: 220, min: 0, max: 300, unit: '°C', precision: 1},
};

export const DOOR: ValueBinding = {
  id: 'b-door',
  nodeId: 'node_oven0001',
  slot: 'door',
  kind: 'value',
  key: 'oven-1.door',
  target: {initial: false, input: {kind: 'toggle'}},
  rules: {alarmWhenTruthy: true},
};

export const MODE: ValueBinding = {
  id: 'b-mode',
  nodeId: 'node_conv0001',
  slot: 'mode',
  kind: 'value',
  key: 'line-1.mode',
  target: {
    initial: 'auto',
    input: {kind: 'select', options: ['auto', 'manual', 'stop']},
  },
  rules: {states: {auto: 'ok', manual: 'warn', stop: 'alarm'}},
};

export const SPEED: ValueBinding = {
  id: 'b-speed',
  nodeId: 'node_conv0001',
  slot: 'beltScroll',
  kind: 'value',
  key: 'line-1.speed',
  target: {initial: 0.5, staleAfterSec: 60},
  rules: {},
};

export const SCREEN: ScreenImageBinding = {
  id: 'b-screen',
  nodeId: 'node_panel001',
  slot: 'screen',
  kind: 'screen_image',
  target: {imageId: IMAGE_ID},
  rules: {},
};

export const STORED_BINDINGS: readonly TwinBinding[] = [
  TEMPERATURE,
  DOOR,
  MODE,
  SPEED,
  SCREEN,
];
