import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {
  HUMANOID_ANIM,
  buildHumanoid,
  humanoidParams,
} from '@/lib/twin/parametric/builders/humanoid';

/**
 * 작업자. 노란 안전모에 형광 조끼 — 현장에서 가장 많은 사람이라 카탈로그의
 * 기본 인물이다. 기본 자세는 서 있음이고, 라인 옆에 세울 때는 `working` 으로 바꾼다.
 */
const worker: ParametricBuilder = {
  id: 'worker',
  nameKey: 'worker',
  category: 'person',
  tags: ['person', 'worker', 'operator', 'staff', 'human'],
  anim: HUMANOID_ANIM,
  params: humanoidParams({helmet: true, vest: true}),
  build(params: ParamValues) {
    const mesh = new MeshBuilder();
    buildHumanoid(mesh, params, {
      helmet: 'warning',
      vest: 'warning',
      torso: 'cloth',
      sleeves: 'cloth',
      legs: 'cloth',
      toolBelt: false,
      handheld: 'none',
    });
    return mesh.finish();
  },
};

export default worker;
