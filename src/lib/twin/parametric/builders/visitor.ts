import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {
  HUMANOID_ANIM,
  buildHumanoid,
  humanoidParams,
} from '@/lib/twin/parametric/builders/humanoid';

/**
 * 방문자. 회색 재킷에 어두운 바지, 흰 안전모 — 작업복을 입지 않은 사람이다.
 * 조끼는 기본으로 벗겨 두었다(견학 동선에 따라 켠다).
 */
const visitor: ParametricBuilder = {
  id: 'visitor',
  nameKey: 'visitor',
  category: 'person',
  tags: ['person', 'visitor', 'guest', 'human'],
  anim: HUMANOID_ANIM,
  params: humanoidParams({helmet: true, vest: false}),
  build(params: ParamValues) {
    const mesh = new MeshBuilder();
    buildHumanoid(mesh, params, {
      helmet: 'paint',
      vest: 'warning',
      torso: 'frame',
      sleeves: 'frame',
      legs: 'belt',
      toolBelt: false,
      handheld: 'none',
    });
    return mesh.finish();
  },
};

export default visitor;
