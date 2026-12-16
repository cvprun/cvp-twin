import {describe, expect, it} from 'vitest';

import {PARAMETRIC_BUILDERS} from '@/lib/twin/parametric';
import {builtinTwinAsset} from '@/lib/twin/parametric/seed';

describe('빌더로 만든 카탈로그 행', () => {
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

  it('빌더의 파라미터 정의를 베껴 든다(행을 고쳐도 빌더가 바뀌지 않는다)', () => {
    const [builder] = PARAMETRIC_BUILDERS;
    const asset = builtinTwinAsset(builder);
    expect(asset.params_schema).toEqual(JSON.parse(JSON.stringify(builder.params)));
    expect(asset.params_schema).not.toBe(builder.params);
    expect(asset.tags).not.toBe(builder.tags);
  });
});
