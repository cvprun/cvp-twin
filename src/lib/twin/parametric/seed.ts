/**
 * 파라메트릭 빌더 레지스트리 → 에셋 카탈로그.
 *
 * 카탈로그의 진실은 레지스트리(`index.ts`)다. 서버가 있는 host 는 `renderParametricSeedSql` 로 카탈로그 표(D1
 * 의 `twin_assets`)의 시드 마이그레이션을 만들고, 서버가 없는 host 는 같은 값의 `BUILTIN_TWIN_ASSETS` 를
 * 그대로 쓴다(docs/guides/host-port.md 의 `useAssets`). 두 길이 같은 행을 내는지 `seed.test.ts` 가 본다.
 */
import {PARAMETRIC_BUILDERS, defaultParams} from '@/lib/twin/parametric';
import {meshBounds} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder} from '@/lib/twin/parametric/types';
import type {TwinAsset} from '@/types/twin';

/** 파라메트릭 에셋의 출처. 남의 저작물이 아니므로 라이선스가 'generated' 다. */
const AUTHOR = 'CVP';
const SOURCE_URL =
  'https://github.com/cvprun/cvp-twin/tree/main/src/lib/twin/parametric';

function quote(value: string): string {
  return "'" + value.replace(/'/g, "''") + "'";
}

/** 기본 파라미터로 만든 메시의 발자국. 에디터가 모델을 만들기 전에 필요한 값이다. */
function bboxOf(builder: ParametricBuilder): {w: number; h: number; d: number} {
  const bounds = meshBounds(builder.build(defaultParams(builder)));
  const round = (n: number) => Math.round(n * 1000) / 1000;
  return {w: round(bounds.w), h: round(bounds.h), d: round(bounds.d)};
}

/**
 * D1(SQLite) 마이그레이션 SQL. 빌더 하나가 문장 하나다 — D1 의 문장 길이 한도(100 KB)에 걸리지 않게
 * 묶지 않는다. 이미 있는 slug 는 갱신한다(다음 시드 마이그레이션이 같은 생성기로 덮어쓴다).
 */
export function renderParametricSeedSql(
  builders: readonly ParametricBuilder[] = PARAMETRIC_BUILDERS
): string {
  const header = [
    '-- 파라메트릭 빌더 레지스트리(@cvprun/twin 의 src/lib/twin/parametric)에서 생성했다. 손으로 고치지 않는다.',
    '-- 적용된 마이그레이션은 다시 실행되지 않으므로, 빌더가 바뀌면 새 번호의 시드 마이그레이션을 더한다',
    '--',
    '-- R2 객체가 없는 행이다. 지오메트리는 브라우저가 builder_id + params 로 만들므로 라이선스가 generated 다.',
    '',
  ].join('\n');

  const statements = builders.map(builder => {
    const bbox = bboxOf(builder);
    const anim = (builder.anim ?? []).map(channel => ({
      name: channel.name,
      clip: channel.kind,
    }));
    const values = [
      quote(builder.id),
      quote(builder.nameKey),
      quote(builder.category),
      quote(JSON.stringify([...builder.tags])),
      quote(AUTHOR),
      quote(SOURCE_URL),
      quote('generated'),
      '1',
      quote(builder.id),
      quote(JSON.stringify(builder.params)),
      quote(JSON.stringify(bbox)),
      quote(JSON.stringify(anim)),
    ].join(', ');
    return (
      'INSERT INTO twin_assets (slug, name, category, tags, author, source_url, license, is_parametric,\n' +
      '                         builder_id, params_schema, bbox, anim_slots)\n' +
      `VALUES (${values})\n` +
      'ON CONFLICT (slug) DO UPDATE SET name = excluded.name, category = excluded.category,\n' +
      '    tags = excluded.tags, author = excluded.author, source_url = excluded.source_url,\n' +
      '    license = excluded.license, is_parametric = excluded.is_parametric,\n' +
      '    builder_id = excluded.builder_id, r2_key = NULL, params_schema = excluded.params_schema,\n' +
      '    bbox = excluded.bbox, anim_slots = excluded.anim_slots;\n'
    );
  });

  return `${header}\n${statements.join('\n')}`;
}

/** 내장 카탈로그 행의 갱신 시각. 빌더가 코드에 있으므로 시각이 뜻이 없어 고정한다. */
const BUILTIN_UPDATED_AT = '1970-01-01T00:00:00.000Z';

/**
 * 빌더 하나의 카탈로그 행. 시드 SQL 의 한 문장과 같은 값이다(GLB · 썸네일이 없다).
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
