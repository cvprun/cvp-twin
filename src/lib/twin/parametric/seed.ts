/**
 * 파라메트릭 빌더 하나 → 에셋 카탈로그 행.
 *
 * 카탈로그의 진실은 레지스트리(`index.ts`)다. 이 함수가 빌더를 실행해(기본 파라미터의 메시로 발자국을 잰다) 행을
 * 만들고, 그 결과를 미리 적어 둔 것이 정적 카탈로그(`catalog.ts` 의 `builtinTwinAssets()`)다. 둘이 같은지는
 * `catalog.test.ts` 가 본다. 레지스트리에 없는 빌더(host 가 따로 둔 것)의 행을 만들 때도 이 함수를 쓴다.
 */
import {defaultParams} from '@/lib/twin/parametric';
import {
  BUILTIN_AUTHOR,
  BUILTIN_SOURCE_URL,
  BUILTIN_UPDATED_AT,
} from '@/lib/twin/parametric/catalog';
import {meshBounds} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder} from '@/lib/twin/parametric/types';
import type {TwinAsset} from '@/types/twin';

/** 기본 파라미터로 만든 메시의 발자국. 에디터가 모델을 만들기 전에 필요한 값이다. */
function bboxOf(builder: ParametricBuilder): {w: number; h: number; d: number} {
  const bounds = meshBounds(builder.build(defaultParams(builder)));
  const round = (n: number) => Math.round(n * 1000) / 1000;
  return {w: round(bounds.w), h: round(bounds.h), d: round(bounds.d)};
}

/**
 * 빌더 하나의 카탈로그 행(GLB · 썸네일이 없다). 빌더를 실행하므로 화면이 없는 곳에서는 `builtinTwinAssets()` 를 쓴다.
 */
export function builtinTwinAsset(builder: ParametricBuilder): TwinAsset {
  return {
    slug: builder.id,
    name: builder.nameKey,
    category: builder.category,
    tags: [...builder.tags],
    author: BUILTIN_AUTHOR,
    source_url: BUILTIN_SOURCE_URL,
    license: 'generated',
    is_parametric: true,
    builder_id: builder.id,
    params_schema: JSON.parse(JSON.stringify(builder.params)) as Record<
      string,
      unknown
    >,
    has_model: false,
    thumbnail_version: null,
    bbox: bboxOf(builder),
    anim_slots: (builder.anim ?? []).map(channel => ({
      name: channel.name,
      clip: channel.kind,
    })),
    updated_at: BUILTIN_UPDATED_AT,
  };
}
