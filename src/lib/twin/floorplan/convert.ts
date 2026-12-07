import type {DxfDocument, DxfPoint} from '@/lib/dxf';
import {createTwinNode, type TwinNode} from '@/lib/twin/document';

import {extractColumns, slabFromOutline} from '@/lib/twin/floorplan/columns';
import {guessLayerRoles} from '@/lib/twin/floorplan/layers';
import {assignOpenings, extractOpenings} from '@/lib/twin/floorplan/openings';
import {extractSegments, length, mergeCollinear} from '@/lib/twin/floorplan/segments';
import {DEFAULT_PAIR_OPTIONS, pairDoubleLines} from '@/lib/twin/floorplan/walls';

import type {Floorplan, LayerRoles} from '@/lib/twin/floorplan/types';

export interface FloorplanOptions {
  /** 도면 단위 → meter. `unitScale` 이 null 인 도면은 화면이 물어서 채운다. */
  unitScale: number;
  roles: LayerRoles;
  /** 벽 높이(meter). 도면에 없는 값이라 사용자가 정한다. */
  wallHeight: number;
  /** 짝을 못 찾은 벽의 두께(meter). */
  defaultThickness: number;
  /** `center` 면 도면 발자국의 중심을 원점으로 옮긴다. */
  origin: 'center' | 'dxf';
  includeSlab: boolean;
  includeColumns: boolean;
}

export const DEFAULT_FLOORPLAN_OPTIONS: Omit<FloorplanOptions, 'unitScale' | 'roles'> =
  {
    wallHeight: 3,
    defaultThickness: DEFAULT_PAIR_OPTIONS.defaultThickness,
    origin: 'center',
    includeSlab: true,
    includeColumns: true,
  };

/** 노드가 이보다 많으면 거부한다. 문서 상한(4 MiB)과 드로우콜 예산의 교집합이다. */
export const MAX_NODES = 3000;

/** 이보다 많으면 경고한다 — 열리기는 하되 편집이 무거워진다. */
export const WARN_NODES = 800;

export type FloorplanWarning = 'manyNodes' | 'unassignedOpenings' | 'noWalls';

export class FloorplanTooLargeError extends Error {
  constructor(readonly count: number) {
    super(`Floor plan yields ${count} nodes (max ${MAX_NODES})`);
    this.name = 'FloorplanTooLargeError';
  }
}

/**
 * 도면 한 장을 해석한다. 미리보기와 노드 변환이 **같은 결과**를 본다 —
 * 둘이 따로 계산하면 미리보기와 실제 배치가 어긋난다.
 */
export function readFloorplan(
  document: DxfDocument,
  options: Pick<
    FloorplanOptions,
    'unitScale' | 'roles' | 'defaultThickness' | 'includeSlab' | 'includeColumns'
  >
): Floorplan {
  const segments = mergeCollinear(
    extractSegments(document.entities, options.roles, options.unitScale)
  );
  const paired = pairDoubleLines(segments, {
    ...DEFAULT_PAIR_OPTIONS,
    defaultThickness: options.defaultThickness,
  });
  const openings = extractOpenings(document.entities, options.roles, options.unitScale);
  const {walls, unassigned} = assignOpenings(paired, openings);

  return {
    walls,
    columns: options.includeColumns
      ? extractColumns(document.entities, options.roles, options.unitScale)
      : [],
    slab: options.includeSlab
      ? slabFromOutline(document.entities, options.roles, walls, options.unitScale)
      : null,
    unassigned,
  };
}

/** 해석 결과의 발자국 중심. 원점 옵션이 `center` 일 때 이만큼 옮긴다. */
function centerOf(plan: Floorplan): DxfPoint {
  const points: DxfPoint[] = [];
  for (const wall of plan.walls) {
    points.push(wall.a, wall.b);
  }
  for (const column of plan.columns) {
    points.push(column.center);
  }
  if (plan.slab) {
    points.push(plan.slab.center);
  }
  if (points.length === 0) {
    return [0, 0];
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return [(minX + maxX) / 2, (minY + maxY) / 2];
}

const RAD2DEG = 180 / Math.PI;

/**
 * 해석 결과를 씬 노드로 옮긴다.
 *
 * **좌표계**: DXF 는 화면을 위에서 내려다본 XY 평면이고 three 는 Y-up 우수
 * 좌표계다. `(x, y)` → `(x, 0, -y)` 로 보내야 위에서 본 방향이 도면과 같다.
 * 이 변환은 **여기 한 곳**에만 있다 — 여러 곳에 흩어지면 어디서 뒤집혔는지
 * 되짚을 수 없다(그리기 도구는 처음부터 three 좌표라 변환이 없다).
 */
export function floorplanToNodes(
  plan: Floorplan,
  options: Pick<FloorplanOptions, 'wallHeight' | 'origin'>
): {nodes: TwinNode[]; warnings: FloorplanWarning[]} {
  const [cx, cy] = options.origin === 'center' ? centerOf(plan) : [0, 0];
  const nodes: TwinNode[] = [];
  const warnings: FloorplanWarning[] = [];

  const slabThickness = 0.1;
  // 슬래브를 놓으면 벽은 그 윗면에서 시작한다. 안 놓으면 바닥(y=0)이다.
  const baseY = plan.slab ? slabThickness : 0;

  if (plan.slab) {
    nodes.push(
      createTwinNode(
        {
          kind: 'parametric',
          builderId: 'floor-slab',
          params: {
            length: round(plan.slab.length),
            width: round(plan.slab.width),
            thickness: slabThickness,
          },
        },
        {
          name: 'Floor',
          position: [
            round(plan.slab.center[0] - cx),
            0,
            round(-(plan.slab.center[1] - cy)),
          ],
        }
      )
    );
  }

  plan.walls.forEach((wall, index) => {
    const span = length(wall.a, wall.b);
    if (span < 0.1) {
      return;
    }
    const midX = (wall.a[0] + wall.b[0]) / 2 - cx;
    const midY = (wall.a[1] + wall.b[1]) / 2 - cy;
    // 빌더는 로컬 +X 가 길이 방향이다. three 의 y 회전은 +Z 에서 +X 로 도는
    // 방향이 음수라, 도면 각도의 부호를 뒤집어야 벽이 같은 방향을 본다.
    const yaw = -Math.atan2(wall.b[1] - wall.a[1], wall.b[0] - wall.a[0]) * RAD2DEG;

    nodes.push(
      createTwinNode(
        {
          kind: 'parametric',
          builderId: 'interior-wall',
          params: {
            length: round(span),
            height: options.wallHeight,
            thickness: round(wall.thickness),
            opening: wall.opening?.kind ?? 'none',
            openingOffset: round(wall.opening?.offset ?? 0),
            openingWidth: round(wall.opening?.width ?? 0.9),
            openingHeight: wall.opening?.kind === 'window' ? 1.2 : 2.1,
            sillHeight: 0.9,
            finish: 'painted',
          },
        },
        {
          name: `Wall ${index + 1}`,
          position: [round(midX), baseY, round(-midY)],
          rotation: [0, round(yaw), 0],
        }
      )
    );
  });

  plan.columns.forEach((column, index) => {
    nodes.push(
      createTwinNode(
        {
          kind: 'parametric',
          builderId: 'structural-column',
          params: {
            height: options.wallHeight,
            profile: column.profile === 'round' ? 'round' : 'square',
            size: round(column.size),
          },
        },
        {
          name: `Column ${index + 1}`,
          position: [
            round(column.center[0] - cx),
            baseY,
            round(-(column.center[1] - cy)),
          ],
        }
      )
    );
  });

  if (nodes.length > MAX_NODES) {
    throw new FloorplanTooLargeError(nodes.length);
  }
  if (nodes.length > WARN_NODES) {
    warnings.push('manyNodes');
  }
  if (plan.unassigned.length > 0) {
    warnings.push('unassignedOpenings');
  }
  if (plan.walls.length === 0) {
    warnings.push('noWalls');
  }

  return {nodes, warnings};
}

/** 씬 문서에 밀리미터 이하의 소수가 쌓이면 읽을 수 없다. */
function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export {guessLayerRoles};
