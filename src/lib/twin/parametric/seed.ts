/**
 * 파라메트릭 빌더 레지스트리 → 에셋 카탈로그.
 *
 * 카탈로그의 진실은 레지스트리(`index.ts`)다. 서버가 없는 host 는 이 행(`builtinTwinAssets()`)을 그대로 쓰고,
 * 서버가 있는 host 는 이 행으로 자기 카탈로그 표를 채운다(표의 이름 · 열 · SQL 은 host 의 것이다.
 * docs/guides/host-port.md 의 `useAssets`).
 */
import {PARAMETRIC_BUILDERS, defaultParams} from '@/lib/twin/parametric';
import {meshBounds} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder} from '@/lib/twin/parametric/types';
import type {TwinAsset} from '@/types/twin';

/** 파라메트릭 에셋의 출처. 남의 저작물이 아니므로 라이선스가 'generated' 다. */
const AUTHOR = 'CVP';
const SOURCE_URL =
  'https://github.com/cvprun/cvp-twin/tree/main/src/lib/twin/parametric';

/** 기본 파라미터로 만든 메시의 발자국. 에디터가 모델을 만들기 전에 필요한 값이다. */
function bboxOf(builder: ParametricBuilder): {w: number; h: number; d: number} {
  const bounds = meshBounds(builder.build(defaultParams(builder)));
  const round = (n: number) => Math.round(n * 1000) / 1000;
  return {w: round(bounds.w), h: round(bounds.h), d: round(bounds.d)};
}

/** 내장 카탈로그 행의 갱신 시각. 빌더가 코드에 있으므로 시각이 뜻이 없어 고정한다. */
const BUILTIN_UPDATED_AT = '1970-01-01T00:00:00.000Z';

/**
 * 빌더 하나의 카탈로그 행(GLB · 썸네일이 없다). 서버가 있는 host 는 이 행을 자기 표에 넣는다.
 */
export function builtinTwinAsset(builder: ParametricBuilder): TwinAsset {
  return {
    slug: builder.id,
    name: builder.nameKey,
    category: builder.category,
    tags: [...builder.tags],
    author: AUTHOR,
    source_url: SOURCE_URL,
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

let builtinAssets: readonly TwinAsset[] | null = null;

/**
 * 빌더 레지스트리로 만든 내장 카탈로그. 카탈로그 서버가 없는 host 의 `useAssets` 가 돌려준다. 행마다 기본
 * 파라미터로 메시를 한 번 만들어 발자국을 재므로 처음 부를 때 만든다.
 */
export function builtinTwinAssets(): readonly TwinAsset[] {
  builtinAssets ??= PARAMETRIC_BUILDERS.map(builtinTwinAsset);
  return builtinAssets;
}
