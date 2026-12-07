import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {
  eulerOf,
  planeDir,
  step,
  type P3,
} from '@/lib/twin/parametric/builders/arm-chain';
import {
  TOOL_OPTIONS,
  appendEndEffector,
  toolParam,
  toolSpan,
} from '@/lib/twin/parametric/builders/end-effector';
import {num, pick} from '@/lib/twin/parametric/builders/shared';

const RAD = Math.PI / 180;

/**
 * 델타(병렬) 픽킹 로봇.
 *
 * 천장 매달림형이라 그대로는 "설비는 y=0 위" 규약을 못 지킨다 — 그래서 실제
 * 델타 셀이 그렇듯 4기둥 지지 프레임을 에셋에 포함하고, 로봇 본체는 프레임
 * 상판 아래에 매달린다. 구동은 `lift`(0..1 행정) 하나다: 이펙터가 중심축 위만
 * 오르내리는 대칭 자세라 세 암의 각이 전부 같고, 그 각은 행정에서 닫힌식으로
 * 역산된다(결정적·순수). 로드는 팔꿈치·이펙터 끝점 사이를 그대로 잇기 때문에
 * 어떤 행정에서도 이음새가 벌어질 수 없다.
 */
const deltaRobot: ParametricBuilder = {
  id: 'delta-robot',
  nameKey: 'deltaRobot',
  category: 'robot',
  tags: ['robot', 'delta', 'parallel', 'picker'],
  anim: [{name: 'lift', kind: 'lift'}],
  params: {
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 1.6,
      min: 1,
      max: 3,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 2.2,
      min: 1.5,
      max: 3.5,
      step: 0.1,
      unit: 'm',
    },
    armLength: {
      kind: 'number',
      labelKey: 'armLength',
      default: 0.45,
      min: 0.3,
      max: 0.8,
      step: 0.05,
      unit: 'm',
    },
    lift: {
      kind: 'number',
      labelKey: 'lift',
      default: 0.3,
      min: 0,
      max: 1,
      step: 0.01,
    },
    tool: toolParam('suction'),
  },
  build(params: ParamValues) {
    const width = num(params.width, 1.6);
    const height = num(params.height, 2.2);
    const armLen = num(params.armLength, 0.45);
    const lift = Math.min(1, Math.max(0, num(params.lift, 0.3)));
    const tool = pick(params.tool, TOOL_OPTIONS, 'suction');

    const colT = 0.05 * width;
    const topT = 0.05 * height;
    const baseY = 0.85 * height;
    const basePlateT = 0.03 * height;
    const baseRadius = 0.2 * width;
    const effRadius = 0.07 * width;
    const dr = baseRadius - effRadius;
    // 로드가 어떤 암 각도에서도 닿도록 길이를 도달 한계(dr + L1)보다 길게 잡는다.
    const rodLen = 1.3 * (dr + armLen);
    const platformT = 0.02 * height;
    const toolScale = 0.3 * width;

    /** 암 각 θ(수평 아래) → 이펙터 상판의 베이스 아래 깊이. 단조 증가다. */
    const depthAt = (theta: number): number =>
      armLen * Math.sin(theta) +
      Math.sqrt(Math.max(0, rodLen ** 2 - (dr + armLen * Math.cos(theta)) ** 2));

    // 행정 창: 위는 암 5°, 아래는 암 80° 또는 바닥 여유 중 먼저 오는 쪽.
    // 프레임이 짧고 암이 긴 극단 조합에서는 창이 한 점으로 접히기도 하는데,
    // 그때도 바닥 여유가 우선이다 — 로드는 끝점을 잇는 드로잉이라 이 클램프로
    // 지오메트리가 찢어지지는 않는다.
    const floorTarget = 0.03 + platformT + toolSpan(tool, toolScale) + 0.05;
    const depthFloor = baseY - floorTarget;
    const depthHigh = Math.min(depthAt(80 * RAD), depthFloor);
    const depthLow = Math.min(depthAt(5 * RAD), depthHigh);
    const depth = depthLow + lift * (depthHigh - depthLow);

    // 깊이 → 암 각 역산(닫힌식): 2·L1·(dr·cosθ − depth·sinθ) = C 꼴이라
    // θ = acos(C/R) − atan2(depth, dr). 위의 행정 창이 역산 가능 범위를
    // 보장하고, acos 인자 클램프는 극단 조합의 마지막 방어선이다.
    const ikC = rodLen ** 2 - dr ** 2 - armLen ** 2 - depth ** 2;
    const ikR = 2 * armLen * Math.hypot(dr, depth);
    const theta =
      Math.acos(Math.max(-1, Math.min(1, ikR > 1e-9 ? ikC / ikR : 1))) -
      Math.atan2(depth, dr);

    const mesh = new MeshBuilder();

    // 지지 프레임 — 4기둥 + 상판.
    mesh.material('frame');
    const colOffset = width / 2 - colT / 2;
    for (const [sx, sz] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const) {
      mesh.box(colT, height - topT, colT, {
        at: [sx * colOffset, (height - topT) / 2, sz * colOffset],
      });
      mesh.material('metal');
      mesh.box(colT * 1.6, 0.02, colT * 1.6, {
        at: [sx * colOffset, 0.01, sz * colOffset],
      });
      mesh.material('frame');
    }
    mesh.box(width, topT, width, {at: [0, height - topT / 2, 0]});

    // 모터 플레이트 — 상판 아래에 행어 3개로 매달린 고정부.
    const plateTop = baseY + basePlateT;
    const hangerLen = height - topT - plateTop;
    mesh.material('metal');
    for (let k = 0; k < 3; k++) {
      const azimuth = (30 + k * 120) * RAD;
      const at = step(
        [0, plateTop + hangerLen / 2, 0],
        [Math.cos(azimuth), 0, -Math.sin(azimuth)],
        baseRadius * 0.9
      );
      mesh.box(0.05 * width, hangerLen, 0.05 * width, {at, rotation: {y: azimuth}});
    }
    mesh.cylinder(baseRadius + 0.06 * width, baseRadius + 0.06 * width, basePlateT, {
      at: [0, baseY + basePlateT / 2, 0],
      segments: 18,
    });

    // 암 3조 — 모터 포드 + 상완 + 평행 로드 쌍. 자세가 대칭이라 세 조가
    // 방위각만 다르다.
    const effTopY = baseY - depth;
    for (let k = 0; k < 3; k++) {
      const azimuth = k * 120 * RAD;
      const out: P3 = [Math.cos(azimuth), 0, -Math.sin(azimuth)];
      const tangent: P3 = [-Math.sin(azimuth), 0, -Math.cos(azimuth)];

      // 모터 포드.
      mesh.material('accent');
      mesh.box(0.1 * width, 0.05 * height, 0.14 * width, {
        at: step([0, baseY + basePlateT + 0.025 * height, 0], out, baseRadius * 0.75),
        rotation: {y: azimuth},
      });

      // 상완 — 피벗에서 바깥-아래로 θ 만큼. planeDir(azimuth, θ+90°) 가 그
      // 방향이라 링크 상자 회전도 같은 각으로 끝난다.
      const pivot = step([0, baseY, 0], out, baseRadius);
      const armDir = planeDir(azimuth, theta + Math.PI / 2);
      const elbow = step(pivot, armDir, armLen);
      mesh.box(0.035 * width, armLen, 0.05 * width, {
        at: step(pivot, armDir, armLen / 2),
        rotation: {y: azimuth + Math.PI / 2, x: theta + Math.PI / 2},
      });

      // 평행 로드 쌍 — 팔꿈치와 이펙터 부착점을 그대로 잇는다.
      const attach = step([0, effTopY, 0], out, effRadius);
      const run: P3 = [
        attach[0] - elbow[0],
        attach[1] - elbow[1],
        attach[2] - elbow[2],
      ];
      const runLen = Math.hypot(run[0], run[1], run[2]);
      const unit: P3 = [run[0] / runLen, run[1] / runLen, run[2] / runLen];
      const cross: P3 = [
        tangent[1] * unit[2] - tangent[2] * unit[1],
        tangent[2] * unit[0] - tangent[0] * unit[2],
        tangent[0] * unit[1] - tangent[1] * unit[0],
      ];
      const rodRotation = eulerOf({x: tangent, y: unit, z: cross});
      mesh.material('metal');
      for (const side of [1, -1]) {
        mesh.cylinder(0.012 * width, 0.012 * width, runLen, {
          at: step(
            [
              (elbow[0] + attach[0]) / 2,
              (elbow[1] + attach[1]) / 2,
              (elbow[2] + attach[2]) / 2,
            ],
            tangent,
            0.03 * width * side
          ),
          rotation: rodRotation,
          segments: 8,
        });
      }
    }

    // 이펙터 플랫폼 + 도구(아래 방향 고정 — 델타에는 손목이 없다).
    mesh.material('metal');
    mesh.cylinder(effRadius + 0.03 * width, effRadius + 0.03 * width, platformT, {
      at: [0, effTopY - platformT / 2, 0],
      segments: 16,
    });
    appendEndEffector(mesh, tool, {
      at: [0, effTopY - platformT, 0],
      forward: [0, -1, 0],
      lateral: [1, 0, 0],
      rotation: {x: Math.PI},
      scale: toolScale,
    });

    return mesh.finish();
  },
};

export default deltaRobot;
