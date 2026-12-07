import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 팔레트 랙. 베이(가로 칸) × 레벨(단)로 자란다.
 *
 * 창고를 채우는 물건이라 개수가 곧 규모다. 랙 하나를 통째로 모델링해 두면
 * 현장마다 칸 수가 달라 못 쓰는데, 여기서는 칸을 세는 것이 파라미터다.
 */
const palletRack: ParametricBuilder = {
  id: 'pallet-rack',
  nameKey: 'palletRack',
  category: 'storage',
  tags: ['rack', 'warehouse', 'storage', 'pallet'],
  params: {
    bays: {kind: 'integer', labelKey: 'bays', default: 3, min: 1, max: 20},
    levels: {kind: 'integer', labelKey: 'levels', default: 3, min: 1, max: 8},
    bayWidth: {
      kind: 'number',
      labelKey: 'bayWidth',
      default: 2.7,
      min: 1,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    depth: {
      kind: 'number',
      labelKey: 'depth',
      default: 1.1,
      min: 0.6,
      max: 2,
      step: 0.05,
      unit: 'm',
    },
    levelHeight: {
      kind: 'number',
      labelKey: 'levelHeight',
      default: 1.6,
      min: 0.8,
      max: 3,
      step: 0.1,
      unit: 'm',
    },
    decking: {kind: 'boolean', labelKey: 'decking', default: true},
  },
  build(params: ParamValues) {
    const bays = int(params.bays, 3);
    const levels = int(params.levels, 3);
    const bayWidth = num(params.bayWidth, 2.7);
    const depth = num(params.depth, 1.1);
    const levelHeight = num(params.levelHeight, 1.6);
    const decking = bool(params.decking, true);

    const mesh = new MeshBuilder();
    const totalWidth = bays * bayWidth;
    const totalHeight = levels * levelHeight;
    const post = 0.09;

    // 기둥 프레임. 베이 사이의 기둥은 두 베이가 공유하므로 bays + 1 개다.
    mesh.material('frame');
    for (let i = 0; i <= bays; i++) {
      const x = -totalWidth / 2 + i * bayWidth;
      for (const z of [-depth / 2, depth / 2]) {
        mesh.box(post, totalHeight, post, {at: [x, totalHeight / 2, z]});
      }
      // 기둥 사이 사선 브레이스. 랙이 앞뒤로 흔들리지 않게 잡는 실제 부재라,
      // 빠지면 창고 씬이 곧바로 종이 모형처럼 보인다.
      mesh.material('metal');
      for (let level = 0; level < levels; level++) {
        const y = level * levelHeight + levelHeight / 2;
        mesh.box(0.04, 0.04, Math.hypot(depth, levelHeight) * 0.9, {
          at: [x, y, 0],
          rotation: {x: Math.atan2(levelHeight, depth) * (level % 2 === 0 ? 1 : -1)},
        });
      }
      mesh.material('frame');
    }

    // 단마다 앞뒤 빔. 팔레트가 실제로 올라앉는 부재다.
    for (let level = 1; level <= levels; level++) {
      const y = level * levelHeight;
      for (let bay = 0; bay < bays; bay++) {
        const cx = -totalWidth / 2 + bay * bayWidth + bayWidth / 2;
        mesh.material('accent');
        for (const z of [-depth / 2 + 0.03, depth / 2 - 0.03]) {
          mesh.box(bayWidth - post, 0.11, 0.05, {at: [cx, y - 0.05, z]});
        }
        if (decking) {
          mesh.material('metal');
          mesh.box(bayWidth - post - 0.04, 0.02, depth - 0.1, {at: [cx, y + 0.01, 0]});
        }
      }
    }

    // 바닥 앵커 플레이트.
    mesh.material('metal');
    for (let i = 0; i <= bays; i++) {
      const x = -totalWidth / 2 + i * bayWidth;
      for (const z of [-depth / 2, depth / 2]) {
        mesh.box(post + 0.08, 0.015, post + 0.08, {at: [x, 0.008, z]});
      }
    }

    return mesh.finish();
  },
};

export default palletRack;
