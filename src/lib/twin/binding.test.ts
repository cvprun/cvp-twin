import {describe, expect, it} from 'vitest';

import {
  defaultTarget,
  defaultValueTarget,
  evaluateBinding,
  isTargetComplete,
  parseDisplayRules,
  valueInputKind,
  worstStatus,
} from '@/lib/twin/binding';
import {TWIN_VALUE_INPUTS} from '@/types/twin';

describe('parseDisplayRules', () => {
  it('숫자·문자열 규칙을 그대로 통과시킨다', () => {
    expect(
      parseDisplayRules({warnAbove: 70, alarmAbove: 90, unit: '°C', precision: 1})
    ).toEqual({warnAbove: 70, alarmAbove: 90, unit: '°C', precision: 1});
  });

  // 규칙은 JSONB 한 칸에 살고 손으로 편집된다. 문자열 임계값을 통과시키면
  // 비교가 사전순으로 일어나 "9" 가 "80" 보다 크다고 판정된다.
  it('타입이 어긋난 값은 버린다', () => {
    expect(parseDisplayRules({warnAbove: '70', unit: 5} as never)).toEqual({});
  });

  it('알 수 없는 상태 이름은 버린다', () => {
    expect(
      parseDisplayRules({states: {'1': 'alarm', '2': 'explode'}} as never)
    ).toEqual({states: {'1': 'alarm'}});
  });

  it('규칙이 아예 없으면 빈 객체다', () => {
    expect(parseDisplayRules(undefined)).toEqual({});
    expect(parseDisplayRules([] as never)).toEqual({});
  });
});

describe('evaluateBinding', () => {
  it('값이 없으면 unknown 이다', () => {
    expect(evaluateBinding(null, {})).toMatchObject({status: 'unknown', label: '—'});
  });

  // 임계값이 하나도 없는데 초록으로 칠하면, 규칙을 안 적은 설비가 전부 정상으로 보인다.
  it('임계값이 없으면 정상이라고 말하지 않는다', () => {
    expect(evaluateBinding(42, {}).status).toBe('unknown');
  });

  it('상한 임계값으로 경고·알람을 가른다', () => {
    const rules = {warnAbove: 70, alarmAbove: 90};
    expect(evaluateBinding(50, rules).status).toBe('ok');
    expect(evaluateBinding(70, rules).status).toBe('warn');
    expect(evaluateBinding(95, rules).status).toBe('alarm');
  });

  // 현장 값의 절반은 "너무 낮으면 위험"이다(유량·재고). 상한만 두면 그 절반을
  // 부호를 뒤집어 적어야 하고, 화면의 숫자와 규칙의 숫자가 달라진다.
  it('하한 임계값도 같은 방식으로 동작한다', () => {
    const rules = {warnBelow: 20, alarmBelow: 5};
    expect(evaluateBinding(50, rules).status).toBe('ok');
    expect(evaluateBinding(20, rules).status).toBe('warn');
    expect(evaluateBinding(3, rules).status).toBe('alarm');
  });

  // 두 구간이 겹치게 적히는 것은 흔한 실수다. 그때 안전한 쪽으로 기울어야 한다.
  it('구간이 겹치면 알람이 이긴다', () => {
    expect(evaluateBinding(95, {warnAbove: 70, alarmAbove: 90}).status).toBe('alarm');
  });

  it('게이지를 0..1 로 정규화하고 범위를 넘으면 자른다', () => {
    const rules = {min: 0, max: 200};
    expect(evaluateBinding(100, rules).gauge).toBeCloseTo(0.5);
    expect(evaluateBinding(400, rules).gauge).toBe(1);
    expect(evaluateBinding(-10, rules).gauge).toBe(0);
  });

  it('범위가 없으면 게이지를 그리지 않는다', () => {
    expect(evaluateBinding(100, {}).gauge).toBeNull();
    expect(evaluateBinding(100, {min: 5, max: 5}).gauge).toBeNull();
  });

  it('단위와 자릿수를 라벨에 반영한다', () => {
    expect(evaluateBinding(72.345, {unit: '°C', precision: 1}).label).toBe('72.3 °C');
  });

  it('불리언은 ON/OFF 로 읽고 alarmWhenTruthy 를 따른다', () => {
    expect(evaluateBinding(true, {alarmWhenTruthy: true})).toMatchObject({
      status: 'alarm',
      label: 'ON',
    });
    expect(evaluateBinding(false, {alarmWhenTruthy: true}).status).toBe('ok');
  });

  it('이산 상태 사상이 임계값보다 먼저 적용된다', () => {
    const rules = {states: {'2': 'alarm' as const}, warnAbove: 1};
    expect(evaluateBinding(2, rules).status).toBe('alarm');
  });
});

describe('worstStatus', () => {
  it('알람 하나가 있으면 알람이다', () => {
    expect(worstStatus(['ok', 'warn', 'alarm'])).toBe('alarm');
  });

  it('전부 모르면 모른다', () => {
    expect(worstStatus(['unknown', 'unknown'])).toBe('unknown');
    expect(worstStatus([])).toBe('unknown');
  });
});

describe('isTargetComplete', () => {
  it('종류별 target 이 Worker 의 스키마를 통과해야 완성이다', () => {
    expect(isTargetComplete('value', {initial: 3})).toBe(true);
    expect(isTargetComplete('value', {initial: 1, input: {kind: 'toggle'}})).toBe(
      false
    );
    expect(isTargetComplete('value', {initial: 3, staleAfterSec: 0})).toBe(false);
    expect(
      isTargetComplete('screen_image', {
        imageId: 'b2222222-2222-2222-2222-222222222222',
      })
    ).toBe(true);
    expect(isTargetComplete('screen_image', {assetId: 'v1'})).toBe(false);
    expect(isTargetComplete('value', undefined)).toBe(false);
  });

  // 종류는 host 가 돌려준 바인딩의 글자다. 모르는 종류 · 프로토타입 키는 완성이 아니다(던지지 않는다).
  it.each(['toString', 'constructor', '__proto__', 'chart'])(
    '모르는 종류 %s 는 완성이 아니다',
    kind => {
      expect(isTargetComplete(kind as never, {initial: 3})).toBe(false);
    }
  );
});

describe('처음 target', () => {
  // 종류 · 입력 형태를 고른 즉시 저장할 수 있어야 한다 — 처음 것이 서버에서 거절되면 고르자마자 미완성이다.
  it('값 채널의 처음 target 은 서버 스키마를 통과한다', () => {
    expect(isTargetComplete('value', defaultTarget('value'))).toBe(true);
  });

  it.each(TWIN_VALUE_INPUTS)('값 %s 의 처음 값은 입력 형태와 맞는다', input => {
    const target = defaultValueTarget(input);
    expect(isTargetComplete('value', target)).toBe(true);
    expect(valueInputKind(target)).toBe(input);
  });

  it('입력 형태가 없으면 처음 값의 자료형으로 정한다', () => {
    expect(valueInputKind({initial: true})).toBe('toggle');
    expect(valueInputKind({initial: 3})).toBe('number');
    expect(valueInputKind({initial: 'run'})).toBe('text');
  });

  it('화면 이미지는 이미지를 고르기 전까지 미완성이다', () => {
    expect(isTargetComplete('screen_image', defaultTarget('screen_image'))).toBe(false);
  });

  it('고르기의 처음 값은 첫 선택지다', () => {
    expect(defaultValueTarget('select', ['idle', 'run'])).toEqual({
      initial: 'idle',
      input: {kind: 'select', options: ['idle', 'run']},
    });
  });
});
