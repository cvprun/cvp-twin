import {describe, expect, it} from 'vitest';

import {PARAMETRIC_BUILDERS} from '@/lib/twin/parametric';
import {builtinTwinAsset, builtinTwinAssets} from '@/lib/twin/parametric/seed';
import {TWIN_ASSET_CATEGORIES} from '@/types/twin';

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

  it('발자국은 소수 셋째 자리까지 반올림한 {w, h, d} 이고 채널은 {name, clip} 이다', () => {
    for (const builder of PARAMETRIC_BUILDERS) {
      const asset = builtinTwinAsset(builder);
      expect(Object.keys(asset.bbox).sort(), builder.id).toEqual(['d', 'h', 'w']);
      for (const size of Object.values(asset.bbox)) {
        expect(Math.round(size * 1000) / 1000, builder.id).toBe(size);
      }
      expect(asset.anim_slots, builder.id).toEqual(
        (builder.anim ?? []).map(channel => ({name: channel.name, clip: channel.kind}))
      );
    }
  });

  it('처음 부를 때 한 번 만든다', () => {
    expect(builtinTwinAssets()).toBe(builtinTwinAssets());
  });
});
