import {describe, expect, it} from 'vitest';

import {nodeHasScreen} from '@/lib/twin/node-screen';

describe('nodeHasScreen', () => {
  it.each(['display-panel', 'video-wall', 'kiosk', 'hmi-panel'])(
    '%s 에는 화면이 있다',
    builderId => {
      expect(nodeHasScreen({source: {kind: 'parametric', builderId, params: {}}})).toBe(
        true
      );
    }
  );

  it('화면을 그리지 않는 빌더 · 모델 · 기본 도형에는 없다', () => {
    expect(
      nodeHasScreen({
        source: {kind: 'parametric', builderId: 'conveyor-belt', params: {}},
      })
    ).toBe(false);
    expect(
      nodeHasScreen({source: {kind: 'model', modelId: 'm1', key: 'hall.glb'}})
    ).toBe(false);
    expect(
      nodeHasScreen({
        source: {kind: 'primitive', primitive: 'box', params: {}},
      } as never)
    ).toBe(false);
  });

  it('모르는 빌더는 화면이 없다', () => {
    expect(
      nodeHasScreen({source: {kind: 'parametric', builderId: 'nope', params: {}}})
    ).toBe(false);
  });
});
