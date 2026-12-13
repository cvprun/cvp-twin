import {describe, expect, it} from 'vitest';

import {createTwinNode, type TwinNode} from '@/lib/twin/document';
import {valueKey} from '@/lib/twin/provider';
import {
  STATUS_EMISSIVE,
  nodeAnimations,
  nodeReadings,
  statusEmissiveOf,
  valueEntriesOf,
} from '@/lib/twin/readings';
import type {TwinBindingInput} from '@/types/twin';

function node(id: string, builderId: string, name = id): TwinNode {
  return {
    ...createTwinNode({kind: 'parametric', builderId, params: {}}),
    id,
    name,
  };
}

function channel(
  nodeId: string,
  slot: string,
  rules: Record<string, unknown> = {}
): TwinBindingInput {
  return {
    nodeId,
    slot,
    kind: 'value',
    key: `${nodeId}.${slot}`,
    target: {initial: 0, input: {kind: 'number'}},
    rules,
  };
}

function screenImage(nodeId: string, slot = 'screen'): TwinBindingInput {
  return {
    nodeId,
    slot,
    kind: 'screen_image',
    target: {imageId: '00000000-0000-4000-8000-000000000001'},
    rules: {},
  };
}

const oven = node('oven-1', 'machine-cabinet', '오븐');

describe('nodeReadings', () => {
  it('바인딩마다 규칙을 적용한 읽기를 바인딩 순서대로 낸다', () => {
    const readings = nodeReadings(
      [oven],
      [channel('oven-1', 'temp', {warnAbove: 70}), channel('oven-1', 'pressure')],
      {[valueKey('oven-1', 'temp')]: 80}
    );
    expect(readings).toEqual([
      {nodeId: 'oven-1', nodeName: '오븐', slot: 'temp', status: 'warn', label: '80'},
      {
        nodeId: 'oven-1',
        nodeName: '오븐',
        slot: 'pressure',
        status: 'unknown',
        label: '—',
      },
    ]);
  });

  it('끊긴 채널은 마지막 값을 그리되 상태는 unknown 이고 stale 표지가 있다', () => {
    const bindings = [channel('oven-1', 'temp', {alarmAbove: 90})];
    const values = {[valueKey('oven-1', 'temp')]: 95};
    const stale = new Set([valueKey('oven-1', 'temp')]);

    expect(nodeReadings([oven], bindings, values, stale)).toEqual([
      {
        nodeId: 'oven-1',
        nodeName: '오븐',
        slot: 'temp',
        status: 'unknown',
        label: '95',
        stale: true,
      },
    ]);
    // 끊긴 키를 넘기지 않으면(되감기 · What-if) 같은 값이 알람이다.
    expect(nodeReadings([oven], bindings, values)[0]).not.toHaveProperty('stale');
    expect(nodeReadings([oven], bindings, values)[0]?.status).toBe('alarm');
  });

  it('화면 이미지 바인딩은 읽기에 없다', () => {
    const readings = nodeReadings(
      [oven],
      [screenImage('oven-1'), channel('oven-1', 'temp')],
      {}
    );
    expect(readings.map(reading => reading.slot)).toEqual(['temp']);
  });

  it('문서에 없는 노드는 이름 대신 노드 id 를 쓴다', () => {
    const readings = nodeReadings([], [channel('ghost', 'temp')], {});
    expect(readings[0]?.nodeName).toBe('ghost');
  });
});

describe('statusEmissiveOf', () => {
  it('노드 하나의 상태는 그 노드가 문 채널 중 가장 나쁜 것이다', () => {
    expect(
      statusEmissiveOf([
        {nodeId: 'oven-1', status: 'warn'},
        {nodeId: 'oven-1', status: 'alarm'},
        {nodeId: 'oven-1', status: 'ok'},
        {nodeId: 'fan-1', status: 'ok'},
        {nodeId: 'fan-1', status: 'warn'},
        {nodeId: 'tank-1', status: 'unknown'},
      ])
    ).toEqual({
      'oven-1': STATUS_EMISSIVE.alarm,
      'fan-1': STATUS_EMISSIVE.warn,
      'tank-1': 0,
    });
  });

  it('읽기가 없으면 빈 객체다', () => {
    expect(statusEmissiveOf([])).toEqual({});
  });

  it('상태색은 three 의 정수 hex 이고 unknown 은 발광 없음(0)이다', () => {
    expect(STATUS_EMISSIVE).toEqual({
      ok: 0x16a34a,
      warn: 0xf59e0b,
      alarm: 0xef4444,
      unknown: 0,
    });
  });
});

describe('nodeAnimations', () => {
  const gauge = {min: 0, max: 10};

  it('흐름 · 이동 · 파라미터를 노드마다 계산한다', () => {
    const animation = nodeAnimations(
      [
        node('belt-1', 'conveyor-belt'),
        node('agv-1', 'agv-cart'),
        node('arm-1', 'cobot-arm'),
      ],
      [
        channel('belt-1', 'speed', {min: 0, max: 100}),
        channel('agv-1', 'position', gauge),
        channel('arm-1', 'j1'),
      ],
      {
        [valueKey('belt-1', 'speed')]: 50,
        [valueKey('agv-1', 'position')]: 0.25,
        [valueKey('arm-1', 'j1')]: 45.3,
      }
    );
    expect(animation).toEqual({
      'belt-1': {flow: 1},
      'agv-1': {flow: 0, travel: 2.5},
      'arm-1': {params: {j1: 45.5}, flow: 0},
    });
  });

  it('travel 을 물린 노드는 값이 0 이어도 기록이 있다', () => {
    const animation = nodeAnimations(
      [node('agv-2', 'agv-cart')],
      [channel('agv-2', 'position', gauge)],
      {[valueKey('agv-2', 'position')]: 0}
    );
    expect(animation).toHaveProperty('agv-2');
    expect(animation['agv-2']).toEqual({flow: 0, travel: 0});
  });

  it('아무것도 물리지 않은 노드는 기록이 없다', () => {
    const animation = nodeAnimations(
      [node('agv-3', 'agv-cart'), node('belt-2', 'conveyor-belt')],
      [],
      {}
    );
    expect(animation).toEqual({});
  });

  it('물렸어도 움직일 것이 없는 노드는 기록이 없다', () => {
    const animation = nodeAnimations(
      [node('oven-1', 'machine-cabinet'), node('belt-3', 'conveyor-belt')],
      [channel('oven-1', 'temp'), channel('belt-3', 'speed', {min: 0, max: 100})],
      {[valueKey('oven-1', 'temp')]: 80}
    );
    // 벨트는 값이 없어 흐름이 0 이다.
    expect(animation).toEqual({});
  });
});

describe('valueEntriesOf', () => {
  it('값 바인딩만 바인딩 순서대로 싣고 노드 이름을 붙인다', () => {
    const temp = channel('oven-1', 'temp');
    const entries = valueEntriesOf(
      [oven],
      [screenImage('oven-1'), temp, channel('ghost', 'level')]
    );
    expect(entries).toEqual([
      {
        key: valueKey('oven-1', 'temp'),
        channel: 'oven-1.temp',
        nodeId: 'oven-1',
        nodeName: '오븐',
        slot: 'temp',
        target: temp.target,
      },
      {
        key: valueKey('ghost', 'level'),
        channel: 'ghost.level',
        nodeId: 'ghost',
        nodeName: 'ghost',
        slot: 'level',
        target: {initial: 0, input: {kind: 'number'}},
      },
    ]);
  });
});
