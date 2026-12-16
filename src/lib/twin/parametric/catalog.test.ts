import {writeFileSync} from 'node:fs';
import {join} from 'node:path';

import {format, resolveConfig} from 'prettier';
import {describe, expect, it} from 'vitest';

import {PARAMETRIC_BUILDERS} from '@/lib/twin/parametric';
import {
  builtinAssetLook,
  builtinAssetOf,
  builtinTwinAssets,
} from '@/lib/twin/parametric/catalog';
import {
  BUILTIN_CATALOG_ROWS,
  type BuiltinCatalogRow,
} from '@/lib/twin/parametric/catalog-rows';
import {LOOK_LENGTH, lookOf} from '@/lib/twin/parametric/look.testing';
import {builtinTwinAsset} from '@/lib/twin/parametric/seed';
import type {ParametricBuilder} from '@/lib/twin/parametric/types';
import {TWIN_ASSET_CATEGORIES, type TwinAsset} from '@/types/twin';

/**
 * 정적 카탈로그(`catalog-rows.ts`)는 빌더 레지스트리에서 만든 생성 파일이다. 빌더를 고치면 첫 시험이 실패한다.
 * 재질(`materials.ts`)이나 썸네일 설정(`thumbnail-style.ts`)을 고쳐도 모습 표지(`look`)가 달라져 실패한다. 그때 생성
 * 파일을 다시 쓴다. 다시 쓴 파일의 diff 에 어느 에셋의 표지가 바뀌었는지 남는다.
 *
 *     UPDATE_TWIN_CATALOG=1 ./test run src/lib/twin/parametric/catalog.test.ts
 */
const ROWS_FILE = join(__dirname, 'catalog-rows.ts');
const UPDATE = process.env.UPDATE_TWIN_CATALOG === '1';
const HOW_TO_UPDATE =
  '빌더 · 재질 · 썸네일 설정이 바뀌었으면 UPDATE_TWIN_CATALOG=1 로 이 시험을 실행해 catalog-rows.ts 를 다시 쓴다';

/** 빌더마다 다른 열. 생성 파일에는 이것만 둔다. */
const ROW_KEYS = [
  'slug',
  'name',
  'category',
  'tags',
  'params_schema',
  'bbox',
  'anim_slots',
  'look',
] as const satisfies readonly (keyof BuiltinCatalogRow)[];

/** 빌더 하나의 생성 파일 행. 카탈로그 행의 열에 모습 표지를 더한다. */
function rowOf(builder: ParametricBuilder): BuiltinCatalogRow {
  const asset: TwinAsset = builtinTwinAsset(builder);
  return {
    slug: asset.slug,
    name: asset.name,
    category: asset.category,
    tags: asset.tags,
    params_schema: asset.params_schema,
    bbox: asset.bbox,
    anim_slots: asset.anim_slots,
    look: lookOf(builder),
  };
}

/** slug → 표지. 실패했을 때 어느 에셋의 표지가 다른지가 diff 에 보인다. */
function looksOf(rows: readonly BuiltinCatalogRow[]): Record<string, string> {
  return Object.fromEntries(rows.map(row => [row.slug, row.look]));
}

/** 생성 파일의 글. 저장소의 Prettier 설정으로 맞춰 `format:check` 를 지나게 한다. */
async function renderRows(rows: readonly BuiltinCatalogRow[]): Promise<string> {
  const source = `/**
 * 생성 파일이다. 손으로 고치지 않는다.
 *
 * 빌더 레지스트리(\`index.ts\`)의 빌더를 실행해 만든 카탈로그 행에서 빌더마다 다른 열만 적어 둔 것이다. 빌더 ·
 * 재질 · 썸네일 설정을 고치면 \`catalog.test.ts\` 가 실패하고, 아래로 다시 쓴다.
 *
 *     UPDATE_TWIN_CATALOG=1 ./test run src/lib/twin/parametric/catalog.test.ts
 */
import type {TwinAsset} from '@/types/twin';

/** 빌더마다 다른 열. 나머지 열은 모든 행이 같아 \`catalog.ts\` 가 채운다. */
export type BuiltinCatalogRow = Pick<
  TwinAsset,
  'slug' | 'name' | 'category' | 'tags' | 'params_schema' | 'bbox' | 'anim_slots'
> & {
  /** 구운 그림의 표지. 빌더 · 재질 · 썸네일 설정이 바뀌어 그림이 달라지면 바뀐다(\`look.testing.ts\`). */
  look: string;
};

export const BUILTIN_CATALOG_ROWS: readonly BuiltinCatalogRow[] = ${JSON.stringify(rows)};
`;
  const config = await resolveConfig(ROWS_FILE);
  return format(source, {...config, filepath: ROWS_FILE});
}

describe('내장 카탈로그(정적 자료)', () => {
  it('빌더 레지스트리로 만든 행과 같다', async () => {
    const fresh = PARAMETRIC_BUILDERS.map(builtinTwinAsset);
    const freshRows = PARAMETRIC_BUILDERS.map(rowOf);
    if (UPDATE) {
      const text = await renderRows(freshRows);
      writeFileSync(ROWS_FILE, text);
      // 이 실행이 읽어 둔 모듈은 다시 쓰기 전의 파일이다. 쓴 글에 행마다 표지가 있는지만 보고, 적어 둔 행은 다음
      // 실행이 견준다.
      for (const row of freshRows) {
        expect(text, row.slug).toContain(`slug: '${row.slug}'`);
        expect(text, row.slug).toContain(`look: '${row.look}'`);
      }
      return;
    }
    expect(builtinTwinAssets(), HOW_TO_UPDATE).toEqual(fresh);
    expect(looksOf(BUILTIN_CATALOG_ROWS), HOW_TO_UPDATE).toEqual(looksOf(freshRows));
  });
});

// 생성 파일을 다시 쓰는 실행에서는 읽어 둔 모듈이 다시 쓰기 전의 것이라 아래를 보지 않는다.
describe.skipIf(UPDATE)('내장 카탈로그(적어 둔 행)', () => {
  it('표지는 행마다 16진 글자 16자다', () => {
    expect(BUILTIN_CATALOG_ROWS).toHaveLength(PARAMETRIC_BUILDERS.length);
    for (const row of BUILTIN_CATALOG_ROWS) {
      expect(row.look, row.slug).toMatch(/^[0-9a-f]+$/);
      expect(row.look, row.slug).toHaveLength(LOOK_LENGTH);
    }
  });

  it('builtinAssetLook 은 내장 slug 에 적어 둔 표지를, 모르는 slug 에 null 을 준다', () => {
    for (const row of BUILTIN_CATALOG_ROWS) {
      expect(builtinAssetLook(row.slug), row.slug).toBe(row.look);
    }
    expect(builtinAssetLook('no-such-asset')).toBeNull();
    expect(builtinAssetLook('')).toBeNull();
    // 객체의 내장 속성 이름을 slug 로 잘못 읽지 않는다.
    expect(builtinAssetLook('constructor')).toBeNull();
    expect(builtinAssetLook('toString')).toBeNull();
  });

  // 표지는 host 가 구운 그림 곁에 적어 두는 값이다. 화면이 읽는 카탈로그 행에는 싣지 않는다.
  it('카탈로그 행에는 표지를 싣지 않는다', () => {
    for (const asset of builtinTwinAssets()) {
      expect(asset, asset.slug).not.toHaveProperty('look');
    }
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

  it('파라메트릭 행이고 분류가 카탈로그의 것이다', () => {
    for (const asset of builtinTwinAssets()) {
      expect(asset.is_parametric, asset.slug).toBe(true);
      expect(asset.license, asset.slug).toBe('generated');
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
