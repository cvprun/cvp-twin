import type {DxfEntity, DxfPoint} from '@/lib/dxf';

import {roleOf} from '@/lib/twin/floorplan/layers';
import {length} from '@/lib/twin/floorplan/segments';

import type {LayerRoles, Opening, Wall} from '@/lib/twin/floorplan/types';

/** 벽면에서 이만큼 떨어진 개구부까지는 그 벽의 것으로 본다(meter). */
const SNAP_MARGIN = 0.3;

/** 개구부가 벽 끝에서 이만큼은 떨어져 있어야 벽 조각이 남는다(meter). */
const EDGE_MARGIN = 0.05;

/**
 * 블록 이름으로 개구부를 알아보는 표.
 *
 * 레이어가 아니라 블록 이름을 보는 이유: 문·창 블록이 레이어 `0` 에 심긴 도면이
 * 흔하다. 그때 레이어 매핑만으로는 문이 하나도 잡히지 않는다.
 */
const BLOCK_DOOR = /door|문/i;
const BLOCK_WINDOW = /wind|glaz|창/i;

/**
 * 도면에서 개구부 후보를 꺼낸다.
 *
 * 폭을 재는 법이 엔티티마다 다르다 — 문은 열림 궤적(ARC)의 **반지름**이 곧 문
 * 폭이고(90° 로 그리는 것이 관례다), 선분은 길이가, 원은 지름이, 블록은 그
 * 엔티티들의 발자국이 폭이다.
 */
export function extractOpenings(
  entities: readonly DxfEntity[],
  roles: LayerRoles,
  unitScale: number
): Opening[] {
  const out: Opening[] = [];
  /**
   * 블록에서 온 엔티티. 문 한 짝이 선·호 여럿이라 하나로 묶어야 개구부 하나가
   * 된다. 파서는 블록 **이름**만 남기고 인스턴스를 구분하지 않으므로, 같은
   * 이름 안에서 발자국이 겹치는 것끼리 묶는다 — 같은 문의 부품은 경첩을
   * 공유해 반드시 겹치고, 다른 자리에 심긴 같은 블록은 떨어져 있다.
   */
  const blockParts = new Map<
    string,
    {kind: 'door' | 'window'; clusters: {box: Box; points: DxfPoint[]}[]}
  >();

  const kindOf = (entity: DxfEntity): 'door' | 'window' | null => {
    if (entity.block) {
      if (BLOCK_DOOR.test(entity.block)) {
        return 'door';
      }
      if (BLOCK_WINDOW.test(entity.block)) {
        return 'window';
      }
    }
    const role = roleOf(roles, entity.layer);
    return role === 'door' || role === 'window' ? role : null;
  };

  for (const entity of entities) {
    const kind = kindOf(entity);
    if (!kind) {
      continue;
    }

    if (entity.block) {
      const points = pointsOf(entity);
      const box = boxOf(points);
      const bucket = blockParts.get(entity.block) ?? {kind, clusters: []};
      // 겹치는 무리를 찾아 합친다. 여럿에 걸치면 그 무리들도 하나로 접는다 —
      // 부품이 도착하는 순서에 결과가 달라지면 안 된다.
      const touching = bucket.clusters.filter(cluster => overlaps(cluster.box, box));
      const merged = {box, points: [...points]};
      for (const cluster of touching) {
        merged.box = union(merged.box, cluster.box);
        merged.points.push(...cluster.points);
      }
      bucket.clusters = bucket.clusters
        .filter(cluster => !touching.includes(cluster))
        .concat(merged);
      blockParts.set(entity.block, bucket);
      continue;
    }

    if (entity.type === 'arc') {
      out.push({
        kind,
        center: scale(entity.center, unitScale),
        // 열림 궤적의 반지름이 문 폭이다.
        width: entity.radius * unitScale,
      });
    } else if (entity.type === 'circle') {
      out.push({
        kind,
        center: scale(entity.center, unitScale),
        width: entity.radius * 2 * unitScale,
      });
    } else if (entity.type === 'line') {
      out.push({
        kind,
        center: scale(midpoint(entity.a, entity.b), unitScale),
        width: length(entity.a, entity.b) * unitScale,
      });
    } else if (entity.type === 'polyline' && entity.points.length >= 2) {
      const box = bounds(entity.points);
      out.push({
        kind,
        center: scale(box.center, unitScale),
        width: Math.max(box.width, box.height) * unitScale,
      });
    }
  }

  for (const bucket of blockParts.values()) {
    for (const cluster of bucket.clusters) {
      const box = bounds(cluster.points);
      out.push({
        kind: bucket.kind,
        center: scale(box.center, unitScale),
        width: Math.max(box.width, box.height) * unitScale,
      });
    }
  }

  return out.filter(opening => opening.width > 0.2);
}

interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function boxOf(points: readonly DxfPoint[]): Box {
  const box = bounds(points);
  return {
    minX: box.center[0] - box.width / 2,
    minY: box.center[1] - box.height / 2,
    maxX: box.center[0] + box.width / 2,
    maxY: box.center[1] + box.height / 2,
  };
}

/** 스치기만 해도 같은 부품으로 본다 — 문짝과 궤적은 경첩에서 한 점만 만난다. */
function overlaps(a: Box, b: Box): boolean {
  return a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY;
}

function union(a: Box, b: Box): Box {
  return {
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  };
}

function pointsOf(entity: DxfEntity): DxfPoint[] {
  switch (entity.type) {
    case 'line':
      return [entity.a, entity.b];
    case 'polyline':
      return entity.points;
    case 'arc':
    case 'circle':
      return [
        [entity.center[0] - entity.radius, entity.center[1] - entity.radius],
        [entity.center[0] + entity.radius, entity.center[1] + entity.radius],
      ];
  }
}

function scale(point: DxfPoint, factor: number): DxfPoint {
  return [point[0] * factor, point[1] * factor];
}

function midpoint(a: DxfPoint, b: DxfPoint): DxfPoint {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

function bounds(points: readonly DxfPoint[]) {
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
  return {
    center: [(minX + maxX) / 2, (minY + maxY) / 2] as DxfPoint,
    width: maxX - minX,
    height: maxY - minY,
  };
}

/** 점에서 선분까지의 수직 거리와, 선분 위 투영 위치(0..길이). */
function projectOnWall(wall: Wall, point: DxfPoint) {
  const dx = wall.b[0] - wall.a[0];
  const dy = wall.b[1] - wall.a[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) {
    return {distance: Infinity, offset: 0, length: 0};
  }
  const ux = dx / len;
  const uy = dy / len;
  const vx = point[0] - wall.a[0];
  const vy = point[1] - wall.a[1];
  const offset = vx * ux + vy * uy;
  const perpendicular = Math.abs(vx * -uy + vy * ux);
  // 선분 밖으로 나간 만큼도 거리로 친다 — 벽 연장선 위의 문은 이 벽의 것이 아니다.
  const beyond = offset < 0 ? -offset : offset > len ? offset - len : 0;
  return {
    distance: Math.hypot(perpendicular, beyond),
    offset,
    length: len,
  };
}

/**
 * 개구부를 가장 가까운 벽에 배정한다.
 *
 * 벽 하나가 개구부를 하나만 받는 것은 `interior-wall` 빌더의 계약이다. 그래서
 * 둘 이상이 붙는 벽은 **개구부 사이 중점에서 나눈다** — 세그먼트 결정의 자연스러운
 * 귀결이고, 노드가 몇 개 늘 뿐이다.
 *
 * 배정하지 못한 것은 버리지 않고 돌려준다. 미리보기가 빨간 점으로 찍어 주면
 * 사용자가 레이어 매핑이 틀렸는지, 도면이 그런지 판단할 수 있다.
 */
export function assignOpenings(
  walls: readonly Wall[],
  openings: readonly Opening[]
): {walls: Wall[]; unassigned: Opening[]} {
  const buckets = walls.map(() => [] as {opening: Opening; offset: number}[]);
  const unassigned: Opening[] = [];

  for (const opening of openings) {
    let bestIndex = -1;
    let bestDistance = Infinity;
    let bestOffset = 0;

    walls.forEach((wall, index) => {
      const {distance, offset} = projectOnWall(wall, opening.center);
      const limit = wall.thickness / 2 + SNAP_MARGIN;
      if (distance <= limit && distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
        bestOffset = offset;
      }
    });

    if (bestIndex < 0) {
      unassigned.push(opening);
      continue;
    }
    buckets[bestIndex].push({opening, offset: bestOffset});
  }

  const out: Wall[] = [];
  walls.forEach((wall, index) => {
    const items = buckets[index].sort((a, b) => a.offset - b.offset);
    if (items.length === 0) {
      out.push(wall);
      return;
    }

    // 개구부 사이 중점에서 벽을 자른다. 조각마다 개구부가 정확히 하나다.
    const total = length(wall.a, wall.b);
    const cuts: number[] = [0];
    for (let i = 1; i < items.length; i++) {
      cuts.push((items[i - 1].offset + items[i].offset) / 2);
    }
    cuts.push(total);

    for (let i = 0; i < items.length; i++) {
      const from = cuts[i];
      const to = cuts[i + 1];
      const span = to - from;
      if (span < 0.1) {
        // 조각이 너무 짧으면 개구부를 못 담는다. 그 개구부는 못 배정한 것으로 남긴다.
        unassigned.push(items[i].opening);
        continue;
      }
      const piece = slice(wall, from, to, total);
      const width = Math.min(items[i].opening.width, Math.max(0, span - 0.1));
      if (width < 0.2) {
        unassigned.push(items[i].opening);
        out.push(piece);
        continue;
      }
      const local = clamp(
        items[i].offset - from,
        width / 2 + EDGE_MARGIN,
        Math.max(width / 2 + EDGE_MARGIN, span - width / 2 - EDGE_MARGIN)
      );
      out.push({
        ...piece,
        opening: {kind: items[i].opening.kind, offset: local, width},
      });
    }
  });

  return {walls: out, unassigned};
}

function slice(wall: Wall, from: number, to: number, total: number): Wall {
  const ux = (wall.b[0] - wall.a[0]) / total;
  const uy = (wall.b[1] - wall.a[1]) / total;
  return {
    a: [wall.a[0] + ux * from, wall.a[1] + uy * from],
    b: [wall.a[0] + ux * to, wall.a[1] + uy * to],
    thickness: wall.thickness,
  };
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high);
}
