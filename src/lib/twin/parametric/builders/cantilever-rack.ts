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
    const flange = 0.014;
    const columnD = 0.16;
    const baseH = 0.12;
    const armT = 0.08;

    for (let bay = 0; bay < bays; bay++) {
      const z = -totalZ / 2 + bay * bayWidth;

      // 베이스 — 암이 한쪽으로만 뻗으니 받침도 그쪽으로 길게 나온다. 이 비대칭이
      // 캔틸레버 랙이 넘어지지 않는 이유이자 알아보는 단서다. 기둥과 같은 I 형강이다.
      mesh.material('accent');
      const baseX = baseLen / 2 - columnW;
      for (const y of [flange / 2, baseH - flange / 2]) {
        mesh.box(baseLen, flange, 0.2, {at: [baseX, y, z]});
      }
      mesh.box(baseLen, baseH - flange * 2, 0.012, {at: [baseX, baseH / 2, z]});

      // 기둥 — 앞뒤 플랜지와 웨브. 단면이 I 로 읽혀야 상자 기둥과 달리 "형강 랙" 의 무게가 난다.
      for (const sx of [1, -1]) {
        mesh.box(flange, height - baseH, columnD, {
          at: [sx * (columnW / 2 - flange / 2), baseH + (height - baseH) / 2, z],
        });
      }
      mesh.box(columnW - flange * 2, height - baseH, 0.012, {
        at: [0, baseH + (height - baseH) / 2, z],
      });
      // 기둥과 베이스를 잇는 삼각 보강판. 넘어짐 모멘트가 모이는 자리라 실물에 반드시 있다.
      const gusset = Math.min(0.45, armLength * 0.35, levelHeight * 0.8);
      mesh.extrude(
        [
          [0, 0],
          [gusset, 0],
          [0, gusset],
        ],
        0.012,
        {at: [columnW / 2, baseH, z]}
      );

      mesh.material('steel');
      // 기둥 머리 캡과 바닥 앵커 판.
      mesh.box(columnW + 0.02, 0.012, columnD + 0.02, {at: [0, height - 0.006, z]});
      for (const t of [0.25, 0.9]) {
        mesh.box(0.12, 0.012, 0.3, {at: [baseLen * t - columnW, 0.006, z]});
      }

      // 외팔 암 — 뿌리가 깊고 끝으로 갈수록 얇아지는 테이퍼 형강. 기둥 앞 플랜지에 소켓 판으로 볼트 체결되고,
      // 끝의 스토퍼가 장척물이 굴러 떨어지지 않게 막는다.
      for (let level = 0; level < levels; level++) {
        const y = baseH + (level + 1) * levelHeight;
        const top = y + 0.045;
        const rootH = Math.min(0.15, levelHeight * 0.3);
        const tipH = rootH * 0.5;
        const x0 = columnW / 2;
        mesh.material('safety');
        mesh.extrude(
          [
            [0, -rootH],
            [armLength, -tipH],
            [armLength, 0],
            [0, 0],
          ],
          armT,
          {at: [x0, top, z]}
        );
        mesh.box(0.02, rootH + 0.08, columnD * 0.8, {
          at: [x0 + 0.01, top - rootH / 2, z],
        });
        mesh.box(0.05, 0.155, armT, {
          at: [x0 + armLength - 0.025, top + 0.0775 - tipH * 0.2, z],
        });
        // 암 윗면의 고무 패드 — 강관 · 목재가 미끄러지지 않고 도장이 상하지 않게 덧댄다.
        mesh.material('rubber');
        mesh.box(armLength - 0.1, 0.006, armT - 0.01, {
          at: [x0 + (armLength - 0.05) / 2, top + 0.003, z],
        });
      }
    }

    // 베이 사이의 수평 타이와 X 브레이스 — 기둥 뒤편에서 여러 베이를 한 랙으로 묶는다.
    if (bays > 1) {
      mesh.material('steel');
      const low = baseH + levelHeight * 0.5;
      const high = height - 0.08;
      for (const y of [low, high]) {
        mesh.box(0.06, 0.06, totalZ, {at: [-columnW / 2 + 0.03, y, 0]});
      }
      const x = -columnW / 2 + 0.03;
      for (let bay = 0; bay < bays - 1; bay++) {
        const z0 = -totalZ / 2 + bay * bayWidth + 0.02;
        const z1 = z0 + bayWidth - 0.04;
        mesh.beam([x, low, z0], [x, high, z1], 0.012, {depth: 0.05});
        mesh.beam([x, low, z1], [x, high, z0], 0.012, {depth: 0.05});
      }
    }

    return mesh.finish();
  },
};

export default cantileverRack;
