import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 캔틸레버 랙(장척물 보관).
 *
 * 파이프·형강·목재처럼 긴 물건은 팔레트 랙에 들어가지 않는다 — 기둥 한 줄에
 * 외팔 암만 뻗은 이 형태가 그 답이다. 암이 한쪽으로만 나오므로 벽을 등지고
 * 서고, 그래서 통로 폭 검토에서 팔레트 랙과 다르게 읽힌다.
 */
const cantileverRack: ParametricBuilder = {
  id: 'cantilever-rack',
  nameKey: 'cantileverRack',
  category: 'storage',
  tags: ['rack', 'cantilever', 'long-goods', 'pipe', 'lumber'],
  params: {
    bays: {kind: 'integer', labelKey: 'bays', default: 3, min: 1, max: 8},
    levels: {kind: 'integer', labelKey: 'levels', default: 3, min: 1, max: 6},
    armLength: {
      kind: 'number',
      labelKey: 'armLength',
      default: 1.2,
      min: 0.6,
      max: 2.4,
      step: 0.1,
      unit: 'm',
    },
    bayWidth: {
      kind: 'number',
      labelKey: 'bayWidth',
      default: 1.5,
      min: 0.8,
      max: 3,
      step: 0.1,
      unit: 'm',
    },
    levelHeight: {
      kind: 'number',
      labelKey: 'levelHeight',
      default: 0.8,
      min: 0.4,
      max: 1.6,
      step: 0.05,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const bays = Math.min(8, int(params.bays, 3));
    const levels = Math.min(6, int(params.levels, 3));
    const armLength = num(params.armLength, 1.2);
    const bayWidth = num(params.bayWidth, 1.5);
    const levelHeight = num(params.levelHeight, 0.8);

    const columnW = 0.14;
    const baseLen = armLength * 1.15;
    const height = 0.12 + levels * levelHeight + 0.2;
    const totalZ = (bays - 1) * bayWidth;

    const mesh = new MeshBuilder();

    for (let bay = 0; bay < bays; bay++) {
      const z = -totalZ / 2 + bay * bayWidth;

      // 베이스 — 암이 한쪽으로만 뻗으니 받침도 그쪽으로 길게 나온다. 이 비대칭이
      // 캔틸레버 랙이 넘어지지 않는 이유이자 알아보는 단서다.
      mesh.material('frame');
      mesh.box(baseLen, 0.12, 0.24, {at: [baseLen / 2 - columnW, 0.06, z]});
      mesh.material('metal');
      for (const t of [0.25, 0.9]) {
        mesh.box(0.12, 0.03, 0.3, {at: [baseLen * t - columnW, 0.005, z]});
      }

      // 기둥.
      mesh.material('frame');
      mesh.box(columnW, height, 0.16, {at: [0, height / 2, z]});

      // 외팔 암 — 끝이 약간 들려 있어야 장척물이 굴러 떨어지지 않는다.
      for (let level = 0; level < levels; level++) {
        const y = 0.12 + (level + 1) * levelHeight;
        mesh.material('accent');
        mesh.box(armLength, 0.09, 0.12, {
          at: [columnW / 2 + armLength / 2, y, z],
        });
        // 사선 브레이스.
        mesh.material('metal');
        const braceLen = Math.hypot(armLength * 0.6, levelHeight * 0.5);
        mesh.box(braceLen, 0.05, 0.08, {
          at: [columnW / 2 + armLength * 0.3, y - levelHeight * 0.25, z],
          rotation: {z: Math.atan2(levelHeight * 0.5, armLength * 0.6)},
        });
        // 끝단 스토퍼.
        mesh.material('warning');
        mesh.box(0.07, 0.16, 0.12, {
          at: [columnW / 2 + armLength - 0.035, y + 0.12, z],
        });
      }
    }

    // 베이 사이를 잇는 상부 타이 빔 — 여러 베이가 한 랙이라는 것을 보여 준다.
    if (bays > 1) {
      mesh.material('frame');
      mesh.box(0.1, 0.1, totalZ, {at: [0, height - 0.05, 0]});
      mesh.box(0.1, 0.1, totalZ, {at: [0, 0.12 + levelHeight * 0.5, 0]});
    }

    return mesh.finish();
  },
};

export default cantileverRack;
