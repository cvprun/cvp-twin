import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {
  HUMANOID_ANIM,
  buildHumanoid,
  humanoidParams,
} from '@/lib/twin/parametric/builders/humanoid';

/**
 * 관리자(감독자). 흰 안전모에 파란 조끼, 왼손에 태블릿 — 작업자와 한눈에
 * 갈리도록 모자·조끼 색을 바꿨다. 기본 자세는 지시 중(오른팔을 앞으로 뻗음)이라
 * 라인 앞에 놓기만 해도 누가 지시하는 쪽인지 읽힌다.
 */
const supervisor: ParametricBuilder = {
  id: 'supervisor',
  nameKey: 'supervisor',
  category: 'person',
  tags: ['person', 'supervisor', 'manager', 'staff', 'human'],
  anim: HUMANOID_ANIM,
  params: humanoidParams({pose: 'pointing', helmet: true, vest: true}),
  build(params: ParamValues) {
    const mesh = new MeshBuilder();
    buildHumanoid(mesh, params, {
      helmet: 'paint',
      vest: 'accent',
      torso: 'cloth',
      sleeves: 'cloth',
      legs: 'belt',
      toolBelt: false,
      handheld: 'tablet',
    });
    return mesh.finish();
  },
};

export default supervisor;
