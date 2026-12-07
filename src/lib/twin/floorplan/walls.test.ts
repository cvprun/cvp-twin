import {describe, expect, it} from 'vitest';

import type {DxfEntity} from '@/lib/dxf';
import {
  assignOpenings,
  extractColumns,
  extractOpenings,
  length,
  pairDoubleLines,
  slabFromOutline,
  type LayerRoles,
  type Opening,
  type Segment,
  type Wall,
} from '@/lib/twin/floorplan';

const ROLES: LayerRoles = {
  WALL: 'wall',
  DOOR: 'door',
  GLAZ: 'window',
  COLS: 'column',
  OUTLINE: 'outline',
};

function seg(a: [number, number], b: [number, number], layer = 'WALL'): Segment {
  return {a, b, layer};
}

describe('pairDoubleLines', () => {
  // 건축 도면은 벽을 두 줄로 그린다. 합치지 않으면 벽이 두 장씩 서고 두께를 잃는다.
  it('평행한 두 줄을 중심선 하나와 두께로 접는다', () => {
    const walls = pairDoubleLines([seg([0, 0], [6, 0]), seg([0, 0.2], [6, 0.2])]);

    expect(walls.length).toBe(1);
    expect(walls[0].thickness).toBeCloseTo(0.2, 3);
    expect(walls[0].a[1]).toBeCloseTo(0.1, 3);
    expect(length(walls[0].a, walls[0].b)).toBeCloseTo(6, 3);
  });

  it('세로 벽도 같은 결과를 낸다', () => {
    const walls = pairDoubleLines([seg([0, 0], [0, 5]), seg([0.15, 0], [0.15, 5])]);

    expect(walls.length).toBe(1);
    expect(walls[0].thickness).toBeCloseTo(0.15, 3);
    expect(walls[0].a[0]).toBeCloseTo(0.075, 3);
  });

  // 겹치는 구간만 벽이다 — 한쪽이 길게 뻗어 있으면 그 꼬리는 모서리에서
  // 이어지는 다른 벽의 것이다.
  it('겹치는 구간만 벽으로 남긴다', () => {
    const walls = pairDoubleLines([seg([0, 0], [10, 0]), seg([2, 0.2], [8, 0.2])]);

    expect(walls.length).toBe(1);
    expect(length(walls[0].a, walls[0].b)).toBeCloseTo(6, 3);
    expect(walls[0].a[0]).toBeCloseTo(2, 3);
  });

  it('짝을 못 찾으면 기본 두께로 홀로 선다', () => {
    const walls = pairDoubleLines([seg([0, 0], [4, 0])]);

    expect(walls.length).toBe(1);
    expect(walls[0].thickness).toBeCloseTo(0.15, 3);
  });

  it('너무 멀거나 가까우면 짝이 아니다', () => {
    expect(pairDoubleLines([seg([0, 0], [6, 0]), seg([0, 2], [6, 2])]).length).toBe(2);
    expect(
      pairDoubleLines([seg([0, 0], [6, 0]), seg([0, 0.01], [6, 0.01])]).length
    ).toBe(2);
  });

  it('겹치지 않고 나란한 두 벽은 각각 선다', () => {
    const walls = pairDoubleLines([seg([0, 0], [3, 0]), seg([5, 0.2], [8, 0.2])]);

    expect(walls.length).toBe(2);
  });

  // 벽 세 줄(단열재 표기 등)에서 바깥 둘이 엮이면 두께가 두 배가 된다.
  it('세 줄이면 가장 가까운 쌍을 고른다', () => {
    const walls = pairDoubleLines([
      seg([0, 0], [6, 0]),
      seg([0, 0.1], [6, 0.1]),
      seg([0, 0.5], [6, 0.5]),
    ]);

    const paired = walls.find(wall => Math.abs(wall.thickness - 0.1) < 0.01);
    expect(paired).toBeTruthy();
  });

  it('직각으로 만나는 두 벽은 짝이 아니다', () => {
    expect(pairDoubleLines([seg([0, 0], [6, 0]), seg([0, 0], [0, 6])]).length).toBe(2);
  });
});

describe('extractOpenings', () => {
  it('문 궤적의 반지름이 문 폭이다', () => {
    const arc: DxfEntity = {
      type: 'arc',
      layer: 'DOOR',
      center: [1000, 2000],
      radius: 900,
      startDeg: 0,
      endDeg: 90,
    };

    const [opening] = extractOpenings([arc], ROLES, 0.001);

    expect(opening.kind).toBe('door');
    expect(opening.width).toBeCloseTo(0.9, 3);
    expect(opening.center).toEqual([1, 2]);
  });

  it('창 이중선의 길이가 창 폭이다', () => {
    const [opening] = extractOpenings(
      [{type: 'line', layer: 'GLAZ', a: [0, 0], b: [1800, 0]}],
      ROLES,
      0.001
    );

    expect(opening.kind).toBe('window');
    expect(opening.width).toBeCloseTo(1.8, 3);
  });

  // 문·창 블록이 레이어 0 에 심긴 도면이 흔하다. 레이어만 보면 문이 하나도 안 잡힌다.
  it('레이어가 아니라 블록 이름으로도 알아본다', () => {
    const parts: DxfEntity[] = [
      {type: 'line', layer: '0', block: 'DOOR-900', a: [0, 0], b: [900, 0]},
      {
        type: 'arc',
        layer: '0',
        block: 'DOOR-900',
        center: [0, 0],
        radius: 900,
        startDeg: 0,
        endDeg: 90,
      },
    ];

    const openings = extractOpenings(parts, {}, 0.001);

    // 블록 하나가 엔티티 여럿이라 개구부는 하나여야 한다.
    expect(openings.length).toBe(1);
    expect(openings[0].kind).toBe('door');
  });

  it('아주 좁은 것은 개구부가 아니다', () => {
    expect(
      extractOpenings(
        [{type: 'line', layer: 'DOOR', a: [0, 0], b: [100, 0]}],
        ROLES,
        0.001
      )
    ).toEqual([]);
  });
});

describe('assignOpenings', () => {
  const wall = (a: [number, number], b: [number, number]): Wall => ({
    a,
    b,
    thickness: 0.2,
  });
  const door = (center: [number, number], width = 0.9): Opening => ({
    kind: 'door',
    center,
    width,
  });

  it('가장 가까운 벽에 붙인다', () => {
    const {walls, unassigned} = assignOpenings(
      [wall([0, 0], [6, 0]), wall([0, 5], [6, 5])],
      [door([2, 0.05])]
    );

    expect(unassigned).toEqual([]);
    expect(walls[0].opening?.offset).toBeCloseTo(2, 2);
    expect(walls[1].opening).toBeUndefined();
  });

  // 벽 하나가 개구부를 하나만 받는 것이 빌더의 계약이다.
  it('벽 하나에 둘이 붙으면 벽을 나눈다', () => {
    const {walls} = assignOpenings(
      [wall([0, 0], [10, 0])],
      [door([2, 0]), door([7, 0])]
    );

    expect(walls.length).toBe(2);
    expect(walls.every(item => item.opening)).toBe(true);
    // 나눈 자리는 두 개구부의 중점(4.5)이다.
    expect(length(walls[0].a, walls[0].b)).toBeCloseTo(4.5, 2);
  });

  // 버리지 않고 돌려줘야 사용자가 레이어 매핑이 틀렸는지 판단할 수 있다.
  it('멀리 있는 개구부는 배정하지 않고 알린다', () => {
    const {walls, unassigned} = assignOpenings([wall([0, 0], [6, 0])], [door([3, 5])]);

    expect(walls[0].opening).toBeUndefined();
    expect(unassigned.length).toBe(1);
  });

  it('벽 연장선 위의 개구부는 그 벽의 것이 아니다', () => {
    const {unassigned} = assignOpenings([wall([0, 0], [6, 0])], [door([20, 0])]);

    expect(unassigned.length).toBe(1);
  });

  it('개구부가 벽보다 넓으면 벽 안으로 줄인다', () => {
    const {walls} = assignOpenings([wall([0, 0], [1, 0])], [door([0.5, 0], 5)]);

    expect(walls[0].opening?.width).toBeLessThanOrEqual(0.9);
  });
});

describe('extractColumns · slabFromOutline', () => {
  it('원과 작은 닫힌 폴리라인을 기둥으로 읽는다', () => {
    const entities: DxfEntity[] = [
      {type: 'circle', layer: 'COLS', center: [1000, 1000], radius: 200},
      {
        type: 'polyline',
        layer: 'COLS',
        closed: true,
        points: [
          [0, 0],
          [400, 0],
          [400, 400],
          [0, 400],
        ],
      },
    ];

    const columns = extractColumns(entities, ROLES, 0.001);

    expect(columns.map(column => column.profile)).toEqual(['round', 'square']);
    expect(columns[0].size).toBeCloseTo(0.4, 3);
  });

  // 기둥 레이어에는 코어·계단실 윤곽이 섞여 온다. 그것을 세우면 방 한가운데
  // 1.5 m 넘는 각기둥이 선다.
  it('큰 폴리곤은 기둥이 아니다', () => {
    const big: DxfEntity = {
      type: 'polyline',
      layer: 'COLS',
      closed: true,
      points: [
        [0, 0],
        [5000, 0],
        [5000, 5000],
        [0, 5000],
      ],
    };

    expect(extractColumns([big], ROLES, 0.001)).toEqual([]);
  });

  it('외곽선이 있으면 그 발자국이 슬래브다', () => {
    const outline: DxfEntity = {
      type: 'polyline',
      layer: 'OUTLINE',
      closed: true,
      points: [
        [0, 0],
        [12000, 0],
        [12000, 8000],
        [0, 8000],
      ],
    };

    const slab = slabFromOutline([outline], ROLES, [], 0.001);

    expect(slab?.length).toBeCloseTo(12, 3);
    expect(slab?.width).toBeCloseTo(8, 3);
    expect(slab?.center).toEqual([6, 4]);
  });

  // 벽만 서 있고 바닥이 없는 실내는 허공에 뜬 칸막이로 보인다.
  it('외곽선이 없으면 벽 발자국에 여유를 두른다', () => {
    const slab = slabFromOutline(
      [],
      ROLES,
      [{a: [0, 0], b: [10, 0], thickness: 0.2}],
      1
    );

    expect(slab?.length).toBeCloseTo(10.6, 3);
  });

  it('벽도 외곽선도 없으면 슬래브가 없다', () => {
    expect(slabFromOutline([], ROLES, [], 1)).toBeNull();
  });
});
