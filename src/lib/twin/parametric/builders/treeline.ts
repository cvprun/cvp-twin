import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 수목 띠 — 부지 경계를 따라 심은 나무 줄.
 *
 * 원경(`skyline-backdrop`)이 지평선을 채운다면 이쪽은 **중경**이다. 하늘과 바닥
 * 사이에 아무것도 없으면 거리감이 서지 않는다 — 멀리 있는 것과 발밑 사이에 무언가
 * 있어야 400 m 가 400 m 로 읽힌다.
 *
 * 놓고 옮겨야 하는 물건이라 `environment` 가 아니라 `infrastructure` 다. 부지 남쪽
 * 경계에 한 줄, 주차장 옆에 한 줄 하는 식으로 여러 개가 선다.
 *
 * 나무는 활엽수(겹친 둥근 수관 셋)와 침엽수(층진 원뿔 셋)가 섞인다. 한 종만 줄지어 서면
 * 가로수 울타리로 보인다. 두 종은 정점 수가 같게 짰다 — 줄 수 · 시드를 바꿔도 메시
 * 크기가 나무 수에만 비례해야 예산을 예측할 수 있다.
 */
export const TREELINE_ID = 'treeline';

const TRUNK_R = 0.14;
/** 수관 덩어리의 둘레 분할. 중경이라 여섯이면 실루엣이 둥글게 읽힌다. */
const CANOPY_SEGMENTS = 6;
/** 침엽수 비율. */
const CONIFER_SHARE = 0.3;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Tree {
  x: number;
  z: number;
  h: number;
  conifer: boolean;
  /** 곁 덩어리 방향의 기울기(rad) · 두 곁 덩어리의 크기 · 높이 흩음(0~1). */
  lean: number;
  sides: [number, number];
  rise: [number, number];
}

/** 다섯 점 회전체 — 둥근 덩어리(타원체)와 층진 원뿔이 같은 정점 수를 쓰게 한다. */
function blob(
  b: MeshBuilder,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  spin: number
): void {
  // 아랫면을 조금 눌러 둔다 — 실제 수관은 아래가 평평하게 그늘져 있다.
  const c = Math.SQRT1_2;
  b.lathe(
    [
      [0, -ry * 0.7],
      [rx * c, -ry * c * 0.8],
      [rx, 0],
      [rx * c, ry * c],
      [0, ry],
    ],
    {at: [x, y, z], segments: CANOPY_SEGMENTS, crease: 70, rotation: {y: spin}}
  );
}

function tier(
  b: MeshBuilder,
  x: number,
  base: number,
  z: number,
  radius: number,
  height: number,
  spin: number
): void {
  b.lathe(
    [
      [0, 0],
      [radius, height * 0.08],
      [radius * 0.62, height * 0.42],
      [radius * 0.26, height * 0.75],
      [0, height],
    ],
    {at: [x, base, z], segments: CANOPY_SEGMENTS, crease: 50, rotation: {y: spin}}
  );
}

const treeline: ParametricBuilder = {
  id: TREELINE_ID,
  nameKey: 'treeline',
  category: 'infrastructure',
  tags: ['tree', 'green', 'landscape', 'boundary', 'outdoor'],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 40,
      min: 5,
      max: 200,
      step: 1,
      unit: 'm',
    },
    rows: {kind: 'integer', labelKey: 'rows', default: 1, min: 1, max: 3},
    spacing: {
      kind: 'number',
      labelKey: 'spacing',
      default: 6,
      min: 2,
      max: 20,
      step: 0.5,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 7,
      min: 2,
      max: 20,
      step: 0.5,
      unit: 'm',
    },
    seed: {kind: 'integer', labelKey: 'seed', default: 3, min: 1, max: 999},
  },

  build(params: ParamValues) {
    const length = num(params.length, 40);
    const rows = int(params.rows, 1);
    const spacing = num(params.spacing, 6);
    const height = num(params.height, 7);
    const seed = int(params.seed, 3);
    const random = mulberry32(seed * 2654435761);
    // 수종 · 덩어리 배치는 따로 뽑는다. 자리 · 키를 뽑는 순서가 그대로여야 이미 놓인
    // 줄의 나무가 제자리에 선다.
    const detail = mulberry32(seed * 2246822519 + 1);

    const b = new MeshBuilder();
    const perRow = Math.max(1, Math.floor(length / spacing) + 1);
    // 줄의 중심이 원점이다 — 노드를 놓은 자리가 줄 한쪽 끝이면 배치가 어긋난다.
    const startX = -((perRow - 1) * spacing) / 2;
    const startZ = -((rows - 1) * spacing) / 2;

    const trees: Tree[] = [];
    for (let r = 0; r < rows; r += 1) {
      for (let i = 0; i < perRow; i += 1) {
        // 같은 나무가 줄지어 서면 울타리로 보인다. 키·자리를 조금씩 흩는다.
        const h = height * (0.8 + random() * 0.4);
        const jitterX = (random() - 0.5) * spacing * 0.3;
        const jitterZ = (random() - 0.5) * spacing * 0.3;
        trees.push({
          x: startX + spacing * i + jitterX,
          z: startZ + spacing * r + jitterZ,
          h,
          conifer: detail() < CONIFER_SHARE,
          lean: (detail() - 0.5) * 0.5,
          sides: [detail(), detail()],
          rise: [detail(), detail()],
        });
      }
    }

    // 줄기 — 수관 속까지 올라가 덩어리가 줄기에 꽂혀 있게 한다. 재질 그룹이 나무마다
    // 쪼개지지 않게 줄기를 먼저 다 세운다.
    b.material('rubber');
    for (const {x, z, h, conifer} of trees) {
      const r = TRUNK_R * Math.min(1.6, Math.max(0.6, h / 7));
      const top = h * (conifer ? 0.4 : 0.55);
      b.cylinder(r * 0.75, r * 1.3, top, {
        at: [x, top / 2, z],
        segments: 5,
        caps: false,
      });
    }

    // 수관. 가로 퍼짐은 줄 방향(X)으로 키의 0.3 배, 옆(Z)으로 그 0.87 배다 — 이전의 여섯 모 원뿔과 같은 폭이라,
    // 이미 놓인 줄의 간격 · 경계가 그 값에 기대고 있다. 그래서 수관 덩어리의 각(spin)은 흩지 않고 고정한다.
    b.material('foliage');
    for (const {x, z, h, conifer, lean, sides, rise} of trees) {
      if (conifer) {
        // 침엽수 — 아래로 갈수록 넓은 층 셋. 위층이 아래층 어깨에 얹혀 톱니 실루엣이 된다.
        tier(b, x, h * 0.18, z, h * 0.3, h * 0.42, 0);
        tier(b, x, h * 0.42, z, h * 0.22, h * 0.34, 0.5);
        tier(b, x, h * 0.66, z, h * 0.145, h * 0.34, 1);
        continue;
      }
      // 활엽수 — 가운데 큰 덩어리가 꼭대기를 잡고, 크기 · 높이가 다른 곁 덩어리 둘이 어깨에서 줄 방향
      // 양옆으로 비어져 나와 수관 윤곽을 울퉁불퉁하게 만든다. 줄 방향으로 뻗는 것은 실제 가로수가 이웃과의
      // 빈틈 쪽으로 가지를 뻗는 것과 같다.
      blob(b, x, h * 0.68, z, h * 0.26, h * 0.32, Math.PI / 6);
      for (const k of [0, 1]) {
        const sx = k === 0 ? 1 : -1;
        const radius = h * (0.13 + sides[k] * 0.04);
        const reach = h * 0.3 - radius;
        const a = lean * (k === 0 ? 1 : -1);
        blob(
          b,
          x + sx * Math.cos(a) * reach,
          h * (0.4 + rise[k] * 0.1),
          z + Math.sin(a) * reach,
          radius,
          radius * 1.05,
          0
        );
      }
    }

    return b.finish();
  },
};

export default treeline;
