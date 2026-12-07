import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

import {int, num, pick} from '@/lib/twin/parametric/builders/shared';

/**
 * 원경 — 지평선에 둘러 세우는 저폴리 실루엣.
 *
 * 하늘과 바닥만 있으면 시야가 텅 빈 채로 끝나, 400 m 바닥의 가장자리가 그대로
 * "세상의 끝" 으로 읽힌다. 멀리 무언가가 서 있어야 그 너머에 도시가 있다고 믿긴다.
 *
 * `environment` 카테고리다 — 씬을 **둘러싸는** 링이라 놓을 자리가 없고(원점 고정),
 * 수백 m 짜리가 맞춤 경계에 들어가면 "전체 맞춤" 이 설비가 아니라 지평선에 맞춰진다.
 *
 * 배열은 `seed` 로 정한다. 프레임마다 새로 뽑으면 지평선이 끓고, 저장하지 않으면
 * 새로 고칠 때마다 다른 도시가 된다.
 */
export const SKYLINE_BACKDROP_ID = 'skyline-backdrop';

export const SKYLINE_STYLES = ['industrial', 'urban', 'hills', 'none'] as const;

/** 실루엣 하나가 차지하는 최소 호(rad). 너무 촘촘하면 벽이 된다. */
const MIN_ARC = 0.05;

/** 결정론 난수. 같은 seed 면 언제 열어도 같은 지평선이다. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 도시의 탑 하나. 키가 크면 저층부(포디움) 위에 좁은 탑이 서고, 탑에는 몇 층마다 짙은 창 띠가 돌며, 꼭대기에는
 * 기계실 · 안테나가 얹힌다. 모든 것이 `h` 안에 든다 — 지평선의 높이가 그 값에 기대고 있다.
 */
function urbanTower(
  b: MeshBuilder,
  accents: (() => void)[],
  detail: () => number,
  at: (lx: number, y: number, lz: number) => Vec3,
  yaw: number,
  size: {h: number; w: number; d: number}
): void {
  const {h, w, d} = size;
  const rotation = {y: yaw};
  // 안테나는 높은 탑에만, 기계실은 중층 이상에만 둔다 — 낮은 건물까지 다 얹으면 정점만 늘고 지평선에서는
  // 보이지 않는다.
  const mast = h > 80 && detail() < 0.5 ? 8 : 0;
  const plant = h > 40 ? 3 + detail() * 2 : 0;
  const body = h - mast - plant;
  let tw = w;
  let td = d;
  let ox = 0;
  let oz = 0;
  if (h > 55 && detail() < 0.6) {
    // 저층부 — 대지를 꽉 채우고, 탑은 그 위에서 한쪽으로 물러나 선다.
    const podium = body * (0.22 + detail() * 0.12);
    b.box(w, podium, d, {at: at(0, podium / 2, 0), rotation});
    tw = w * 0.7;
    td = d * 0.7;
    ox = (detail() - 0.5) * (w - tw);
    oz = (detail() - 0.5) * (d - td);
  }
  b.box(tw, body, td, {at: at(ox, body / 2, oz), rotation});
  if (plant > 0) {
    b.box(tw * 0.45, plant, td * 0.45, {at: at(ox, body + plant / 2, oz), rotation});
  }
  const bands = body > 60 ? 2 : 1;
  accents.push(() => {
    for (let k = 1; k <= bands; k += 1) {
      const y = (body * k) / (bands + 0.6);
      b.box(tw + 0.8, 1.6, td + 0.8, {at: at(ox, y, oz), rotation});
    }
    if (mast > 0) {
      b.box(0.8, mast, 0.8, {at: at(ox, body + plant + mast / 2, oz), rotation});
    }
  });
}

const skylineBackdrop: ParametricBuilder = {
  id: SKYLINE_BACKDROP_ID,
  nameKey: 'skylineBackdrop',
  category: 'environment',
  tags: ['backdrop', 'skyline', 'horizon', 'distant', 'city', 'outdoor'],
  params: {
    style: {
      kind: 'enum',
      labelKey: 'style',
      default: 'industrial',
      options: SKYLINE_STYLES,
    },
    radius: {
      kind: 'number',
      labelKey: 'radius',
      // 400 m 바닥의 끝보다 조금 안쪽. 바닥이 끝나는 자리에 무언가 서 있어야 한다.
      default: 260,
      min: 150,
      max: 800,
      step: 10,
      unit: 'm',
    },
    density: {
      kind: 'number',
      labelKey: 'density',
      default: 0.6,
      min: 0,
      max: 1,
      step: 0.05,
    },
    seed: {kind: 'integer', labelKey: 'seed', default: 7, min: 1, max: 999},
  },

  build(params: ParamValues) {
    const style = pick(params.style, SKYLINE_STYLES, 'industrial');
    const radius = num(params.radius, 260);
    const density = num(params.density, 0.6);
    const seed = int(params.seed, 7);

    const b = new MeshBuilder();
    if (style === 'none' || density <= 0) {
      // 빈 메시는 노드가 사라진 것처럼 보인다. 아주 낮은 표시만 남긴다.
      return b
        .material('frame')
        .box(0.4, 0.1, 0.4, {at: [0, 0.05, 0]})
        .environment({gizmo: true, backdrop: {radius}})
        .finish();
    }

    const random = mulberry32(seed * 2654435761);
    // 자리 · 크기는 `random`, 지붕 · 띠 같은 덧붙임은 `detail` 이 뽑는다. 자리를 뽑는 순서가
    // 그대로여야 이미 저장된 씬의 지평선이 같은 자리에 같은 덩어리로 선다.
    const detail = mulberry32(seed * 2246822519 + 7);
    // 밀도 1 이면 링을 촘촘히 채운다. 상한은 호 폭이 정한다.
    const slots = Math.max(6, Math.round((Math.PI * 2) / MIN_ARC));
    const chance = 0.15 + density * 0.7;

    // 원경은 형태만 보인다 — 몸체는 한 재질(`frame`)로 묶고, 창 띠 · 지붕 설비 · 굴뚝 띠처럼
    // 실루엣 안을 나누는 것만 짙은 `steel` 로 따로 모아 드로우콜이 둘에서 끝나게 한다.
    // 안개가 색을 하늘 쪽으로 끌어당기므로 결국 팔레트보다 명암 차가 읽힌다.
    const accents: (() => void)[] = [];
    b.material('frame');

    for (let i = 0; i < slots; i += 1) {
      if (random() > chance) {
        continue;
      }
      const angle = (i / slots) * Math.PI * 2;
      // 링에서 약간 흩는다 — 완전한 원이면 무대 배경막처럼 보인다.
      const r = radius * (0.85 + random() * 0.3);
      const x = Math.sin(angle) * r;
      const z = Math.cos(angle) * r;
      const yaw = angle + (random() - 0.5) * 0.6;
      /** 덩어리 로컬(yaw 로 돈 축) → 월드. */
      const at = (lx: number, y: number, lz: number): Vec3 => [
        x + Math.cos(yaw) * lx + Math.sin(yaw) * lz,
        y,
        z - Math.sin(yaw) * lx + Math.cos(yaw) * lz,
      ];

      if (style === 'hills') {
        // 둥근 어깨의 낮은 언덕이 겹쳐 능선이 된다. 뾰족한 원뿔은 산이 아니라 모래더미로 읽힌다.
        const h = 18 + random() * 55;
        const w = h * (2.5 + random() * 2);
        b.lathe(
          [
            [w / 2, 0],
            [w * 0.3, h * 0.55],
            [w * 0.11, h * 0.92],
            [0, h],
          ],
          {at: [x, 0, z], segments: 8, crease: 60, rotation: {y: detail() * Math.PI}}
        );
        continue;
      }

      if (style === 'urban') {
        urbanTower(b, accents, detail, at, yaw, {
          h: 25 + random() * 90,
          w: 14 + random() * 26,
          d: 14 + random() * 26,
        });
        continue;
      }

      // industrial — 낮고 긴 공장 동에 굴뚝 · 냉각탑 · 탱크가 섞인다.
      const kind = random();
      if (kind < 0.25) {
        const h = 40 + random() * 60;
        if (detail() < 0.3) {
          // 냉각탑 — 허리가 잘록한 쌍곡면. 굴뚝과 함께 공업 지대를 가장 빨리 알려 주는 실루엣이다.
          // 높이는 굴뚝 자리를 그대로 쓴다 — 지평선의 가장 높은 점이 바뀌지 않게.
          const top = h;
          const base = 8 + top * 0.12;
          b.lathe(
            [
              [base, 0],
              [base * 0.78, top * 0.42],
              [base * 0.66, top * 0.78],
              [base * 0.7, top],
            ],
            {at: [x, 0, z], segments: 10, crease: 35}
          );
          continue;
        }
        // 굴뚝 — 아래가 굵은 원뿔대. 꼭대기 가까이 짙은 띠(항공 장애 표시 자리)가 돈다.
        b.cylinder(3, 4.5, h, {at: [x, h / 2, z], segments: 8, caps: false});
        accents.push(() => {
          const radiusAt = 4.5 - 1.5 * 0.9 + 0.25;
          b.cylinder(radiusAt, radiusAt, h * 0.07, {
            at: [x, h * 0.9, z],
            segments: 8,
            caps: false,
          });
        });
      } else if (kind < 0.45) {
        // 탱크 — 낮은 원통에 얕은 돔 지붕, 허리에 보강 띠.
        const h = 12 + random() * 18;
        const d = 14 + random() * 16;
        b.lathe(
          [
            [d / 2, 0],
            [d / 2, h * 0.86],
            [d * 0.32, h * 0.97],
            [0, h],
          ],
          {at: [x, 0, z], segments: 8, crease: 50}
        );
        accents.push(() => {
          b.cylinder(d / 2 + 0.3, d / 2 + 0.3, 1.2, {
            at: [x, h * 0.45, z],
            segments: 8,
            caps: false,
          });
        });
      } else {
        // 공장 동 — 벽체 위에 톱날 지붕이나 박공 지붕을 얹고, 지붕에 환기 설비를 둔다.
        const h = 10 + random() * 22;
        const w = 30 + random() * 60;
        const d = 18 + random() * 30;
        const wall = h * 0.7;
        const roof = h - wall;
        b.box(w, wall, d, {at: at(0, wall / 2, 0), rotation: {y: yaw}});
        if (detail() < 0.55) {
          // 톱날 지붕 — 한쪽이 수직(채광창)인 삼각 기둥을 나란히 늘어놓는다.
          const teeth = Math.min(4, Math.max(3, Math.round(w / 16)));
          const tooth = w / teeth;
          for (let t = 0; t < teeth; t += 1) {
            b.extrude(
              [
                [0, 0],
                [tooth, 0],
                [tooth, roof],
              ],
              d,
              {at: at(-w / 2 + t * tooth, wall, 0), rotation: {y: yaw}}
            );
          }
        } else {
          b.extrude(
            [
              [-w / 2, 0],
              [w / 2, 0],
              [0, roof],
            ],
            d,
            {at: at(0, wall, 0), rotation: {y: yaw}}
          );
        }
        // 지붕 설비 하나 — 지붕선 위로 조금 솟아 실루엣의 직선을 깬다. 박공 꼭대기를 넘지 않게
        // 처마 쪽에 둔다.
        const unit = 3 + detail() * 3;
        const side = detail() < 0.5 ? -1 : 1;
        accents.push(() => {
          b.box(unit * 1.6, unit, unit, {
            at: at(side * w * 0.3, wall + unit / 2, -d * 0.25),
            rotation: {y: yaw},
          });
        });
      }
    }

    b.material('steel');
    for (const draw of accents) {
      draw();
    }

    return b.environment({backdrop: {radius}}).finish();
  },
};

export default skylineBackdrop;
