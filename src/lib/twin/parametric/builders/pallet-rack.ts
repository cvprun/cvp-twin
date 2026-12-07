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
    const postD = 0.075;
    const xs = Array.from({length: bays + 1}, (_, i) => -totalWidth / 2 + i * bayWidth);

    // 업라이트 프레임. 베이 사이의 프레임은 두 베이가 공유하므로 bays + 1 개다. 기둥과 래싱이 한 몸(용접 프레임)이라
    // 같은 색으로 칠하고, 빔만 주황으로 갈라 "어디에 팔레트가 얹히는가" 가 멀리서도 읽히게 한다.
    mesh.material('accent');
    const laceBottom = Math.min(0.15, totalHeight * 0.1);
    const laceTop = totalHeight - Math.min(0.1, totalHeight * 0.05);
    // 래싱은 실물처럼 대략 1 m 간격의 지그재그. 단 높이와 무관하게 프레임 높이로 정해야 단을 바꿔도 같은 랙으로 보인다.
    const panels = Math.max(2, Math.round((laceTop - laceBottom) / 1.0));
    const innerZ = depth / 2 - postD / 2;
    for (const x of xs) {
      for (const z of [-depth / 2, depth / 2]) {
        mesh.box(post, totalHeight, postD, {at: [x, totalHeight / 2, z]});
      }
      // 아래 · 위 수평재와 사이의 사선재. 랙이 앞뒤로 흔들리지 않게 잡는 실제 부재라, 빠지면 창고 씬이 곧바로
      // 종이 모형처럼 보인다.
      for (const y of [laceBottom, laceTop]) {
        mesh.box(0.03, 0.03, innerZ * 2, {at: [x, y, 0]});
      }
      for (let k = 0; k < panels; k++) {
        const y0 = laceBottom + ((laceTop - laceBottom) * k) / panels;
        const y1 = laceBottom + ((laceTop - laceBottom) * (k + 1)) / panels;
        const side = k % 2 === 0 ? 1 : -1;
        mesh.beam([x, y0, -side * innerZ], [x, y1, side * innerZ], 0.026, {
          depth: 0.026,
        });
      }
    }

    // 단마다 앞뒤 스텝 빔. 팔레트가 실제로 올라앉는 부재다. 데크는 빔 턱에 얹히는 와이어 메시 판으로, 가운데
    // 받침 채널 하나가 있어야 얇은 판이 아니라 짐을 받는 데크로 읽힌다.
    for (let level = 1; level <= levels; level++) {
      const y = level * levelHeight;
      for (let bay = 0; bay < bays; bay++) {
        const cx = -totalWidth / 2 + bay * bayWidth + bayWidth / 2;
        mesh.material('safety');
        for (const z of [-depth / 2 + 0.03, depth / 2 - 0.03]) {
          mesh.box(bayWidth - post, 0.11, 0.05, {at: [cx, y - 0.05, z]});
        }
        if (decking) {
          mesh.material('metal');
          mesh.box(bayWidth - post - 0.04, 0.012, depth - 0.1, {
            at: [cx, y + 0.011, 0],
          });
          mesh.box(0.05, 0.03, depth - 0.12, {at: [cx, y - 0.01, 0]});
        }
      }
    }

    // 바닥 앵커 플레이트.
    mesh.material('steel');
    for (const x of xs) {
      for (const z of [-depth / 2, depth / 2]) {
        mesh.box(post + 0.06, 0.012, postD + 0.07, {at: [x, 0.006, z]});
      }
    }

    // 통로(+Z) 쪽 기둥 보호대 — 지게차가 가장 자주 들이받는 자리라 현장에는 노란 가드가 거의 늘 둘러져 있다.
    // 검은 띠를 두 줄 감아 "충돌 주의" 로 읽히게 한다.
    const guardH = Math.min(0.4, totalHeight * 0.3);
    const guardW = post + 0.05;
    const guardD = postD + 0.05;
    for (const x of xs) {
      const at: [number, number, number] = [x, 0.012 + guardH / 2, depth / 2 + 0.012];
      mesh.box(guardW, guardH, guardD, {at, material: 'warning'});
      for (const t of [0.3, 0.7]) {
        mesh.box(guardW + 0.003, guardH * 0.14, guardD + 0.003, {
          at: [x, 0.012 + guardH * t, at[2]],
          material: 'rubber',
        });
      }
    }

    return mesh.finish();
  },
};

export default palletRack;
