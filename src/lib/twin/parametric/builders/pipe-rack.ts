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
 *
 * 기둥과 보는 H 형강, 기둥 밑은 콘크리트 기초 위의 베이스 플레이트다. 가운데 베이에는 길이
 * 방향 X 가새가 들어간다 — 포탈 프레임은 옆으로는 서지만 길이 방향으로는 가새가 잡아 준다.
 * 배관은 프레임마다 슈 위에 앉는다.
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
    const frameXs = Array.from({length: bays + 1}, (_, i) => -hx + i * bayWidth);

    // 단 높이 — 최상단이 height 다. 아래로 균등하게 내려온다.
    const tierY: number[] = [];
    for (let t = 0; t < tiers; t++) {
      tierY.push(height - ((tiers - 1 - t) * (height - 1.4)) / Math.max(1, tiers));
    }

    // 기초 — 지면 위로 올라온 콘크리트 받침. 발자국은 이전의 바닥판과 같다.
    const footing = colW * 2.2;
    const footH = Math.min(0.3, height * 0.05);
    const plateT = 0.03;
    const colBase = footH + plateT;
    mesh.material('concrete');
    for (const x of frameXs) {
      for (const z of [hz, -hz]) {
        mesh.box(footing, footH, footing, {at: [x, footH / 2, z]});
      }
    }
    mesh.material('metal');
    for (const x of frameXs) {
      for (const z of [hz, -hz]) {
        mesh.box(colW * 1.5, plateT, colW * 1.5, {at: [x, footH + plateT / 2, z]});
      }
    }

    // H 형강 기둥 — 플랜지가 Z 를 보고 웨브가 프레임 면(YZ)에 눕는다. 보가 플랜지에 물린다.
    const tf = Math.max(0.016, colW * 0.08);
    const tw = Math.max(0.012, colW * 0.05);
    const colH = height - colBase;
    mesh.material('steel');
    for (const x of frameXs) {
      for (const z of [hz, -hz]) {
        for (const dz of [colW / 2 - tf / 2, -(colW / 2 - tf / 2)]) {
          mesh.box(colW, colH, tf, {at: [x, colBase + colH / 2, z + dz]});
        }
        mesh.box(tw, colH, colW - tf * 2, {at: [x, colBase + colH / 2, z]});
      }
    }

    // 단 보 — 기둥 사이를 가로지르는 I 형강과 어깨의 니 브레이스. 니 브레이스가 없으면 문틀처럼 보인다.
    const bf = colW * 0.85;
    const bt = Math.max(0.014, beamH * 0.09);
    for (const x of frameXs) {
      for (const y of tierY) {
        const span = width + colW;
        mesh.box(bf, bt, span, {at: [x, y - bt / 2, 0]});
        mesh.box(bf, bt, span, {at: [x, y - beamH + bt / 2, 0]});
        mesh.box(tw, beamH - bt * 2, width - colW, {at: [x, y - beamH / 2, 0]});
        const knee = Math.min(0.5, beamH * 1.6);
        for (const side of [1, -1]) {
          mesh.beam(
            [x, y - beamH - knee, side * (hz - colW / 2)],
            [x, y - beamH, side * (hz - colW / 2 - knee)],
            0.07,
            {depth: colW * 0.6}
          );
        }
      }
    }

    // 세로 방향 연결보 — 프레임끼리 묶어 준다.
    for (const y of tierY) {
      for (const z of [hz, -hz]) {
        mesh.box(length, 0.14, colW * 0.8, {at: [0, y - beamH - 0.07, z]});
      }
    }
    // 가운데 베이의 X 가새 — 첫 단 아래에서 기둥 양옆에 앵글 둘.
    const braceBay = Math.floor(bays / 2);
    const bx0 = frameXs[braceBay] + colW / 2;
    const bx1 = frameXs[braceBay + 1] - colW / 2;
    const by0 = colBase + 0.3;
    const by1 = tierY[0] - beamH - 0.14;
    if (by1 - by0 > 0.6) {
      for (const z of [hz, -hz]) {
        mesh.beam([bx0, by0, z], [bx1, by1, z], 0.08, {depth: 0.08});
        mesh.beam([bx0, by1, z], [bx1, by0, z], 0.08, {depth: 0.08});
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
      const runs: {
        y: number;
        z: number;
        radius: number;
        material: 'metal' | 'accent' | 'warning';
      }[] = [];
      for (let t = 0; t < tiers; t++) {
        // 최상단은 케이블 트레이 자리라 배관을 한 줄 덜 얹는다.
        const count = t === tiers - 1 && tiers > 1 ? lanes - 1 : lanes;
        for (let i = 0; i < count; i++) {
          const k = (i * 7 + t * 3) % 5;
          const radius = maxRadius * (0.55 + 0.45 * (k / 4));
          // 유체 구분색은 몇 본에만 — 다 칠하면 무지개가 된다.
          const material = i % 3 === 1 ? 'accent' : k === 0 ? 'warning' : 'metal';
          runs.push({
            y: tierY[t] + radius + 0.03,
            z: -hz + 0.25 + (i + 0.5) * pitch,
            radius,
            material,
          });
        }
      }
      for (const key of ['metal', 'accent', 'warning'] as const) {
        mesh.material(key);
        for (const run of runs.filter(p => p.material === key)) {
          mesh.cylinder(run.radius, run.radius, length, {
            at: [0, run.y, run.z],
            rotation: {z: Math.PI / 2},
            segments: 16,
          });
        }
      }
      // 슈 — 프레임마다 관 밑에 앉는 받침. 관이 보 위에 떠 있지 않고 무엇에 앉아 있는지 보인다.
      mesh.material('metal');
      for (const x of frameXs) {
        for (const run of runs) {
          mesh.box(0.24, 0.03 + run.radius * 0.3, Math.max(0.04, run.radius * 0.7), {
            at: [x, run.y - run.radius * 0.85 - 0.015, run.z],
          });
        }
      }

      // 최상단 케이블 트레이 — U 채널과 그 안의 케이블 다발.
      const trayZ = hz - 0.45;
      const trayY = tierY[tiers - 1] + 0.1;
      mesh.box(length, 0.03, 0.5, {at: [0, trayY, trayZ]});
      for (const dz of [0.25, -0.25]) {
        mesh.box(length, 0.12, 0.03, {at: [0, trayY + 0.06, trayZ + dz]});
      }
      mesh.material('rubber');
      mesh.bevelBox(length - 0.1, 0.07, 0.4, {
        at: [0, trayY + 0.05, trayZ],
        bevel: 0.025,
      });
    }

    return mesh.finish();
  },
};

export default pipeRack;
