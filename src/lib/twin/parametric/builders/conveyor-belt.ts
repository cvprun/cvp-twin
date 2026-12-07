import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 직선 벨트 컨베이어.
 *
 * 길이 방향은 +X, 폭은 Z, 바닥은 y = 0 이다. 이 규약을 모든 빌더가 공유해서,
 * 에디터가 회전만으로 설비를 라인에 이어 붙일 수 있다.
 */
const conveyorBelt: ParametricBuilder = {
  id: 'conveyor-belt',
  nameKey: 'conveyorBelt',
  category: 'conveyor',
  tags: ['conveyor', 'belt', 'transport'],
  anim: [{name: 'speed', kind: 'beltScroll'}],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 6,
      min: 0.5,
      max: 40,
      step: 0.1,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 0.6,
      min: 0.2,
      max: 2.5,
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
    legSpacing: {
      kind: 'number',
      labelKey: 'legSpacing',
      default: 2,
      min: 0.5,
      max: 8,
      step: 0.1,
      unit: 'm',
    },
    guardRails: {kind: 'boolean', labelKey: 'guardRails', default: true},
  },
  build(params: ParamValues) {
    const length = num(params.length, 6);
    const width = num(params.width, 0.6);
    const height = num(params.height, 0.8);
    const spacing = num(params.legSpacing, 2);
    const rails = bool(params.guardRails, true);

    const mesh = new MeshBuilder();
    const beltTop = height;
    const frameY = height - 0.09;
    const railZ = width / 2 + 0.03;

    // 벨트 면. 이 면이 흐르는 것이 컨베이어의 전부라 별도 재질로 둔다 —
    // 뷰어가 speed 바인딩을 걸 표면을 재질로 찾는다.
    mesh.material('belt').box(length, 0.04, width, {at: [0, beltTop, 0]});

    // 양쪽 프레임 보.
    mesh.material('frame');
    for (const z of [railZ, -railZ]) {
      mesh.box(length, 0.14, 0.06, {at: [0, frameY, z]});
    }

    // 다리. 간격으로 개수를 정하되 양 끝은 반드시 세운다 — 간격만 보고 배치하면
    // 긴 컨베이어의 끝이 허공에 뜬 것처럼 보인다.
    const legCount = Math.max(2, Math.round(length / Math.max(spacing, 0.5)) + 1);
    const legHeight = height - 0.16;
    for (let i = 0; i < legCount; i++) {
      const x = -length / 2 + (length * i) / (legCount - 1);
      // 끝 다리는 프레임 안쪽으로 조금 들인다.
      const inset = i === 0 ? 0.06 : i === legCount - 1 ? -0.06 : 0;
      for (const z of [railZ, -railZ]) {
        mesh.box(0.06, legHeight, 0.06, {at: [x + inset, legHeight / 2, z]});
      }
      mesh.box(0.14, 0.02, width + 0.16, {at: [x + inset, 0.01, 0]});
    }

    // 구동·종동 롤러. 축이 Z 를 향하도록 눕힌다.
    mesh.material('metal');
    for (const x of [-length / 2, length / 2]) {
      mesh.cylinder(0.06, 0.06, width + 0.04, {
        at: [x, beltTop - 0.02, 0],
        rotation: {x: Math.PI / 2},
        segments: 16,
      });
    }

    if (rails) {
      mesh.material('warning');
      for (const z of [railZ + 0.02, -railZ - 0.02]) {
        mesh.box(length, 0.05, 0.03, {at: [0, beltTop + 0.14, z]});
        for (const x of [-length / 2 + 0.1, length / 2 - 0.1]) {
          mesh.box(0.03, 0.16, 0.03, {at: [x, beltTop + 0.07, z]});
        }
      }
    }

    return mesh.finish();
  },
};

export default conveyorBelt;
