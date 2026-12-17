import {describe, expect, it} from 'vitest';

import {defaultParams} from '@/lib/twin/parametric';
import sensorPost from '@/lib/twin/parametric/builders/sensor-post';
import {meshBounds} from '@/lib/twin/parametric/mesh';

function build(params: Record<string, number> = {}) {
  return sensorPost.build({...defaultParams(sensorPost), ...params});
}

describe('sensor-post', () => {
  it('높이가 헤드 높이를 정한다', () => {
    expect(meshBounds(build({height: 3})).h).toBeGreaterThan(
      meshBounds(build({height: 1})).h
    );
  });

  // 낮은 포스트에 큰 헤드를 숙이면 렌즈가 바닥을 뚫는다. 에셋은 y = 0 위에 앉아야 에디터 스냅이 성립한다.
  it('낮은 포스트에 큰 헤드를 숙여도 바닥을 뚫지 않는다', () => {
    for (const tilt of [-60, -30, 0, 30]) {
      for (const armLength of [0, 1.5]) {
        expect(
          meshBounds(build({height: 0.3, headSize: 0.3, tilt, armLength})).min[1],
          `tilt ${tilt} arm ${armLength}`
        ).toBeGreaterThan(-0.05);
      }
    }
  });
});
