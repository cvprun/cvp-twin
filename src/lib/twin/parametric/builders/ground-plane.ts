import type {GroundTextureSpec} from '@/lib/twin/environment/ground-texture';
import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {
  GroundSurface,
  GroundTint,
  ParametricBuilder,
  ParamValues,
} from '@/lib/twin/parametric/types';

import {bool, num, pick} from '@/lib/twin/parametric/builders/shared';

/**
 * 지면 — 지평선까지 덮는 바닥.
 *
 * 실제 바닥은 수백 미터짜리 평면이라 정점으로 낼 수 없다(`environment` 규약대로
 * 맞춤 경계·피킹에서 빠져야 하고, 카탈로그의 `bbox` 가 400 m 가 되면 스냅이 망가진다).
 * 그래서 빌더가 내는 것은 **4 m 견본 타일** — 카탈로그 카드에 표면이 보이고,
 * 에디터에서 무늬를 고를 때 그 자리에서 확인된다. 실제 바닥은 스테이지가 깐다.
 */
export const GROUND_PLANE_ID = 'ground-plane';

export const GROUND_SURFACE_OPTIONS = [
  'epoxy',
  'concrete',
  'asphalt',
  'gravel',
  'grass',
  'tile',
] as const;

export const GROUND_TINT_OPTIONS = ['neutral', 'warm', 'cool'] as const;

/** 견본 타일 한 변(m)과 두께. 얇은 판이라 카드에서 위에서 내려다보인다. */
const SAMPLE = 4;
const SAMPLE_H = 0.04;
const PAINT_T = 0.003;

const groundPlane: ParametricBuilder = {
  id: GROUND_PLANE_ID,
  nameKey: 'groundPlane',
  category: 'environment',
  tags: ['ground', 'floor', 'terrain', 'surface', 'outdoor', 'indoor'],
  params: {
    surface: {
      kind: 'enum',
      labelKey: 'surface',
      default: 'epoxy',
      options: GROUND_SURFACE_OPTIONS,
    },
    size: {
      kind: 'number',
      labelKey: 'size',
      // 400 m 는 몰입 리그가 깔던 바닥과 같다 — 걸어서는 끝에 닿지 않는다.
      default: 400,
      min: 100,
      max: 1000,
      step: 20,
      unit: 'm',
    },
    tileSize: {
      kind: 'number',
      labelKey: 'tileSize',
      // 공장 바닥의 신축 줄눈이 대개 6 m 다. 발밑 스케일감은 여기서 온다.
      default: 6,
      min: 0.5,
      max: 10,
      step: 0.5,
      unit: 'm',
    },
    walkways: {kind: 'boolean', labelKey: 'walkways', default: false},
    tint: {
      kind: 'enum',
      labelKey: 'tint',
      default: 'neutral',
      options: GROUND_TINT_OPTIONS,
    },
  },

  build(params: ParamValues) {
    const surface = pick<GroundSurface>(
      params.surface,
      GROUND_SURFACE_OPTIONS,
      'epoxy'
    );
    const spec: GroundTextureSpec = {
      surface,
      tint: pick<GroundTint>(params.tint, GROUND_TINT_OPTIONS, 'neutral'),
      walkways: bool(params.walkways, false),
      tileSize: num(params.tileSize, 6),
    };

    // 견본 타일. `floor` 재질이라 뷰어 팔레트를 그대로 쓴다 — 표면별 색은 텍스처가
    // 정하고, 견본은 "여기가 바닥이다" 만 말한다. 모서리를 깎아 판의 두께가 빛으로 읽히게 한다.
    const b = new MeshBuilder()
      .material('floor')
      .bevelBox(SAMPLE, SAMPLE_H, SAMPLE, {at: [0, SAMPLE_H / 2, 0], bevel: 0.012});

    // 통로선을 켜면 견본에도 노랑 두 줄이 보인다 — 카드만 보고 고를 수 있어야 한다. 선은 타일 위에
    // 1 mm 띄운 얇은 칠이다(상자 높이로 솟은 띠는 칠이 아니라 레일처럼 보인다). 깎은 모서리에
    // 걸리지 않게 양 끝을 조금 들인다.
    if (spec.walkways) {
      const y = SAMPLE_H + 0.001 + PAINT_T / 2;
      b.material('warning')
        .box(0.12, PAINT_T, SAMPLE - 0.04, {at: [-0.6, y, 0]})
        .box(0.12, PAINT_T, SAMPLE - 0.04, {at: [0.6, y, 0]});
    }

    return b
      .environment({
        ground: {
          surface: spec.surface,
          size: num(params.size, 400),
          tileSize: spec.tileSize,
          walkways: spec.walkways,
          tint: spec.tint,
        },
      })
      .finish();
  },
};

export default groundPlane;
