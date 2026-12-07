import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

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
 *
 * 로드맵: `app.cvp.run/docs/plans/twin-environment-catalog-roadmap.md`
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
    // 밀도 1 이면 링을 촘촘히 채운다. 상한은 호 폭이 정한다.
    const slots = Math.max(6, Math.round((Math.PI * 2) / MIN_ARC));
    const chance = 0.15 + density * 0.7;

    // 원경은 형태만 보인다 — 재질을 하나로 묶어 드로우콜을 아낀다. 안개가 색을
    // 하늘 쪽으로 끌어당기므로 결국 팔레트가 잘 보이지 않는다.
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

      if (style === 'hills') {
        // 낮은 원뿔이 겹쳐 능선이 된다.
        const h = 18 + random() * 55;
        const w = h * (2.5 + random() * 2);
        b.cylinder(0, w / 2, h, {at: [x, h / 2, z], segments: 6, caps: false});
        continue;
      }

      if (style === 'urban') {
        const h = 25 + random() * 90;
        const w = 14 + random() * 26;
        const d = 14 + random() * 26;
        b.box(w, h, d, {at: [x, h / 2, z], rotation: {y: yaw}});
        continue;
      }

      // industrial — 낮고 긴 공장 동에 굴뚝·탱크가 섞인다.
      const kind = random();
      if (kind < 0.25) {
        // 굴뚝.
        const h = 40 + random() * 60;
        b.cylinder(3, 4.5, h, {at: [x, h / 2, z], segments: 8, caps: false});
      } else if (kind < 0.45) {
        // 탱크.
        const h = 12 + random() * 18;
        const d = 14 + random() * 16;
        b.cylinder(d / 2, d / 2, h, {at: [x, h / 2, z], segments: 8});
      } else {
        // 공장 동.
        const h = 10 + random() * 22;
        const w = 30 + random() * 60;
        const d = 18 + random() * 30;
        b.box(w, h, d, {at: [x, h / 2, z], rotation: {y: yaw}});
      }
    }

    return b.environment({backdrop: {radius}}).finish();
  },
};

export default skylineBackdrop;
