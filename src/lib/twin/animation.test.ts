import {describe, expect, it} from 'vitest';

import {
  PATROL_SPEED,
  advancePhase,
  animChannels,
  flowSpeed,
  hasTravelInput,
  paramOverrides,
  patrolDistance,
  patrolOffset,
  travelOffset,
} from '@/lib/twin/animation';
import {createTwinNode} from '@/lib/twin/document';
import type {ParamValues} from '@/lib/twin/parametric/types';

const robot = createTwinNode({
  kind: 'parametric',
  builderId: 'robot-arm',
  params: {},
});
const conveyor = createTwinNode({
  kind: 'parametric',
  builderId: 'conveyor-belt',
  params: {},
});
const agv = createTwinNode({kind: 'parametric', builderId: 'agv-cart', params: {}});
const pallet = createTwinNode({kind: 'parametric', builderId: 'pallet', params: {}});
const asset = createTwinNode({kind: 'asset', slug: 'kenney-press'});
const model = createTwinNode({
  kind: 'model',
  modelId: 'm1',
  key: 'Twin/models/abc/hall.glb',
});

describe('animChannels', () => {
  it('빌더가 선언한 채널을 그대로 돌려준다', () => {
    expect(animChannels(robot).map(channel => channel.name)).toEqual([
      'j1',
      'j2',
      'j3',
      'j4',
      'j5',
      'j6',
    ]);
  });

  // 프로젝트가 올린 GLB 는 빌더가 없다 — 채널을 물으면 빈 배열이어야 뷰어가
  // 그 노드를 정적 설비로 다룬다.
  it('정적 설비와 카탈로그 에셋·프로젝트 모델은 채널이 없다', () => {
    expect(animChannels(pallet)).toEqual([]);
    expect(animChannels(asset)).toEqual([]);
    expect(animChannels(model)).toEqual([]);
  });
});

describe('paramOverrides', () => {
  it('관절 채널 값이 같은 이름의 파라미터를 덮는다', () => {
    const overrides = paramOverrides(robot, [{slot: 'j2', value: -45}]);

    expect(overrides).toEqual({j2: -45});
  });

  // 생성 신호는 박자마다 잡음이 섞인 값을 낸다. 매번 팔 지오메트리를 다시
  // 만들면 프레임이 그 비용에 묶인다.
  it('관절각을 0.5도 단위로 접는다', () => {
    expect(paramOverrides(robot, [{slot: 'j2', value: -30.24}])).toEqual({j2: -30});
    expect(paramOverrides(robot, [{slot: 'j2', value: -30.4}])).toEqual({j2: -30.5});
  });

  // 실 로봇 궤적을 재생하는 빌더는 0.5° 가 끝점 1 cm 다. 채널이 자기 단위를 선언한다.
  it('채널이 선언한 양자화 단위가 전역값을 덮는다', () => {
    const kinematic = createTwinNode({
      kind: 'parametric',
      builderId: 'cobot-kinematic',
      params: {},
    });
    expect(paramOverrides(kinematic, [{slot: 'j2', value: -30.24}])).toEqual({
      j2: -30.2,
    });
    expect(paramOverrides(kinematic, [{slot: 'j2', value: -30.26}])).toEqual({
      j2: -30.3,
    });
  });

  // 범위를 넘긴 값을 그대로 넘기면 빌더가 잘라 내긴 하지만, 그러면 지오메트리
  // 서명이 매번 달라져 캐시가 무의미해진다.
  it('파라미터 범위 밖 값은 잘라 낸다', () => {
    expect(paramOverrides(robot, [{slot: 'j2', value: 999}])).toEqual({j2: 90});
  });

  it('값이 없는 채널은 덮지 않는다', () => {
    expect(paramOverrides(robot, [{slot: 'j2', value: null}])).toBeNull();
    expect(paramOverrides(robot, [])).toBeNull();
  });

  it('벨트 속도 같은 채널은 파라미터를 덮지 않는다', () => {
    expect(paramOverrides(conveyor, [{slot: 'speed', value: 1.2}])).toBeNull();
  });

  it('카탈로그 에셋에는 적용되지 않는다', () => {
    expect(paramOverrides(asset, [{slot: 'j1', value: 10}])).toBeNull();
  });
});

describe('flowSpeed', () => {
  it('범위가 없으면 값을 그대로 m/s 로 본다', () => {
    expect(flowSpeed([{slot: 'speed', value: 0.8}], conveyor)).toBeCloseTo(0.8);
  });

  // 아날로그 원시값(0..27648)을 그대로 m/s 로 읽으면 표시자가 한 프레임에
  // 씬을 가로지른다.
  it('게이지 범위가 있으면 정규화해서 최대 2 m/s 로 사상한다', () => {
    expect(
      flowSpeed([{slot: 'speed', value: 13824, min: 0, max: 27648}], conveyor)
    ).toBeCloseTo(1);
  });

  it('범위 없는 값도 상한을 넘지 않는다', () => {
    expect(flowSpeed([{slot: 'speed', value: 9999}], conveyor)).toBe(5);
  });

  it('벨트 채널이 없는 설비는 0 이다', () => {
    expect(flowSpeed([{slot: 'speed', value: 2}], pallet)).toBe(0);
  });

  it('불리언 on/off 도 속도로 읽는다', () => {
    expect(flowSpeed([{slot: 'speed', value: true}], conveyor)).toBe(1);
    expect(flowSpeed([{slot: 'speed', value: false}], conveyor)).toBe(0);
  });
});

describe('travelOffset', () => {
  it('진행도를 게이지 범위(미터)로 편다', () => {
    expect(travelOffset([{slot: 'position', value: 0.5, min: 0, max: 12}], agv)).toBe(
      6
    );
  });

  // 임의의 기본 거리를 정하면 AGV 가 저작자가 의도한 적 없는 곳까지 간다.
  it('범위가 없으면 움직이지 않는다', () => {
    expect(travelOffset([{slot: 'position', value: 0.5}], agv)).toBe(0);
  });

  it('진행도는 0..1 로 자른다', () => {
    expect(travelOffset([{slot: 'position', value: 3, min: 0, max: 10}], agv)).toBe(10);
    expect(travelOffset([{slot: 'position', value: -1, min: 0, max: 10}], agv)).toBe(0);
  });
});

describe('advancePhase', () => {
  it('속도와 간격으로 위상을 굴린다', () => {
    // 1 m/s · 간격 0.5 m · 0.1 s → 0.2 칸
    expect(advancePhase(0, 1, 0.5, 0.1)).toBeCloseTo(0.2);
  });

  it('한 바퀴를 넘으면 0..1 로 되돌아온다', () => {
    expect(advancePhase(0.9, 1, 0.5, 0.1)).toBeCloseTo(0.1);
  });

  // 탭이 숨어 있다 돌아오면 delta 가 몇 초씩 된다. 그대로 곱하면 표시자가
  // 순간이동한 것처럼 보인다.
  it('긴 delta 는 한 프레임 분량으로 자른다', () => {
    expect(advancePhase(0, 1, 1, 5)).toBeCloseTo(0.25);
  });

  it('멈춘 벨트는 위상이 그대로다', () => {
    expect(advancePhase(0.3, 0, 0.5, 1)).toBeCloseTo(0.3);
  });

  it('간격이 0 이면 아무것도 하지 않는다', () => {
    expect(advancePhase(0.3, 1, 0, 1)).toBe(0.3);
  });
});

describe('순찰', () => {
  const agv = createTwinNode({
    kind: 'parametric',
    builderId: 'agv-cart',
    params: {patrol: true, patrolDistance: 10},
  });

  it('순찰이 꺼져 있으면 거리가 없다', () => {
    const idle = createTwinNode({
      kind: 'parametric',
      builderId: 'agv-cart',
      params: {patrol: false, patrolDistance: 10},
    });
    expect(patrolDistance(idle)).toBeNull();
  });

  it('순찰을 켜면 저작한 거리를 돌려준다', () => {
    expect(patrolDistance(agv)).toBe(10);
  });

  // 임의의 기본 거리를 정하면 AGV 가 저작자가 의도한 적 없는 곳까지 간다.
  it('거리가 없거나 0 이면 움직이지 않는다', () => {
    const cases: ParamValues[] = [
      {patrol: true},
      {patrol: true, patrolDistance: 0},
      {patrol: true, patrolDistance: -3},
    ];
    for (const params of cases) {
      expect(
        patrolDistance(
          createTwinNode({kind: 'parametric', builderId: 'agv-cart', params})
        )
      ).toBeNull();
    }
  });

  // travel 채널이 없는 설비는 애초에 밀 방향이 없다.
  it('travel 채널이 없는 빌더는 순찰하지 않는다', () => {
    const press = createTwinNode({
      kind: 'parametric',
      builderId: 'press-machine',
      params: {patrol: true, patrolDistance: 10},
    });
    expect(patrolDistance(press)).toBeNull();
  });

  // 한 방향으로 계속 흐르면 AGV 가 순간이동으로 되돌아오고, 그건 순찰이 아니라 고장이다.
  it('0 에서 거리까지 갔다가 되돌아온다', () => {
    const distance = 10;
    const half = distance / PATROL_SPEED;

    expect(patrolOffset(distance, 0)).toBeCloseTo(0);
    expect(patrolOffset(distance, half / 2)).toBeCloseTo(distance / 2);
    expect(patrolOffset(distance, half)).toBeCloseTo(distance);
    expect(patrolOffset(distance, half * 1.5)).toBeCloseTo(distance / 2);
    expect(patrolOffset(distance, half * 2)).toBeCloseTo(0);
  });

  it('주기가 반복된다', () => {
    const distance = 6;
    const period = (distance / PATROL_SPEED) * 2;
    expect(patrolOffset(distance, 1)).toBeCloseTo(patrolOffset(distance, 1 + period));
  });

  it('거리가 0 이면 어디서든 제자리다', () => {
    expect(patrolOffset(0, 5)).toBe(0);
  });
});

describe('hasTravelInput', () => {
  const agv = createTwinNode({kind: 'parametric', builderId: 'agv-cart', params: {}});

  // 멈춰 선 AGV(값 0)와 아직 아무것도 물리지 않은 AGV 는 화면에서 다르게 굴어야 한다.
  it('값이 0 이어도 물린 것은 물린 것이다', () => {
    expect(hasTravelInput([{slot: 'position', value: 0, min: 0, max: 5}], agv)).toBe(
      true
    );
  });

  it('다른 슬롯만 물려 있으면 거짓이다', () => {
    expect(hasTravelInput([{slot: 'speed', value: 1}], agv)).toBe(false);
    expect(hasTravelInput([], agv)).toBe(false);
  });

  it('travel 채널이 없는 빌더는 언제나 거짓이다', () => {
    const press = createTwinNode({
      kind: 'parametric',
      builderId: 'press-machine',
      params: {},
    });
    expect(hasTravelInput([{slot: 'position', value: 1}], press)).toBe(false);
  });
});
