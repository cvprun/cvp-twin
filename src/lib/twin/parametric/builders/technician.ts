import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {
  HUMANOID_ANIM,
  buildHumanoid,
  humanoidParams,
} from '@/lib/twin/parametric/builders/humanoid';

/**
 * 기술자(정비). 파란 안전모에 공구 벨트 — 설비 앞에 두는 사람이라 기본 자세를
 * 작업 중(양팔을 앞으로 접음)으로 잡았다.
 */
const technician: ParametricBuilder = {
  id: 'technician',
  nameKey: 'technician',
  category: 'person',
  tags: ['person', 'technician', 'maintenance', 'engineer', 'staff', 'human'],
  anim: HUMANOID_ANIM,
  params: humanoidParams({pose: 'working', helmet: true, vest: true}),
  build(params: ParamValues) {
    const mesh = new MeshBuilder();
    buildHumanoid(mesh, params, {
      helmet: 'accent',
      vest: 'warning',
      torso: 'cloth',
      sleeves: 'cloth',
      legs: 'cloth',
      toolBelt: true,
      handheld: 'none',
    });
    return mesh.finish();
  },
};

export default technician;
