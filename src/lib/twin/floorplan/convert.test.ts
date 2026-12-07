import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

import {describe, expect, it} from 'vitest';

import {parseDxf} from '@/lib/dxf';
import {
  DEFAULT_FLOORPLAN_OPTIONS,
  FloorplanTooLargeError,
  floorplanToNodes,
  guessLayerRoles,
  readFloorplan,
  type Floorplan,
  type Wall,
} from '@/lib/twin/floorplan';

const FIXTURE = readFileSync(
  resolve(__dirname, '../../dxf/__fixtures__/room.dxf'),
  'utf8'
);

function planOfFixture(): Floorplan {
  const document = parseDxf(FIXTURE);
  return readFloorplan(document, {
    unitScale: document.unitScale ?? 0.001,
    roles: guessLayerRoles(document.layers),
    defaultThickness: 0.15,
    includeSlab: true,
    includeColumns: true,
  });
}

function paramsOf(node: {source: unknown}): Record<string, unknown> {
  const source = node.source as {kind: string; params?: Record<string, unknown>};
  return source.params ?? {};
}

describe('readFloorplan — 픽스처 도면', () => {
  const plan = planOfFixture();

  // 도면은 벽을 두 줄로 그린다. 합치지 않으면 벽이 두 장씩 선다.
  it('이중선을 한 장으로 합치고 두께를 도면에서 가져온다', () => {
    const paired = plan.walls.filter(wall => Math.abs(wall.thickness - 0.15) < 0.01);

    // 세로 칸막이 + 가로 칸막이 = 두 벽(각각 이중선 한 쌍).
    expect(paired.length).toBeGreaterThanOrEqual(2);
    for (const wall of paired) {
      expect(wall.thickness).toBeCloseTo(0.15, 2);
    }
  });

  it('기둥 넷을 원형으로 읽는다', () => {
    expect(plan.columns.length).toBe(4);
    for (const column of plan.columns) {
      expect(column.profile).toBe('round');
      expect(column.size).toBeCloseTo(0.4, 2);
    }
  });

  it('외곽선에서 슬래브를 잡는다', () => {
    expect(plan.slab).toBeTruthy();
    expect(plan.slab?.length).toBeCloseTo(12, 1);
    expect(plan.slab?.width).toBeCloseTo(8, 1);
  });

  // 문 궤적(ARC)의 반지름이 문 폭이다. 벽에 붙으면 그 벽이 개구부를 받는다.
  it('문을 가까운 벽에 배정한다', () => {
    const withOpening = plan.walls.filter(wall => wall.opening);

    expect(withOpening.length).toBeGreaterThanOrEqual(1);
    for (const wall of withOpening) {
      expect(wall.opening?.kind).toBe('door');
      expect(wall.opening?.width).toBeCloseTo(0.9, 1);
    }
  });
});

describe('floorplanToNodes', () => {
  const plan = planOfFixture();

  it('벽·기둥·슬래브를 노드로 낸다', () => {
    const {nodes} = floorplanToNodes(plan, DEFAULT_FLOORPLAN_OPTIONS);
    const builders = nodes.map(node => (node.source as {builderId: string}).builderId);

    expect(builders.filter(id => id === 'interior-wall').length).toBe(
      plan.walls.length
    );
    expect(builders.filter(id => id === 'structural-column').length).toBe(4);
    expect(builders.filter(id => id === 'floor-slab').length).toBe(1);
  });

  // DXF 는 위에서 내려다본 XY 이고 three 는 Y-up 이다. (x, y) → (x, 0, -y) 로
  // 보내야 위에서 본 방향이 도면과 같다. 이 변환은 여기 한 곳에만 있다.
  it('도면 Y 를 three 의 -Z 로 보낸다', () => {
    const one: Floorplan = {
      walls: [{a: [0, 0], b: [4, 0], thickness: 0.2} satisfies Wall],
      columns: [],
      slab: null,
      unassigned: [],
    };
    const {nodes} = floorplanToNodes(one, {
      ...DEFAULT_FLOORPLAN_OPTIONS,
      origin: 'dxf',
    });

    expect(nodes[0].position).toEqual([2, 0, -0]);

    const northward: Floorplan = {
      ...one,
      walls: [{a: [0, 0], b: [0, 4], thickness: 0.2}],
    };
    const {nodes: turned} = floorplanToNodes(northward, {
      ...DEFAULT_FLOORPLAN_OPTIONS,
      origin: 'dxf',
    });

    // 도면에서 +Y(위쪽)로 뻗은 벽은 씬에서 -Z 로 뻗는다 → yaw -90°.
    expect(turned[0].position).toEqual([0, 0, -2]);
    expect(turned[0].rotation[1]).toBeCloseTo(-90, 3);
  });

  it('origin=center 는 발자국 중심을 원점으로 옮긴다', () => {
    const offset: Floorplan = {
      walls: [
        {a: [1000, 2000], b: [1010, 2000], thickness: 0.2},
        {a: [1000, 2010], b: [1010, 2010], thickness: 0.2},
      ],
      columns: [],
      slab: null,
      unassigned: [],
    };

    const {nodes} = floorplanToNodes(offset, {
      ...DEFAULT_FLOORPLAN_OPTIONS,
      origin: 'center',
    });

    for (const node of nodes) {
      expect(Math.abs(node.position[0])).toBeLessThan(20);
      expect(Math.abs(node.position[2])).toBeLessThan(20);
    }
  });

  it('슬래브가 있으면 벽이 그 위에 선다', () => {
    const {nodes} = floorplanToNodes(plan, DEFAULT_FLOORPLAN_OPTIONS);
    const wall = nodes.find(
      node => (node.source as {builderId: string}).builderId === 'interior-wall'
    );
    const slab = nodes.find(
      node => (node.source as {builderId: string}).builderId === 'floor-slab'
    );

    expect(slab?.position[1]).toBe(0);
    expect(wall?.position[1]).toBeCloseTo(0.1, 3);
  });

  it('개구부가 빌더 파라미터로 옮겨진다', () => {
    const one: Floorplan = {
      walls: [
        {
          a: [0, 0],
          b: [4, 0],
          thickness: 0.2,
          opening: {kind: 'door', offset: 1.5, width: 0.9},
        },
      ],
      columns: [],
      slab: null,
      unassigned: [],
    };
    const {nodes} = floorplanToNodes(one, DEFAULT_FLOORPLAN_OPTIONS);

    expect(paramsOf(nodes[0])).toMatchObject({
      opening: 'door',
      openingOffset: 1.5,
      openingWidth: 0.9,
      openingHeight: 2.1,
    });
  });

  it('창은 창 높이로 들어간다', () => {
    const one: Floorplan = {
      walls: [
        {
          a: [0, 0],
          b: [4, 0],
          thickness: 0.2,
          opening: {kind: 'window', offset: 2, width: 1.6},
        },
      ],
      columns: [],
      slab: null,
      unassigned: [],
    };
    const {nodes} = floorplanToNodes(one, DEFAULT_FLOORPLAN_OPTIONS);

    expect(paramsOf(nodes[0])).toMatchObject({opening: 'window', openingHeight: 1.2});
  });

  // 문서 상한(4 MiB)과 드로우콜 예산의 교집합. 넘으면 열리지 않는 씬이 된다.
  it('노드가 상한을 넘으면 거부한다', () => {
    const many: Floorplan = {
      walls: Array.from({length: 3100}, (_, i) => ({
        a: [i, 0] as const,
        b: [i + 0.5, 0] as const,
        thickness: 0.2,
      })),
      columns: [],
      slab: null,
      unassigned: [],
    };

    expect(() => floorplanToNodes(many, DEFAULT_FLOORPLAN_OPTIONS)).toThrow(
      FloorplanTooLargeError
    );
  });

  it('많으면 경고하고, 못 배정한 개구부도 알린다', () => {
    const many: Floorplan = {
      walls: Array.from({length: 900}, (_, i) => ({
        a: [i, 0] as const,
        b: [i + 0.5, 0] as const,
        thickness: 0.2,
      })),
      columns: [],
      slab: null,
      unassigned: [{kind: 'door', center: [0, 0], width: 0.9}],
    };

    const {warnings} = floorplanToNodes(many, DEFAULT_FLOORPLAN_OPTIONS);

    expect(warnings).toContain('manyNodes');
    expect(warnings).toContain('unassignedOpenings');
  });

  it('벽이 하나도 없으면 알린다', () => {
    const empty: Floorplan = {walls: [], columns: [], slab: null, unassigned: []};

    expect(floorplanToNodes(empty, DEFAULT_FLOORPLAN_OPTIONS).warnings).toContain(
      'noWalls'
    );
  });
});
