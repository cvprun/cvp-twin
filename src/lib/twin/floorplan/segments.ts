import type {DxfEntity, DxfPoint} from '@/lib/dxf';

import {roleOf} from '@/lib/twin/floorplan/layers';

import type {LayerRoles, Segment} from '@/lib/twin/floorplan/types';

/** 이보다 짧은 조각은 버린다(meter). 도면의 정리 안 된 부스러기다. */
const MIN_LENGTH = 0.05;

/** 이어 붙일 때 같은 방향으로 볼 최대 사잇각(도). */
const COLLINEAR_DEG = 1;

/** 이어 붙일 때 끝점이 붙어 있다고 볼 최대 거리(meter). */
const JOIN_GAP = 0.01;

export function length(a: DxfPoint, b: DxfPoint): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

/** 선분의 방향각(라디안). 뒤집힌 선분도 같은 값이 되게 π 로 접는다. */
export function headingOf(a: DxfPoint, b: DxfPoint): number {
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
  return angle < 0 ? angle + Math.PI : angle;
}

/**
 * 도면 엔티티에서 **벽 후보 선분**을 꺼낸다.
 *
 * 폴리라인은 이웃한 정점 쌍으로 편다. 호는 벽 레이어일 때만 현으로 바꾼다 —
 * 문 레이어의 호는 열림 궤적이라 벽이 아니고, 그것을 벽으로 읽으면 문 자리마다
 * 사분원 칸막이가 선다.
 *
 * `unitScale` 을 여기서 곱해 이후 계층은 전부 미터로 다룬다. 단위 환산이 여러
 * 곳에 흩어지면 어디서 1000배가 났는지 되짚을 수 없다.
 */
export function extractSegments(
  entities: readonly DxfEntity[],
  roles: LayerRoles,
  unitScale: number
): Segment[] {
  const out: Segment[] = [];

  const push = (a: DxfPoint, b: DxfPoint, layer: string) => {
    const scaled: [DxfPoint, DxfPoint] = [
      [a[0] * unitScale, a[1] * unitScale],
      [b[0] * unitScale, b[1] * unitScale],
    ];
    if (length(scaled[0], scaled[1]) >= MIN_LENGTH) {
      out.push({a: scaled[0], b: scaled[1], layer});
    }
  };

  for (const entity of entities) {
    const role = roleOf(roles, entity.layer);
    if (role !== 'wall') {
      continue;
    }

    if (entity.type === 'line') {
      push(entity.a, entity.b, entity.layer);
    } else if (entity.type === 'polyline') {
      for (let i = 1; i < entity.points.length; i++) {
        push(entity.points[i - 1], entity.points[i], entity.layer);
      }
      if (entity.closed && entity.points.length > 2) {
        push(entity.points[entity.points.length - 1], entity.points[0], entity.layer);
      }
    } else if (entity.type === 'arc') {
      // 곡선 벽. 파서가 bulge 는 이미 폈지만 ARC 엔티티는 그대로 온다.
      const start = (entity.startDeg * Math.PI) / 180;
      const end = (entity.endDeg * Math.PI) / 180;
      const sweep = end > start ? end - start : end + 2 * Math.PI - start;
      const steps = Math.max(1, Math.min(24, Math.ceil(sweep / (Math.PI / 12))));
      let previous: DxfPoint = [
        entity.center[0] + entity.radius * Math.cos(start),
        entity.center[1] + entity.radius * Math.sin(start),
      ];
      for (let i = 1; i <= steps; i++) {
        const angle = start + (sweep * i) / steps;
        const point: DxfPoint = [
          entity.center[0] + entity.radius * Math.cos(angle),
          entity.center[1] + entity.radius * Math.sin(angle),
        ];
        push(previous, point, entity.layer);
        previous = point;
      }
    }
  }

  return out;
}

/**
 * 한 줄기로 이어지는 조각을 합친다.
 *
 * 폴리라인을 정점 쌍으로 펴면 직선 하나가 조각 여럿이 되는데, 그대로 두면 벽
 * 노드가 그 수만큼 생긴다. 방 하나에 벽 수십 장이 서면 씬 트리를 읽을 수 없다.
 */
export function mergeCollinear(segments: readonly Segment[]): Segment[] {
  const remaining = segments.map(segment => ({...segment, used: false}));
  const merged: Segment[] = [];
  const tolerance = (COLLINEAR_DEG * Math.PI) / 180;

  for (const seed of remaining) {
    if (seed.used) {
      continue;
    }
    seed.used = true;
    let {a, b} = seed;
    const heading = headingOf(a, b);

    // 양 끝에서 이어지는 조각을 계속 흡수한다. 한 바퀴에 하나씩만 붙이므로
    // 더 붙일 것이 없을 때까지 반복한다.
    let grew = true;
    while (grew) {
      grew = false;
      for (const candidate of remaining) {
        if (candidate.used || candidate.layer !== seed.layer) {
          continue;
        }
        const delta = Math.abs(headingOf(candidate.a, candidate.b) - heading);
        if (Math.min(delta, Math.PI - delta) > tolerance) {
          continue;
        }
        for (const [from, to] of [
          [candidate.a, candidate.b],
          [candidate.b, candidate.a],
        ] as const) {
          if (length(b, from) <= JOIN_GAP) {
            b = to;
            candidate.used = true;
            grew = true;
            break;
          }
          if (length(a, from) <= JOIN_GAP) {
            a = to;
            candidate.used = true;
            grew = true;
            break;
          }
        }
        if (grew) {
          break;
        }
      }
    }

    merged.push({a, b, layer: seed.layer});
  }

  return merged;
}
