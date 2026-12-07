import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 파이프 랙(플랜트 배관 가대).
 *
 * 포탈 프레임을 베이 간격으로 세우고, 단마다 배관을 얹는다. 플랜트 부지에서 가장
 * 긴 구조물이자 배치의 뼈대라, 이것이 서면 나머지 장치의 자리가 정해진다.
 *
 * 최상단은 관습대로 케이블 트레이 몫이다 — 전기와 배관을 같은 단에 얹지 않는 것이
 * 현장 규칙이고, 그 규칙이 실루엣에도 남아야 랙으로 읽힌다.
 */
const pipeRack: ParametricBuilder = {
  id: 'pipe-rack',
  nameKey: 'pipeRack',
  category: 'infrastructure',
  tags: ['pipe', 'rack', 'plant', 'process', 'structure', 'utility'],
  params: {
    bays: {kind: 'integer', labelKey: 'bays', default: 3, min: 1, max: 8},
    bayWidth: {
      kind: 'number',
      labelKey: 'bayWidth',
      default: 6,
      min: 2,
      max: 12,
      step: 0.5,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 4,
      min: 1.5,
      max: 10,
      step: 0.5,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 5,
      min: 2,
      max: 12,
      step: 0.5,
      unit: 'm',
    },
    tiers: {kind: 'integer', labelKey: 'tiers', default: 2, min: 1, max: 4},
    pipes: {kind: 'boolean', labelKey: 'pipes', default: true},
  },
  build(params: ParamValues) {
    const bays = Math.min(8, int(params.bays, 3));
    const bayWidth = num(params.bayWidth, 6);
    const width = num(params.width, 4);
    const height = num(params.height, 5);
    const tiers = Math.min(4, int(params.tiers, 2));
    const pipes = bool(params.pipes, true);

    const mesh = new MeshBuilder();
    const length = bays * bayWidth;
    const hx = length / 2;
    const hz = width / 2;
    const colW = Math.min(0.42, Math.max(0.2, height * 0.06));
    const beamH = Math.min(0.4, Math.max(0.18, width * 0.07));

    // 단 높이 — 최상단이 height 다. 아래로 균등하게 내려온다.
    const tierY: number[] = [];
    for (let t = 0; t < tiers; t++) {
      tierY.push(height - ((tiers - 1 - t) * (height - 1.4)) / Math.max(1, tiers));
    }

    // 포탈 프레임 — 베이 경계마다 한 벌.
    for (let i = 0; i <= bays; i++) {
      const x = -hx + i * bayWidth;
      mesh.material('frame');
      for (const z of [hz, -hz]) {
        mesh.box(colW, height, colW, {at: [x, height / 2, z]});
        mesh.material('metal');
        mesh.box(colW * 2.2, 0.06, colW * 2.2, {at: [x, 0.03, z]});
        mesh.material('frame');
      }
      for (const y of tierY) {
        mesh.box(colW * 0.9, beamH, width + colW, {at: [x, y - beamH / 2, 0]});
        // 니 브레이스 — 기둥과 보가 만나는 어깨. 이게 없으면 문틀처럼 보인다.
        const knee = Math.min(0.5, beamH * 1.6);
        for (const side of [1, -1]) {
          mesh.box(colW * 0.7, 0.07, Math.hypot(knee, knee), {
            at: [x, y - beamH - knee / 2, side * (hz - knee / 2)],
            rotation: {x: (side * Math.PI) / 4},
          });
        }
      }
    }

    // 세로 방향 연결보 — 프레임끼리 묶어 준다.
    mesh.material('frame');
    for (const y of tierY) {
      for (const z of [hz, -hz]) {
        mesh.box(length, 0.14, colW * 0.8, {at: [0, y - beamH - 0.07, z]});
      }
    }

    if (pipes) {
      // 단마다 지름이 섞인 배관 여러 본. 굵기를 결정론적으로 흔들어 두면 같은
      // 랙을 여러 개 놓아도 복사한 티가 덜 난다.
      const lanes = Math.max(2, Math.min(6, Math.floor(width / 0.9)));
      const pitch = (width - 0.5) / lanes;
      // 단 간격이 좁으면 굵은 관이 위 단의 보를 뚫는다. 간격이 지름의 상한이다.
      const gap = tiers > 1 ? tierY[1] - tierY[0] : height;
      const maxRadius = Math.min(0.34, pitch * 0.4, Math.max(0.05, gap * 0.32));
      for (let t = 0; t < tiers; t++) {
        // 최상단은 케이블 트레이 자리라 배관을 한 줄 덜 얹는다.
        const count = t === tiers - 1 && tiers > 1 ? lanes - 1 : lanes;
        for (let i = 0; i < count; i++) {
          const scale = 0.55 + 0.45 * (((i * 7 + t * 3) % 5) / 4);
          const radius = maxRadius * scale;
          const z = -hz + 0.25 + (i + 0.5) * pitch;
          mesh.material(i % 3 === 1 ? 'accent' : 'metal');
          mesh.cylinder(radius, radius, length, {
            at: [0, tierY[t] + radius + 0.03, z],
            rotation: {z: Math.PI / 2},
            segments: 14,
            caps: false,
          });
        }
      }

      // 최상단 케이블 트레이 — U 채널.
      const trayZ = hz - 0.45;
      const trayY = tierY[tiers - 1] + 0.1;
      mesh.material('frame');
      mesh.box(length, 0.03, 0.5, {at: [0, trayY, trayZ]});
      for (const dz of [0.25, -0.25]) {
        mesh.box(length, 0.12, 0.03, {at: [0, trayY + 0.06, trayZ + dz]});
      }
    }

    return mesh.finish();
  },
};

export default pipeRack;
