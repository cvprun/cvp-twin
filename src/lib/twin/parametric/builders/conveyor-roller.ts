import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 롤러 하나가 정점 60 개다. 최소 피치(0.06)에 최대 길이(20)면 333 개가 되어
 * 이 설비 하나로 예산을 다 쓴다. 상한에 걸리면 간격만 벌어지고 실루엣은 같다.
 */
const MAX_ROLLERS = 96;
const MAX_LEGS = 24;

/**
 * 무동력(중력식) 롤러 컨베이어.
 *
 * 길이는 +X, 폭은 Z, 바닥은 y = 0 으로 직선 벨트와 규약을 맞춘다. 벨트가 아니라
 * 자유 회전 롤러가 늘어서므로, 이 설비의 성격을 정하는 값은 길이가 아니라 피치다 —
 * 피치가 짐의 최소 길이를 정한다.
 */
const conveyorRoller: ParametricBuilder = {
  id: 'conveyor-roller',
  nameKey: 'conveyorRoller',
  category: 'conveyor',
  tags: ['conveyor', 'roller', 'gravity', 'transport'],
  anim: [{name: 'rpm', kind: 'spin'}],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 3,
      min: 0.5,
      max: 20,
      step: 0.1,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 0.5,
      min: 0.2,
      max: 1.5,
      step: 0.05,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 0.8,
      min: 0.2,
      max: 2.5,
      step: 0.05,
      unit: 'm',
    },
    rollerPitch: {
      kind: 'number',
      labelKey: 'rollerPitch',
      default: 0.12,
      min: 0.06,
      max: 0.4,
      step: 0.01,
      unit: 'm',
    },
    legSpacing: {
      kind: 'number',
      labelKey: 'legSpacing',
      default: 1.5,
      min: 0.5,
      max: 8,
      step: 0.1,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const length = num(params.length, 3);
    const width = num(params.width, 0.5);
    const height = num(params.height, 0.8);
    const pitch = Math.max(0.06, num(params.rollerPitch, 0.12));
    const spacing = Math.max(0.5, num(params.legSpacing, 1.5));

    const mesh = new MeshBuilder();
    // 롤러 지름은 피치를 넘을 수 없다(옆 롤러와 닿는다). 위로는 60mm 급이 표준이라
    // 피치가 아무리 넓어도 그 이상 굵어지지 않는다.
    const rollerR = Math.min(0.033, pitch * 0.42);
    const axisY = height - rollerR;
    const frameZ = width / 2 + 0.02;
    const flangeZ = frameZ + 0.02;

    // 사이드 프레임은 C 형강이다. 압출 단면이 오목해서 한 번에 못 뽑으므로 웨브와
    // 플랜지 셋으로 나눠 쌓는다.
    mesh.material('frame');
    for (const z of [frameZ, -frameZ]) {
      mesh.box(length, 0.14, 0.035, {at: [0, axisY - 0.06, z]});
    }
    for (const z of [flangeZ, -flangeZ]) {
      mesh.box(length, 0.022, 0.07, {at: [0, axisY + 0.02, z]});
      mesh.box(length, 0.022, 0.07, {at: [0, axisY - 0.14, z]});
    }

    // 롤러. 축 끝은 프레임 웨브에 묻히므로 뚜껑을 그리지 않는다 — 보이지 않는 면에
    // 정점의 절반을 쓰는 셈이 된다.
    mesh.material('metal');
    const rollerCount = Math.min(MAX_ROLLERS, Math.max(1, Math.floor(length / pitch)));
    const step = length / rollerCount;
    for (let i = 0; i < rollerCount; i++) {
      mesh.cylinder(rollerR, rollerR, width + 0.03, {
        at: [-length / 2 + step * (i + 0.5), axisY, 0],
        rotation: {x: Math.PI / 2},
        segments: 10,
        caps: false,
      });
    }

    // 스탠드. 간격으로 개수를 정하되 양 끝은 반드시 세운다 — 끝이 뜨면 라인이
    // 허공에서 시작하는 것처럼 보인다.
    const legCount = Math.min(MAX_LEGS, Math.max(2, Math.round(length / spacing) + 1));
    const legHeight = Math.max(0.1, axisY - 0.16);
    for (let i = 0; i < legCount; i++) {
      const x = -length / 2 + (length * i) / (legCount - 1);
      const inset = i === 0 ? 0.07 : i === legCount - 1 ? -0.07 : 0;
      mesh.material('frame');
      for (const z of [frameZ, -frameZ]) {
        mesh.box(0.06, legHeight, 0.06, {at: [x + inset, legHeight / 2, z]});
      }
      // 가로 타이와 받침판. 다리 두 개를 묶어야 한 스탠드로 읽힌다.
      mesh.box(0.045, 0.045, width + 0.02, {at: [x + inset, legHeight * 0.32, 0]});
      mesh.material('metal');
      mesh.box(0.14, 0.02, width + 0.16, {at: [x + inset, 0.01, 0]});
    }

    // 양 끝 바깥면의 식별 띠. 통로 쪽으로 튀어나온 끝이 실제로 정강이를 치는 자리다.
    mesh.material('warning');
    for (const z of [frameZ + 0.024, -frameZ - 0.024]) {
      for (const x of [-length / 2 + 0.14, length / 2 - 0.14]) {
        mesh.box(Math.min(0.26, length * 0.2), 0.07, 0.012, {at: [x, axisY - 0.06, z]});
      }
    }

    return mesh.finish();
  },
};

export default conveyorRoller;
