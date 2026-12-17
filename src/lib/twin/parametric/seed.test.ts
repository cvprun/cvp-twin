import {describe, expect, it} from 'vitest';

import {PARAMETRIC_BUILDERS} from '@/lib/twin/parametric';
import {builtinTwinAsset} from '@/lib/twin/parametric/seed';

describe('빌더로 만든 카탈로그 행', () => {
  it('발자국은 소수 셋째 자리까지 반올림한 {w, h, d} 이다', () => {
    for (const builder of PARAMETRIC_BUILDERS) {
      const asset = builtinTwinAsset(builder);
      expect(Object.keys(asset.bbox).sort(), builder.id).toEqual(['d', 'h', 'w']);
      for (const size of Object.values(asset.bbox)) {
        expect(Math.round(size * 1000) / 1000, builder.id).toBe(size);
      }
    }
  });

  it('태그를 베껴 든다(행을 고쳐도 빌더가 바뀌지 않는다)', () => {
    const [builder] = PARAMETRIC_BUILDERS;
    const asset = builtinTwinAsset(builder);
    expect(asset.tags).toEqual(builder.tags);
    expect(asset.tags).not.toBe(builder.tags);
  });

  // 화면은 매개변수 · 애니메이션 채널을 행이 아니라 빌더(`getParametricBuilder`)에서 읽는다. 행에 베끼면 둘이 갈라진다.
  it('매개변수 정의 · 애니메이션 채널을 행에 싣지 않는다', () => {
    for (const builder of PARAMETRIC_BUILDERS) {
      expect(Object.keys(builtinTwinAsset(builder)).sort(), builder.id).toEqual([
        'author',
        'bbox',
        'builder_id',
        'category',
        'is_parametric',
        'license',
        'name',
        'slug',
        'tags',
      ]);
    }
  });
});
