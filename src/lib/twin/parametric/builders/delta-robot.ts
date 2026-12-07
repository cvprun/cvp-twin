import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {planeDir, step, type P3} from '@/lib/twin/parametric/builders/arm-chain';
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
 * 델타 셀이 그렇듯 4기둥 지지 프레임(테두리 보 + 십자 보)을 에셋에 포함하고, 로봇
 * 본체(경고 노랑 주물 하우징 + 감속기 · 모터 셋)는 십자 보 아래에 매달린다. 구동은 `lift`(0..1 행정) 하나다: 이펙터가 중심축 위만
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

    // 지지 프레임 — 각관 4기둥 + 상부 테두리 보 + 십자 보. 통판 상판이면 탁자로
    // 읽히고 로봇이 어디에 매달렸는지가 가려진다.
    const colOffset = width / 2 - colT / 2;
    const colH = height - topT;
    const corners = [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const;
    for (const [sx, sz] of corners) {
      const [x, z] = [sx * colOffset, sz * colOffset];
      mesh.material('steel');
      mesh.box(colT * 1.6, 0.02, colT * 1.6, {at: [x, 0.01, z]});
      mesh.material('frame');
      mesh.bevelBox(colT, colH - 0.02, colT, {
        at: [x, 0.02 + (colH - 0.02) / 2, z],
        bevel: colT * 0.08,
      });
      // 모서리 가셋 — 기둥과 테두리 보를 잇는 삼각판. 문형 프레임이 흔들리지 않는 이유다.
      for (const [dx, dz] of [
        [-sx, 0],
        [0, -sz],
      ] as const) {
        const g = Math.min(0.22, width * 0.12);
        mesh.extrude(
          [
            [0, 0],
            [0, -g],
            [g, 0],
          ],
          0.012,
          {
            at: [x + (dx * colT) / 2, colH, z + (dz * colT) / 2],
            rotation: {y: Math.atan2(-dz, dx)},
            material: 'frame',
          }
        );
      }
    }
    mesh.material('frame');
    for (const side of [1, -1]) {
      mesh.box(width, topT, colT, {at: [0, height - topT / 2, side * colOffset]});
      mesh.box(colT, topT, width - colT * 2, {
        at: [side * colOffset, height - topT / 2, 0],
      });
    }
    mesh.box(width - colT * 2, topT * 0.8, colT * 0.8, {
      at: [0, height - topT * 0.4, 0],
    });
    mesh.box(colT * 0.8, topT * 0.8, width - colT * 2, {
      at: [0, height - topT * 0.4, 0],
    });

    // 로봇 본체 — 십자 보에 행어 3개로 매달린 주물 하우징. 감속기 셋이 위로
    // 솟고, 그 위에 모터가 선다.
    const plateTop = baseY + basePlateT;
    const hangerTop = height - topT * 0.8;
    const hangerLen = hangerTop - plateTop;
    mesh.material('metal');
    for (let k = 0; k < 3; k++) {
      const azimuth = (30 + k * 120) * RAD;
      const at = step(
        [0, plateTop + hangerLen / 2, 0],
        [Math.cos(azimuth), 0, -Math.sin(azimuth)],
        baseRadius * 0.9
      );
      mesh.box(0.04 * width, hangerLen, 0.04 * width, {at, rotation: {y: azimuth}});
    }
    mesh.material('steel');
    mesh.cylinder(baseRadius * 1.02, baseRadius * 1.02, 0.012 * height, {
      at: [0, hangerTop - 0.006 * height, 0],
      segments: 20,
    });
    const shellR = baseRadius + 0.06 * width;
    mesh.material('warning');
    mesh.lathe(
      [
        [0, baseY - basePlateT * 0.3],
        [shellR * 0.82, baseY - basePlateT * 0.3],
        [shellR, baseY + basePlateT * 0.25],
        [shellR, plateTop],
        [shellR * 0.86, plateTop + basePlateT * 0.6],
        [0, plateTop + basePlateT * 0.6],
      ],
      {segments: 20, crease: 35}
    );

    // 암 3조 — 감속기 · 모터 + 상완 + 평행 로드 쌍. 자세가 대칭이라 세 조가
    // 방위각만 다르다.
    const effTopY = baseY - depth;
    const ballR = 0.018 * width;
    for (let k = 0; k < 3; k++) {
      const azimuth = k * 120 * RAD;
      const out: P3 = [Math.cos(azimuth), 0, -Math.sin(azimuth)];
      const tangent: P3 = [-Math.sin(azimuth), 0, -Math.cos(azimuth)];

      // 감속기(하우징과 한 몸) + 옆으로 누운 모터. 위로 세우면 십자 보에 닿는다.
      const podAt = step([0, plateTop + 0.025 * height, 0], out, baseRadius * 0.72);
      mesh.material('warning');
      mesh.bevelBox(0.1 * width, 0.05 * height, 0.14 * width, {
        at: podAt,
        rotation: {y: azimuth},
        bevel: 0.012 * width,
      });
      const motorR = Math.min(0.026 * width, 0.02 * height);
      mesh.material('steel');
      mesh.cylinderBetween(
        step(podAt, tangent, 0.07 * width),
        step(podAt, tangent, 0.13 * width),
        motorR,
        {segments: 14}
      );
      mesh.material('rubber');
      mesh.cylinderBetween(
        step(podAt, tangent, 0.13 * width),
        step(podAt, tangent, 0.145 * width),
        motorR * 0.65,
        {segments: 10}
      );

      // 상완 — 피벗에서 바깥-아래로 θ 만큼. planeDir(azimuth, θ+90°) 가 그
      // 방향이라 링크 상자 회전도 같은 각으로 끝난다. 피벗 허브는 감속기 출력축이다.
      const pivot = step([0, baseY, 0], out, baseRadius);
      const armDir = planeDir(azimuth, theta + Math.PI / 2);
      const elbow = step(pivot, armDir, armLen);
      mesh.material('steel');
      mesh.cylinderBetween(
        step(pivot, tangent, -0.04 * width),
        step(pivot, tangent, 0.04 * width),
        0.03 * width,
        {segments: 12}
      );
      mesh.material('warning');
      mesh.bevelBox(0.035 * width, armLen, 0.05 * width, {
        at: step(pivot, armDir, armLen / 2),
        rotation: {y: azimuth + Math.PI / 2, x: theta + Math.PI / 2},
        bevel: 0.008 * width,
      });
      // 팔꿈치 가로대 — 두 로드의 볼 조인트를 받친다.
      mesh.material('metal');
      mesh.cylinderBetween(
        step(elbow, tangent, -0.03 * width - ballR),
        step(elbow, tangent, 0.03 * width + ballR),
        0.01 * width,
        {segments: 8}
      );

      // 평행 로드 쌍(탄소 섬유) — 팔꿈치와 이펙터 부착점을 그대로 잇는다. 양끝 볼
      // 조인트가 병렬 링크임을 드러낸다.
      const attach = step([0, effTopY, 0], out, effRadius);
      for (const side of [1, -1]) {
        const a = step(elbow, tangent, 0.03 * width * side);
        const b = step(attach, tangent, 0.03 * width * side);
        mesh.cylinderBetween(a, b, 0.009 * width, {
          segments: 8,
          caps: false,
          material: 'rubber',
        });
        for (const p of [a, b]) {
          mesh.sphere(ballR, {at: p, segments: 6, rings: 3, material: 'chrome'});
        }
      }
      mesh.material('metal');
      mesh.cylinderBetween(
        step(attach, tangent, -0.03 * width - ballR),
        step(attach, tangent, 0.03 * width + ballR),
        0.01 * width,
        {segments: 8}
      );
    }

    // 4축 텔레스코픽 회전축 — 본체 중심에서 이펙터까지. 델타 픽커의 네 번째 축이자,
    // 세 팔 한가운데의 빈자리를 채우는 실루엣이다.
    const shaftMid = baseY - basePlateT * 0.3 - depth * 0.45;
    mesh.cylinderBetween(
      [0, baseY - basePlateT * 0.3, 0],
      [0, shaftMid, 0],
      0.014 * width,
      {
        segments: 10,
        material: 'steel',
      }
    );
    mesh.cylinderBetween([0, shaftMid + 0.01, 0], [0, effTopY, 0], 0.008 * width, {
      segments: 8,
      material: 'chrome',
    });

    // 이펙터 플랫폼 + 도구(아래 방향 고정 — 델타에는 손목이 없다).
    mesh.material('metal');
    mesh.cylinder(effRadius + 0.03 * width, effRadius + 0.03 * width, platformT, {
      at: [0, effTopY - platformT / 2, 0],
      segments: 18,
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
