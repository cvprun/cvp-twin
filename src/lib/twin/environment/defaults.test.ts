import {describe, expect, it} from 'vitest';

import {defaultTwinNodes} from '@/lib/twin/environment/defaults';
import {defaultParams, getParametricBuilder} from '@/lib/twin/parametric';
import {GROUND_PLANE_ID} from '@/lib/twin/parametric/builders/ground-plane';
import {SKY_DOME_ID} from '@/lib/twin/parametric/builders/sky-dome';

describe('defaultTwinNodes', () => {
  it('하늘과 지면을 이 순서로, 빌더의 기본 파라미터로 낸다', () => {
    const nodes = defaultTwinNodes();

    expect(nodes.map(node => node.source)).toEqual(
      [SKY_DOME_ID, GROUND_PLANE_ID].map(builderId => {
        const builder = getParametricBuilder(builderId);
        if (!builder) {
          throw new Error(`레지스트리에 ${builderId} 가 없다`);
        }
        return {kind: 'parametric', builderId, params: defaultParams(builder)};
      })
    );
  });

  it('두 빌더는 레지스트리의 것과 같다(레지스트리를 거치지 않고 가져온다)', async () => {
    const {default: skyDome} = await import('@/lib/twin/parametric/builders/sky-dome');
    const {default: groundPlane} =
      await import('@/lib/twin/parametric/builders/ground-plane');

    expect(getParametricBuilder(SKY_DOME_ID)).toBe(skyDome);
    expect(getParametricBuilder(GROUND_PLANE_ID)).toBe(groundPlane);
  });

  it('보통 노드다(원점 · 회전 없음 · 배율 1 · 보임 · 잠기지 않음)', () => {
    for (const node of defaultTwinNodes()) {
      expect(node).toMatchObject({
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        visible: true,
        locked: false,
      });
      expect(node.id).toEqual(expect.any(String));
    }
  });

  it('부를 때마다 새 노드다(id 가 겹치지 않는다)', () => {
    const ids = [...defaultTwinNodes(), ...defaultTwinNodes()].map(node => node.id);

    expect(new Set(ids).size).toBe(4);
  });
});
