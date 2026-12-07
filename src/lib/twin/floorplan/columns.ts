import type {DxfEntity, DxfPoint} from '@/lib/dxf';

import {roleOf} from '@/lib/twin/floorplan/layers';

import type {Column, LayerRoles, Slab, Wall} from '@/lib/twin/floorplan/types';

/** 기둥으로 볼 최대 크기(meter). 이보다 크면 방 윤곽이지 기둥이 아니다. */
const MAX_COLUMN_SIZE = 1.5;

/** 기둥 폴리라인의 최대 정점 수. 사각·팔각까지가 기둥이다. */
const MAX_COLUMN_VERTICES = 9;

/** 외곽선이 없을 때 벽 발자국에 두르는 여유(meter). */
const SLAB_MARGIN = 0.3;

function boundsOf(points: readonly DxfPoint[]) {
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
  return {minX, minY, maxX, maxY};
}

/**
 * 기둥을 꺼낸다.
 *
 * 원은 그대로 원형 기둥이고, 작고 닫힌 폴리라인은 각형 기둥이다. 크기 상한을 둔
 * 이유는 기둥 레이어에 기둥 외의 것(코어·계단실 윤곽)이 섞여 오기 때문이다 —
 * 그것을 기둥으로 세우면 방 한가운데에 1.5 m 넘는 각기둥이 선다.
 */
export function extractColumns(
  entities: readonly DxfEntity[],
  roles: LayerRoles,
  unitScale: number
): Column[] {
  const out: Column[] = [];

  for (const entity of entities) {
    if (roleOf(roles, entity.layer) !== 'column') {
      continue;
    }

    if (entity.type === 'circle') {
      const size = entity.radius * 2 * unitScale;
      if (size > 0.05 && size <= MAX_COLUMN_SIZE) {
        out.push({
          center: [entity.center[0] * unitScale, entity.center[1] * unitScale],
          profile: 'round',
          size,
        });
      }
      continue;
    }

    if (
      entity.type === 'polyline' &&
      entity.closed &&
      entity.points.length <= MAX_COLUMN_VERTICES
    ) {
      const box = boundsOf(entity.points);
      const width = (box.maxX - box.minX) * unitScale;
      const depth = (box.maxY - box.minY) * unitScale;
      const size = Math.max(width, depth);
      if (size > 0.05 && size <= MAX_COLUMN_SIZE) {
        out.push({
          center: [
            ((box.minX + box.maxX) / 2) * unitScale,
            ((box.minY + box.maxY) / 2) * unitScale,
          ],
          profile: 'square',
          size,
        });
      }
    }
  }

  return out;
}

/**
 * 바닥 슬래브를 정한다.
 *
 * 외곽선 레이어의 폴리라인이 있으면 그 발자국이 방 크기다. 없으면 벽 전체를
 * 감싸고 여유를 둔다 — 벽만 서 있고 바닥이 없는 실내는 허공에 뜬 칸막이로 보인다.
 */
export function slabFromOutline(
  entities: readonly DxfEntity[],
  roles: LayerRoles,
  walls: readonly Wall[],
  unitScale: number
): Slab | null {
  const outlinePoints: DxfPoint[] = [];
  for (const entity of entities) {
    if (roleOf(roles, entity.layer) !== 'outline') {
      continue;
    }
    if (entity.type === 'polyline') {
      outlinePoints.push(...entity.points);
    } else if (entity.type === 'line') {
      outlinePoints.push(entity.a, entity.b);
    }
  }

  if (outlinePoints.length >= 2) {
    const box = boundsOf(outlinePoints);
    const length = (box.maxX - box.minX) * unitScale;
    const width = (box.maxY - box.minY) * unitScale;
    if (length > 0.5 && width > 0.5) {
      return {
        center: [
          ((box.minX + box.maxX) / 2) * unitScale,
          ((box.minY + box.maxY) / 2) * unitScale,
        ],
        length,
        width,
      };
    }
  }

  if (walls.length === 0) {
    return null;
  }
  // 벽은 이미 미터다 — 여기서 다시 곱하지 않는다.
  const box = boundsOf(walls.flatMap(wall => [wall.a, wall.b]));
  const length = box.maxX - box.minX + SLAB_MARGIN * 2;
  const width = box.maxY - box.minY + SLAB_MARGIN * 2;
  if (length <= 0.5 || width <= 0.5) {
    return null;
  }
  return {
    center: [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2],
    length,
    width,
  };
}
