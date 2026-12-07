import {describe, expect, it} from 'vitest';

import type {DxfEntity, DxfLayer} from '@/lib/dxf';
import {
  extractSegments,
  guessLayerRoles,
  length,
  mergeCollinear,
  roleOf,
  type LayerRoles,
  type Segment,
} from '@/lib/twin/floorplan';

function layer(name: string, frozen = false): DxfLayer {
  return {name, color: 7, frozen};
}

const WALL_ONLY: LayerRoles = {WALL: 'wall'};

function line(a: [number, number], b: [number, number], name = 'WALL'): DxfEntity {
  return {type: 'line', layer: name, a, b};
}

describe('guessLayerRoles', () => {
  // 도면마다 레이어 이름이 제각각이다. 국내 도면은 한글로 온다.
  it.each([
    ['A-WALL', 'wall'],
    ['WALL-INT', 'wall'],
    ['벽체', 'wall'],
    ['A-DOOR', 'door'],
    ['문', 'door'],
    ['A-GLAZ', 'window'],
    ['창호', 'window'],
    ['A-COLS', 'column'],
    ['기둥', 'column'],
    ['A-OUTLINE', 'outline'],
    ['해치', 'ignore'],
  ])('%s → %s', (name, role) => {
    expect(guessLayerRoles([layer(name)])[name]).toBe(role);
  });

  // 창이 먼저 걸려야 한다 — 벽을 먼저 보면 이 이름이 벽이 된다.
  it('창-벽 복합 이름은 창이다', () => {
    expect(guessLayerRoles([layer('A-GLAZ-WALL')])['A-GLAZ-WALL']).toBe('window');
  });

  // 도면에서 숨겨 둔 것을 살려 내면 지운 줄 알았던 옛 배치가 벽으로 선다.
  it('frozen 레이어는 무조건 무시한다', () => {
    expect(guessLayerRoles([layer('A-WALL', true)])['A-WALL']).toBe('ignore');
  });

  it('매핑에 없는 레이어는 무시한다', () => {
    expect(roleOf({}, 'anything')).toBe('ignore');
  });
});

describe('extractSegments', () => {
  it('벽 레이어만, 미터로 꺼낸다', () => {
    const segments = extractSegments(
      [line([0, 0], [1000, 0]), line([0, 0], [1000, 0], 'NOTE')],
      WALL_ONLY,
      0.001
    );

    expect(segments.length).toBe(1);
    expect(length(segments[0].a, segments[0].b)).toBeCloseTo(1, 3);
  });

  it('닫힌 폴리라인은 마지막 변까지 편다', () => {
    const square: DxfEntity = {
      type: 'polyline',
      layer: 'WALL',
      closed: true,
      points: [
        [0, 0],
        [4, 0],
        [4, 3],
        [0, 3],
      ],
    };

    expect(extractSegments([square], WALL_ONLY, 1).length).toBe(4);
  });

  // 도면에는 정리 안 된 부스러기가 남아 있다. 그것들이 벽이 되면 트리가 지저분해진다.
  it('아주 짧은 조각은 버린다', () => {
    expect(extractSegments([line([0, 0], [0.01, 0])], WALL_ONLY, 1)).toEqual([]);
  });

  // 문 레이어의 호는 열림 궤적이라 벽이 아니다 — 벽으로 읽으면 문 자리마다
  // 사분원 칸막이가 선다.
  it('벽 레이어의 호만 현으로 바꾼다', () => {
    const arc: DxfEntity = {
      type: 'arc',
      layer: 'WALL',
      center: [0, 0],
      radius: 2,
      startDeg: 0,
      endDeg: 90,
    };
    const doorArc: DxfEntity = {...arc, layer: 'DOOR'};

    expect(extractSegments([arc], WALL_ONLY, 1).length).toBeGreaterThan(1);
    expect(extractSegments([doorArc], WALL_ONLY, 1)).toEqual([]);
  });
});

describe('mergeCollinear', () => {
  // 폴리라인을 정점 쌍으로 펴면 직선 하나가 조각 여럿이 된다. 그대로 두면 벽
  // 노드가 그 수만큼 생겨 씬 트리를 읽을 수 없다.
  it('한 줄기로 이어지는 조각을 합친다', () => {
    const pieces: Segment[] = [
      {a: [0, 0], b: [1, 0], layer: 'WALL'},
      {a: [1, 0], b: [2, 0], layer: 'WALL'},
      {a: [2, 0], b: [3, 0], layer: 'WALL'},
    ];

    const merged = mergeCollinear(pieces);

    expect(merged.length).toBe(1);
    expect(length(merged[0].a, merged[0].b)).toBeCloseTo(3, 3);
  });

  it('꺾이는 곳에서는 나눈다', () => {
    const corner: Segment[] = [
      {a: [0, 0], b: [3, 0], layer: 'WALL'},
      {a: [3, 0], b: [3, 2], layer: 'WALL'},
    ];

    expect(mergeCollinear(corner).length).toBe(2);
  });

  it('떨어져 있으면 합치지 않는다', () => {
    const apart: Segment[] = [
      {a: [0, 0], b: [1, 0], layer: 'WALL'},
      {a: [2, 0], b: [3, 0], layer: 'WALL'},
    ];

    expect(mergeCollinear(apart).length).toBe(2);
  });

  it('뒤집힌 조각도 이어 붙인다', () => {
    const flipped: Segment[] = [
      {a: [0, 0], b: [1, 0], layer: 'WALL'},
      {a: [2, 0], b: [1, 0], layer: 'WALL'},
    ];

    const merged = mergeCollinear(flipped);

    expect(merged.length).toBe(1);
    expect(length(merged[0].a, merged[0].b)).toBeCloseTo(2, 3);
  });
});
