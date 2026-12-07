import {describe, expect, it} from 'vitest';

import {PARAMETRIC_BUILDERS} from '@/lib/twin/parametric';
import {builtinTwinAssets, renderParametricSeedSql} from '@/lib/twin/parametric/seed';
import {TWIN_ASSET_CATEGORIES} from '@/types/twin';

// twin.cvp.run 의 시험은 생성한 SQL 을 앱의 커밋된 마이그레이션과 대조했다. 라이브러리에는 마이그레이션이 없으므로
// 그 건은 SQL 과 내장 카탈로그가 같은 행을 내는지로 바꿨다(docs/guides/origin.md).
describe('파라메트릭 카탈로그 시드', () => {
  it('빌더마다 문장 하나이고 GLB 키 없이 generated 로 넣는다', () => {
    const sql = renderParametricSeedSql();
    const statements = sql.split(';\n').filter(part => part.includes('INSERT'));

    expect(statements).toHaveLength(PARAMETRIC_BUILDERS.length);
    // D1 의 문장 길이 한도는 100 KB 다.
    for (const statement of statements) {
      expect(statement.length).toBeLessThan(100_000);
    }
    // r2_key 를 넣으면 twin_assets 의 형상 CHECK 가 시드를 통째로 거절한다.
    expect(sql).not.toMatch(/VALUES \([^)]*_catalog/);
    expect(sql).toContain("'generated', 1,");
  });

  it('내장 카탈로그가 시드 SQL 과 같은 값을 낸다', () => {
    const sql = renderParametricSeedSql();
    const quote = (value: string) => `'${value.replace(/'/g, "''")}'`;
    for (const asset of builtinTwinAssets()) {
      const values = [
        quote(asset.slug),
        quote(asset.name),
        quote(asset.category),
        quote(JSON.stringify(asset.tags)),
        quote(asset.author),
        quote(asset.source_url),
        quote(asset.license),
        '1',
        quote(asset.builder_id ?? ''),
        quote(JSON.stringify(asset.params_schema)),
        quote(JSON.stringify(asset.bbox)),
        quote(JSON.stringify(asset.anim_slots)),
      ].join(', ');
      expect(sql, asset.slug).toContain(`VALUES (${values})\n`);
    }
  });
});

describe('내장 카탈로그', () => {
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
      expect(TWIN_ASSET_CATEGORIES, asset.slug).toContain(asset.category);
      expect(asset.bbox.w, asset.slug).toBeGreaterThan(0);
    }
  });

  it('처음 부를 때 한 번 만든다', () => {
    expect(builtinTwinAssets()).toBe(builtinTwinAssets());
  });
});
