import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 비전 센서 포스트. 웨이트 베이스 + 마스트 + 수평 암 + 센서 헤드.
 *
 * 운영자가 카메라를 가장 많이 거는 노드라, 헤드가 어디를 보는지가 실루엣에서
 * 바로 읽혀야 한다. 그래서 렌즈는 예외 없이 +X 면에 붙인다 — 모든 빌더가 +X 를
 * 진행 방향으로 쓰므로, 포스트를 라인 옆에 세우고 회전만 주면 렌즈가 컨베이어를
 * 향한다. 좌표계가 곧 조준선이 되는 셈이다.
 */
const sensorPost: ParametricBuilder = {
  id: 'sensor-post',
  nameKey: 'sensorPost',
  category: 'sensor',
  tags: ['sensor', 'camera', 'inspection', 'vision'],
  params: {
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 1.8,
      min: 0.3,
      max: 4,
      step: 0.05,
      unit: 'm',
    },
    armLength: {
      kind: 'number',
      labelKey: 'armLength',
      default: 0.4,
      min: 0,
      max: 1.5,
      step: 0.05,
      unit: 'm',
    },
    tilt: {
      kind: 'number',
      labelKey: 'tilt',
      default: -20,
      min: -60,
      max: 30,
      step: 1,
      unit: 'deg',
    },
    headSize: {
      kind: 'number',
      labelKey: 'headSize',
      default: 0.1,
      min: 0.04,
      max: 0.3,
      step: 0.01,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const height = num(params.height, 1.8);
    const armLength = num(params.armLength, 0.4);
    const tilt = num(params.tilt, -20);
    const headSize = num(params.headSize, 0.1);

    const mesh = new MeshBuilder();
    const baseTop = 0.09;
    const mastHeight = Math.max(0.06, height - baseTop);
    const mastCentre = baseTop + mastHeight / 2;

    // 베이스 플레이트와 주물 웨이트. 카메라는 미세하게라도 흔들리면 검사 이미지가
    // 흐려지므로, 현장 포스트는 마스트보다 발이 훨씬 무겁고 넓다.
    mesh.material('metal');
    mesh.box(0.34, 0.02, 0.34, {at: [0, 0.01, 0]});
    mesh.cylinder(0.13, 0.16, baseTop - 0.02, {
      at: [0, baseTop / 2 + 0.01, 0],
      segments: 16,
    });
    for (const x of [-0.13, 0.13]) {
      for (const z of [-0.13, 0.13]) {
        mesh.cylinder(0.014, 0.014, 0.03, {at: [x, 0.025, z], segments: 8});
      }
    }
    // 지게차 통로 옆에 서는 물건이라 발목에 경고 밴드를 두른다.
    mesh.material('warning');
    mesh.cylinder(0.158, 0.158, 0.025, {at: [0, 0.045, 0], segments: 16, caps: false});

    // 마스트는 알루미늄 프로파일 각관. 홈 한 줄만 넣어도 압출 프로파일로 읽힌다.
    mesh.material('frame');
    mesh.box(0.07, mastHeight, 0.07, {at: [0, mastCentre, 0]});
    mesh.box(0.012, mastHeight - 0.04, 0.03, {
      at: [0.037, mastCentre, 0],
      material: 'accent',
    });
    mesh.box(0.09, 0.014, 0.09, {
      at: [0, baseTop + mastHeight + 0.007, 0],
      material: 'metal',
    });
    mesh.cylinder(0.013, 0.013, mastHeight * 0.86, {
      at: [-0.048, baseTop + mastHeight * 0.43, 0],
      segments: 8,
      caps: false,
      material: 'rubber',
    });

    const bodyLength = headSize * 1.8;
    // 암 길이가 0 이어도 붐을 완전히 없애지는 않는다. 헤드를 마스트에 겹쳐 놓으면
    // 렌즈가 기둥에 파묻혀 어디를 보는지 알 수 없어지므로, 최소한 헤드 반쪽만큼은
    // 앞으로 물려 둔다.
    const hasArm = armLength >= 0.05;
    const headX = hasArm ? armLength : 0.05 + bodyLength / 2;
    mesh.material('frame');
    mesh.box(headX + 0.07, 0.05, 0.05, {at: [headX / 2, height - 0.03, 0]});
    if (hasArm) {
      mesh.extrude(
        [
          [0, 0],
          [0, -0.14],
          [0.14, 0],
        ],
        0.03,
        {at: [0.035, height - 0.055, 0], material: 'metal'}
      );
    }

    const tiltRad = (tilt * Math.PI) / 180;
    const forward: [number, number, number] = [Math.cos(tiltRad), Math.sin(tiltRad), 0];
    const up: [number, number, number] = [-Math.sin(tiltRad), Math.cos(tiltRad), 0];
    // 큰 헤드를 낮은 포스트에 달면 렌즈가 바닥을 뚫는다. 에셋은 y = 0 위에 앉아
    // 있어야 에디터 스냅이 성립하므로 아래로만 잘라 막는다.
    const headY = Math.max(headSize * 0.9 + 0.03, height - 0.09 - headSize / 2);
    const at = (fwd: number, vert: number): [number, number, number] => [
      headX + forward[0] * fwd + up[0] * vert,
      headY + forward[1] * fwd + up[1] * vert,
      0,
    ];

    // 헤드 마운트. 틸트 축이 여기 있다는 것을 보여줘야 각도 파라미터가 납득된다.
    mesh.material('metal');
    mesh.box(0.05, 0.07, 0.06, {at: [headX, height - 0.055, 0]});

    mesh.material('frame');
    mesh.box(bodyLength, headSize, headSize * 0.95, {
      at: at(0, 0),
      rotation: {z: tiltRad},
    });
    // 선바이저. 역광에서 렌즈를 가리는 실제 부속이자, 헤드의 앞뒤를 한눈에 알려준다.
    mesh.box(bodyLength * 1.15, 0.008, headSize * 1.1, {
      at: at(0.02, headSize / 2 + 0.006),
      rotation: {z: tiltRad},
      material: 'metal',
    });
    mesh.cylinder(headSize * 0.42, headSize * 0.46, headSize * 0.5, {
      at: at(bodyLength / 2 + headSize * 0.25, 0),
      rotation: {z: tiltRad - Math.PI / 2},
      segments: 20,
      caps: false,
      material: 'metal',
    });
    mesh.cylinder(headSize * 0.36, headSize * 0.36, 0.006, {
      at: at(bodyLength / 2 + headSize * 0.46, 0),
      rotation: {z: tiltRad - Math.PI / 2},
      segments: 20,
      material: 'glass',
    });
    mesh.box(0.014, 0.01, 0.014, {
      at: at(-bodyLength * 0.3, headSize / 2 + 0.005),
      rotation: {z: tiltRad},
      material: 'accent',
    });
    mesh.cylinder(0.012, 0.012, 0.05, {
      at: at(-bodyLength / 2 - 0.02, 0),
      rotation: {z: tiltRad - Math.PI / 2},
      segments: 10,
      material: 'rubber',
    });

    return mesh.finish();
  },
};

export default sensorPost;
