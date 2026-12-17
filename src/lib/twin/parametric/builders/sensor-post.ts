import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 비전 센서 포스트. 주물 웨이트 베이스 + 홈 파인 알루미늄 마스트 + 수평 암 + U 브래킷에 물린 센서 헤드.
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
    const mast = 0.07;

    // 베이스 플레이트와 주물 웨이트. 카메라는 미세하게라도 흔들리면 검사 이미지가
    // 흐려지므로, 현장 포스트는 마스트보다 발이 훨씬 무겁고 넓다.
    mesh.bevelBox(0.34, 0.02, 0.34, {
      at: [0, 0.01, 0],
      bevel: 0.006,
      material: 'steel',
    });
    mesh.lathe(
      [
        [0.16, 0.02],
        [0.16, 0.05],
        [0.145, 0.072],
        [0.07, baseTop],
      ],
      {segments: 20, crease: 30, material: 'steel'}
    );
    mesh.material('metal');
    for (const x of [-0.135, 0.135]) {
      for (const z of [-0.135, 0.135]) {
        mesh.cylinder(0.013, 0.013, 0.012, {at: [x, 0.026, z], segments: 6});
      }
    }
    // 지게차 통로 옆에 서는 물건이라 발목에 경고 밴드를 두른다(웨이트 면에서 1.5 mm 띄운다).
    mesh.cylinder(0.1615, 0.1615, 0.022, {
      at: [0, 0.035, 0],
      segments: 20,
      caps: false,
      material: 'warning',
    });

    // 마스트는 알루미늄 압출 프로파일. 네 면의 T 홈(짙은 띠)만 넣어도 프로파일로 읽힌다.
    mesh.material('metal');
    mesh.box(mast, mastHeight, mast, {at: [0, mastCentre, 0]});
    mesh.material('steel');
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      mesh.box(dx ? 0.002 : 0.012, mastHeight - 0.03, dz ? 0.002 : 0.012, {
        at: [(dx * (mast + 0.002)) / 2, mastCentre, (dz * (mast + 0.002)) / 2],
      });
    }
    mesh.box(mast + 0.008, 0.014, mast + 0.008, {
      at: [0, baseTop + mastHeight + 0.007, 0],
      material: 'rubber',
    });
    // 케이블 — 마스트 뒤를 타고 내려와 웨이트로 들어간다.
    mesh.cylinder(0.011, 0.011, mastHeight * 0.86, {
      at: [-0.05, baseTop + mastHeight * 0.43, 0],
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
    mesh.box(headX + 0.07, 0.05, 0.05, {
      at: [headX / 2, height - 0.03, 0],
      material: 'metal',
    });
    mesh.box(headX + 0.05, 0.002, 0.012, {
      at: [headX / 2 + 0.01, height - 0.004, 0],
      material: 'steel',
    });
    // 암을 마스트에 무는 클램프 블록.
    mesh.box(mast + 0.02, 0.07, mast + 0.02, {
      at: [0, height - 0.04, 0],
      material: 'steel',
    });
    if (hasArm) {
      mesh.extrude(
        [
          [0, 0],
          [0, -0.14],
          [0.14, 0],
        ],
        0.012,
        {at: [0.035, height - 0.055, 0], material: 'steel'}
      );
    }

    const tiltRad = (tilt * Math.PI) / 180;
    const forward: [number, number, number] = [Math.cos(tiltRad), Math.sin(tiltRad), 0];
    const up: [number, number, number] = [-Math.sin(tiltRad), Math.cos(tiltRad), 0];
    // 큰 헤드를 낮은 포스트에 달면 렌즈가 바닥을 뚫는다. 에셋은 y = 0 위에 앉아
    // 있어야 에디터 스냅이 성립하므로 아래로만 잘라 막는다. 숙인 헤드는 축을 따라 가장 먼 끝(렌즈 앞 · 글랜드
    // 뒤)이 내려가므로 그 끝이 내려가는 만큼도 띄운다.
    const reach = bodyLength / 2 + headSize * 0.5 + 0.045;
    const tilted =
      Math.abs(Math.sin(tiltRad)) * reach + Math.cos(tiltRad) * (headSize / 2) + 0.03;
    const headY = Math.max(headSize * 0.9 + 0.03, tilted, height - 0.09 - headSize / 2);
    const at = (fwd: number, vert: number): [number, number, number] => [
      headX + forward[0] * fwd + up[0] * vert,
      headY + forward[1] * fwd + up[1] * vert,
      0,
    ];
    const along = {z: tiltRad - Math.PI / 2};
    const halfDepth = (headSize * 0.95) / 2;

    // 틸트 브래킷 — 암 밑의 판에서 내려온 U 자 양 볼이 헤드 옆구리의 축을 문다. 틸트 축이 여기 있다는 것을
    // 보여줘야 각도 파라미터가 납득된다.
    mesh.material('metal');
    mesh.box(0.05, 0.012, headSize * 0.95 + 0.03, {at: [headX, height - 0.061, 0]});
    const cheek = Math.max(0.02, height - 0.067 - headY);
    for (const s of [-1, 1]) {
      mesh.box(0.04, cheek, 0.006, {
        at: [headX, headY + cheek / 2, s * (halfDepth + 0.009)],
      });
    }
    mesh.cylinder(0.012, 0.012, headSize * 0.95 + 0.034, {
      at: [headX, headY, 0],
      rotation: {x: Math.PI / 2},
      segments: 8,
      material: 'chrome',
    });

    // 헤드 — 모서리를 굴린 하우징, 짙은 뒷마개, 선바이저, 렌즈 경통과 유리, 상태등, 케이블 글랜드.
    mesh.bevelBox(bodyLength, headSize, headSize * 0.95, {
      at: at(0, 0),
      rotation: {z: tiltRad},
      bevel: headSize * 0.1,
      material: 'housing',
    });
    mesh.bevelBox(bodyLength * 0.12, headSize * 1.04, headSize, {
      at: at(-bodyLength * 0.45, 0),
      rotation: {z: tiltRad},
      bevel: headSize * 0.06,
      material: 'steel',
    });
    // 선바이저. 역광에서 렌즈를 가리는 실제 부속이자, 헤드의 앞뒤를 한눈에 알려준다.
    mesh.box(bodyLength * 1.15, 0.008, headSize * 1.1, {
      at: at(0.02, headSize / 2 + 0.006),
      rotation: {z: tiltRad},
      material: 'metal',
    });
    const hs = headSize;
    mesh.lathe(
      [
        [hs * 0.46, 0],
        [hs * 0.46, hs * 0.08],
        [hs * 0.41, hs * 0.12],
        [hs * 0.41, hs * 0.4],
        [hs * 0.46, hs * 0.43],
        [hs * 0.46, hs * 0.5],
        [hs * 0.37, hs * 0.5],
      ],
      {
        at: at(bodyLength / 2 - 0.002, 0),
        rotation: along,
        segments: 20,
        material: 'rubber',
      }
    );
    mesh.cylinder(hs * 0.38, hs * 0.38, 0.004, {
      at: at(bodyLength / 2 + hs * 0.48, 0),
      rotation: along,
      segments: 20,
      material: 'glass',
    });
    mesh.box(0.012, 0.006, 0.012, {
      at: at(-bodyLength * 0.2, headSize / 2 + 0.003),
      rotation: {z: tiltRad},
      material: 'led',
    });
    mesh.cylinder(0.012, 0.012, 0.05, {
      at: at(-bodyLength / 2 - 0.02, 0),
      rotation: along,
      segments: 10,
      material: 'rubber',
    });

    return mesh.finish();
  },
};

export default sensorPost;
