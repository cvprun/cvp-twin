import {writeFileSync} from 'node:fs';
import {join} from 'node:path';

import {format, resolveConfig} from 'prettier';
import {describe, expect, it, vi} from 'vitest';

import {PARAMETRIC_BUILDERS} from '@/lib/twin/parametric';
import {
  BUILTIN_UPDATED_AT,
  builtinAssetOf,
  builtinTwinAssets,
} from '@/lib/twin/parametric/catalog';
import {
  BUILTIN_CATALOG_ROWS,
  type BuiltinCatalogRow,
} from '@/lib/twin/parametric/catalog-rows';
import {builtinTwinAsset} from '@/lib/twin/parametric/seed';
import {TWIN_ASSET_CATEGORIES, type TwinAsset} from '@/types/twin';

/**
 * 정적 카탈로그(`catalog-rows.ts`)는 빌더 레지스트리에서 만든 생성 파일이다. 빌더를 고치면 첫 시험이 실패한다.
 * 그때 생성 파일을 다시 쓴다.
 *
 *     UPDATE_TWIN_CATALOG=1 ./test run src/lib/twin/parametric/catalog.test.ts
 */
const ROWS_FILE = join(__dirname, 'catalog-rows.ts');
const UPDATE = process.env.UPDATE_TWIN_CATALOG === '1';
const HOW_TO_UPDATE =
  '빌더가 바뀌었으면 UPDATE_TWIN_CATALOG=1 로 이 시험을 돌려 catalog-rows.ts 를 다시 쓴다';

/** 빌더마다 다른 열. 생성 파일에는 이것만 둔다. */
const ROW_KEYS = [
  'slug',
  'name',
  'category',
  'tags',
  'params_schema',
  'bbox',
  'anim_slots',
] as const satisfies readonly (keyof BuiltinCatalogRow)[];

function rowOf(asset: TwinAsset): BuiltinCatalogRow {
  return {
    slug: asset.slug,
    name: asset.name,
    category: asset.category,
    tags: asset.tags,
    params_schema: asset.params_schema,
    bbox: asset.bbox,
    anim_slots: asset.anim_slots,
  };
}

/** 생성 파일의 글. 저장소의 Prettier 설정으로 맞춰 `format:check` 를 지나게 한다. */
async function renderRows(rows: readonly BuiltinCatalogRow[]): Promise<string> {
  const source = `/**
 * 생성 파일이다. 손으로 고치지 않는다.
 *
 * 빌더 레지스트리(\`index.ts\`)의 빌더를 실행해 만든 카탈로그 행에서 빌더마다 다른 열만 적어 둔 것이다. 빌더를 고치면
 * \`catalog.test.ts\` 가 실패하고, 아래로 다시 쓴다.
 *
 *     UPDATE_TWIN_CATALOG=1 ./test run src/lib/twin/parametric/catalog.test.ts
 */
import type {TwinAsset} from '@/types/twin';

/** 빌더마다 다른 열. 나머지 열은 모든 행이 같아 \`catalog.ts\` 가 채운다. */
export type BuiltinCatalogRow = Pick<
  TwinAsset,
  'slug' | 'name' | 'category' | 'tags' | 'params_schema' | 'bbox' | 'anim_slots'
>;

export const BUILTIN_CATALOG_ROWS: readonly BuiltinCatalogRow[] = ${JSON.stringify(rows)};
`;
  const config = await resolveConfig(ROWS_FILE);
  return format(source, {...config, filepath: ROWS_FILE});
}

describe('내장 카탈로그(정적 자료)', () => {
  it('빌더 레지스트리로 만든 행과 같다', async () => {
    const fresh = PARAMETRIC_BUILDERS.map(builtinTwinAsset);
    if (UPDATE) {
      writeFileSync(ROWS_FILE, await renderRows(fresh.map(rowOf)));
      // 다시 쓴 파일을 읽어 견준다.
      vi.resetModules();
      const rewritten = await import('@/lib/twin/parametric/catalog');
      expect(rewritten.builtinTwinAssets()).toEqual(fresh);
      return;
    }
    expect(builtinTwinAssets(), HOW_TO_UPDATE).toEqual(fresh);
  });

  it('생성 파일에는 빌더마다 다른 열만 있다', () => {
    for (const row of BUILTIN_CATALOG_ROWS) {
      expect(Object.keys(row).sort(), row.slug).toEqual([...ROW_KEYS].sort());
    }
  });

  it('빌더마다 항목이 하나이고 slug 가 겹치지 않는다', () => {
    const assets = builtinTwinAssets();
    expect(assets).toHaveLength(PARAMETRIC_BUILDERS.length);
    expect(new Set(assets.map(asset => asset.slug)).size).toBe(assets.length);
    expect(assets.map(asset => asset.builder_id)).toEqual(
      PARAMETRIC_BUILDERS.map(builder => builder.id)
    );
  });

  it('GLB · 썸네일이 없는 파라메트릭 행이고 분류가 카탈로그의 것이다', () => {
    for (const asset of builtinTwinAssets()) {
      expect(asset.is_parametric, asset.slug).toBe(true);
      expect(asset.has_model, asset.slug).toBe(false);
      expect(asset.thumbnail_version, asset.slug).toBeNull();
      expect(asset.license, asset.slug).toBe('generated');
      expect(asset.updated_at, asset.slug).toBe(BUILTIN_UPDATED_AT);
      expect(TWIN_ASSET_CATEGORIES, asset.slug).toContain(asset.category);
      expect(asset.bbox.w, asset.slug).toBeGreaterThan(0);
    }
  });

  it('행을 펼 때 slug 를 빌더 id 로 쓴다', () => {
    const [row] = BUILTIN_CATALOG_ROWS;
    expect(builtinAssetOf(row)).toMatchObject({
      slug: row.slug,
      builder_id: row.slug,
      params_schema: row.params_schema,
    });
  });

  it('부를 때마다 같은 배열이다', () => {
    expect(builtinTwinAssets()).toBe(builtinTwinAssets());
  });
});
