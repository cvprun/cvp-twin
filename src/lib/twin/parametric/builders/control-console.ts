import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 조작 콘솔 / HMI 페데스탈 — 토킥을 둔 판금 함체, 사람 쪽으로 기운 조작면(표시등 · 셀렉터 · 비상정지),
 * 뒤쪽 기둥에 단 모니터.
 *
 * 사람이 서서 라인을 조작하는 자리다. 경사 상판이 이 물건의 정체성이라
 * (workbench 의 평평한 상판과 구분되는 지점) 각도를 눈에 띄게 주고, 조작면이 앞(+Z, 사람이 서는 쪽)을
 * 보게 앞단을 낮춘다. 모니터는 검은 베젤에 꺼진 화면(`screen` 재질)만 둔다 — 영상 자리(`mesh.screen`)를
 * 새로 열면 문서 형식이 바뀌므로 하지 않는다.
 */
const controlConsole: ParametricBuilder = {
  id: 'control-console',
  nameKey: 'controlConsole',
  category: 'sensor',
  tags: ['console', 'hmi', 'operator', 'panel', 'control'],
  params: {
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 1.1,
      min: 0.6,
      max: 2.4,
      step: 0.05,
      unit: 'm',
    },
    screens: {kind: 'integer', labelKey: 'screens', default: 2, min: 1, max: 4},
  },
  build(params: ParamValues) {
    const width = num(params.width, 1.1);
    const screens = Math.min(4, int(params.screens, 2));

    const depth = 0.6;
    const bodyH = 0.95;
    const hz = depth / 2;
    const deskTilt = 0.32;
    const bodyD = depth * 0.9;
    const bodyZ = -depth * 0.03;
    const front = bodyZ + bodyD / 2;

    const mesh = new MeshBuilder();

    // 하부 함체 — 앞으로 약간 들어간 발끝 공간(토킥)이 있어야 사람이 붙어 선다.
    mesh.bevelBox(width, bodyH - 0.12, bodyD, {
      at: [0, 0.12 + (bodyH - 0.12) / 2, bodyZ],
      bevel: 0.015,
      material: 'housing',
    });
    mesh.box(width * 0.96, 0.12, depth * 0.72, {
      at: [0, 0.06, -depth * 0.1],
      material: 'steel',
    });
    // 앞문 둘 — 가운데 이음매, 손잡이, 아랫단 통풍 슬롯. 큰 앞면이 빈 판으로 남지 않게 한다.
    const doorH = bodyH - 0.12 - 0.1;
    const doorY = 0.12 + 0.05 + doorH / 2;
    mesh.material('steel');
    mesh.box(0.006, doorH, 0.004, {at: [0, doorY, front + 0.001]});
    for (const s of [-1, 1]) {
      mesh.box(0.016, 0.12, 0.008, {
        at: [s * 0.04, doorY + doorH * 0.2, front + 0.004],
        material: 'chrome',
      });
      for (let k = 0; k < 3; k++) {
        mesh.box(width * 0.28, 0.01, 0.004, {
          at: [s * width * 0.25, 0.2 + k * 0.03, front + 0.001],
        });
      }
    }

    // 뒷문 — 이음매 둘, 잠금 손잡이, 명판, 바닥 쪽 케이블 글랜드. 배선 점검은 뒤에서 한다.
    const back = bodyZ - bodyD / 2;
    for (const s of [-1, 1]) {
      mesh.box(0.004, doorH, 0.004, {
        at: [s * (width / 2 - 0.05), doorY, back - 0.001],
      });
    }
    mesh.box(0.018, 0.1, 0.008, {
      at: [width / 2 - 0.1, doorY + doorH * 0.2, back - 0.004],
      material: 'chrome',
    });
    mesh.box(0.12, 0.07, 0.003, {
      at: [0, doorY + doorH * 0.3, back - 0.0015],
      material: 'metal',
    });
    mesh.cylinder(0.022, 0.026, 0.01, {
      at: [-width / 2 + 0.12, 0.2, back - 0.005],
      rotation: {x: Math.PI / 2},
      segments: 10,
      material: 'rubber',
    });

    // 경사 조작면 — 버튼·셀렉터가 놓이는 판. 앞단이 낮고 윗면이 사람(+Z)을 본다.
    const deskC: [number, number, number] = [0, bodyH + 0.06, hz * 0.28];
    const n = [0, Math.cos(deskTilt), Math.sin(deskTilt)];
    const d = [0, -Math.sin(deskTilt), Math.cos(deskTilt)];
    const tilt = {x: deskTilt};
    /** 조작면 위의 점 — x 는 가로, v 는 앞(+)뒤(−), lift 는 면에서 뜬 높이. */
    const onDesk = (x: number, v: number, lift: number): [number, number, number] => [
      x,
      deskC[1] + n[1] * (0.03 + lift) + d[1] * v,
      deskC[2] + n[2] * (0.03 + lift) + d[2] * v,
    ];
    const deskD = depth * 0.55;
    // 받침 쐐기 — 기운 조작면의 뒷단 밑을 함체 윗면까지 메운다. 없으면 판이 함체 위에 떠 보인다.
    // 단면은 YZ 평면의 삼각형이고 X 로 압출한다(로컬 x → 월드 −z).
    const under = (v: number) => [
      deskC[2] - n[2] * 0.03 + d[2] * v,
      deskC[1] - n[1] * 0.03 + d[1] * v,
    ];
    const [backZ, backY] = under(-deskD / 2 + 0.01);
    const meetZ = under((deskC[1] - n[1] * 0.03 - bodyH) / -d[1])[0];
    if (backY > bodyH + 0.005 && meetZ > backZ) {
      mesh.extrude(
        [
          [-backZ, bodyH],
          [-backZ, backY],
          [-meetZ, bodyH],
        ],
        width - 0.03,
        {at: [0, 0, 0], rotation: {y: Math.PI / 2}, material: 'housing'}
      );
    }
    mesh.bevelBox(width, 0.06, deskD, {
      at: deskC,
      rotation: tilt,
      bevel: 0.012,
      material: 'steel',
    });
    mesh.box(width - 0.08, 0.002, deskD - 0.08, {
      at: onDesk(0, -0.01, 0.001),
      rotation: tilt,
      material: 'housing',
    });
    // 앞단 손목 받침 — 고무 띠.
    mesh.box(width, 0.03, 0.04, {
      at: onDesk(0, deskD / 2 - 0.02, 0.005),
      rotation: tilt,
      material: 'rubber',
    });

    // 표시등 한 줄 + 셀렉터 한 줄 + 비상정지. 버튼은 조작면 법선을 따라 선다.
    for (let i = 0; i < 4; i++) {
      const x = -width * 0.3 + (i * width * 0.52) / 3;
      mesh.cylinder(0.016, 0.016, 0.012, {
        at: onDesk(x, -0.08, 0.008),
        rotation: tilt,
        segments: 10,
        material: i === 3 ? 'signal' : 'led',
      });
      mesh.cylinder(0.024, 0.024, 0.008, {
        at: onDesk(x, 0.02, 0.006),
        rotation: tilt,
        segments: 10,
        material: 'chrome',
      });
      mesh.box(0.012, 0.024, 0.04, {
        at: onDesk(x, 0.02, 0.022),
        rotation: tilt,
        material: 'rubber',
      });
    }
    // 비상정지 — 노란 칼라 위의 붉은 버섯. 모든 비상정지는 같은 색이다.
    const estopX = width * 0.38;
    mesh.cylinder(0.05, 0.05, 0.006, {
      at: onDesk(estopX, -0.02, 0.003),
      rotation: tilt,
      segments: 16,
      material: 'warning',
    });
    mesh.lathe(
      [
        [0.02, 0],
        [0.02, 0.014],
        [0.036, 0.016],
        [0.04, 0.024],
        [0.034, 0.034],
        [0, 0.038],
      ],
      {
        at: onDesk(estopX, -0.02, 0.006),
        rotation: tilt,
        segments: 14,
        crease: 50,
        material: 'signal',
      }
    );

    // 모니터 — 뒤쪽 기둥에 VESA 판으로 물린다. 대수만큼 좌우로 나눠 배치한다.
    const screenW = Math.min(0.42, (width * 0.94) / screens);
    const monitorY = bodyH + 0.5;
    const monitorZ = -hz * 0.6;
    const face = 0.18;
    const monitorN = [0, -Math.sin(face), Math.cos(face)];
    for (let i = 0; i < screens; i++) {
      const x = -width * 0.47 + screenW * (i + 0.5);
      mesh.material('steel');
      mesh.box(0.05, monitorY - bodyH, 0.04, {
        at: [x, bodyH + (monitorY - bodyH) / 2, monitorZ - 0.05],
      });
      mesh.box(0.1, 0.012, 0.08, {at: [x, bodyH + 0.006, monitorZ - 0.05]});
      mesh.box(0.08, 0.08, 0.02, {
        at: [x, monitorY, monitorZ - 0.03],
        rotation: {x: face},
      });
      mesh.bevelBox(screenW * 0.92, screenW * 0.6, 0.04, {
        at: [x, monitorY, monitorZ],
        rotation: {x: face},
        bevel: 0.006,
        material: 'rubber',
      });
      mesh.box(screenW * 0.84, screenW * 0.52, 0.004, {
        at: [x, monitorY + monitorN[1] * 0.02, monitorZ + monitorN[2] * 0.02],
        rotation: {x: face},
        material: 'screen',
      });
    }

    return mesh.finish();
  },
};

export default controlConsole;
