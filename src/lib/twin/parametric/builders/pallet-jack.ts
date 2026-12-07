import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

const RAD = Math.PI / 180;

/**
 * 핸드 팔레트 트럭(하이 리프트).
 *
 * 포크가 +X 로 뻗고 조향부·핸들이 뒤(−X)에 있다. 수동 장비라 구동 채널이 없다 —
 * 씬에서 이 물건의 역할은 "여기서 사람이 팔레트를 옮긴다"는 표시이고, 그건
 * 정적 실루엣으로 충분하다. 핸들 각도만 파라미터로 둔 이유는 세워 둔 것과
 * 눕혀 둔 것이 현장에서 전혀 다른 상태(주차 / 사용 중)를 뜻하기 때문이다.
 */
const palletJack: ParametricBuilder = {
  id: 'pallet-jack',
  nameKey: 'palletJack',
  category: 'vehicle',
  tags: ['pallet-jack', 'hand-truck', 'manual', 'logistics'],
  params: {
    forkLength: {
      kind: 'number',
      labelKey: 'forkLength',
      default: 1.15,
      min: 0.8,
      max: 2,
      step: 0.05,
      unit: 'm',
    },
    handleAngle: {
      kind: 'number',
      labelKey: 'handleAngle',
      default: 65,
      min: 0,
      max: 90,
      step: 5,
      unit: 'deg',
    },
  },
  build(params: ParamValues) {
    const forkLength = num(params.forkLength, 1.15);
    const handleAngle = num(params.handleAngle, 65) * RAD;

    const tineZ = 0.27;
    const tineW = 0.16;
    const bladeT = 0.05;
    const loadR = 0.04;
    const steerR = 0.09;
    // 포크 상면 높이는 실물 규격(EUR 팔레트 진입고)이라 파라미터로 열지 않는다.
    const bladeY = 0.085;

    const mesh = new MeshBuilder();

    // 포크 두 갈래 — 앞끝이 얇아지는 테이퍼가 팔레트로 파고드는 물건임을 말해 준다.
    mesh.material('metal');
    for (const z of [tineZ, -tineZ]) {
      mesh.box(forkLength * 0.82, bladeT, tineW, {
        at: [forkLength * 0.41, bladeY, z],
      });
      mesh.extrude(
        [
          [0, -bladeT / 2],
          [forkLength * 0.18, -bladeT / 2 + 0.012],
          [forkLength * 0.18, bladeT / 2 - 0.012],
          [0, bladeT / 2],
        ],
        tineW,
        {at: [forkLength * 0.82, bladeY, z], rotation: {x: Math.PI / 2}}
      );
      // 로드 롤러 — 포크 끝 안쪽에 숨어 있다.
      mesh.material('rubber');
      mesh.cylinder(loadR, loadR, 0.05, {
        at: [forkLength * 0.78, loadR, z],
        rotation: {x: Math.PI / 2},
        segments: 10,
      });
      mesh.material('metal');
    }

    // 포크를 잇는 프레임과 유압 본체.
    mesh.box(0.16, 0.09, tineZ * 2 + tineW, {at: [0.02, bladeY, 0]});
    mesh.material('frame');
    mesh.box(0.26, 0.3, 0.3, {at: [-0.15, 0.18, 0]});
    mesh.material('metal');
    mesh.cylinder(0.05, 0.055, 0.34, {at: [-0.15, 0.34, 0], segments: 12});

    // 조향륜 — 굵은 한 쌍이 본체 아래에 붙는다.
    mesh.material('rubber');
    for (const z of [0.09, -0.09]) {
      mesh.cylinder(steerR, steerR, 0.06, {
        at: [-0.15, steerR, z],
        rotation: {x: Math.PI / 2},
        segments: 14,
      });
    }

    // 틸러(핸들) — 조향 본체에서 각도만큼 뒤로 눕는다. 0° 면 수직으로 선다.
    const pivot: [number, number, number] = [-0.15, 0.42, 0];
    const armLen = 1.05;
    const dirX = -Math.sin(handleAngle);
    const dirY = Math.cos(handleAngle);
    mesh.material('metal');
    mesh.cylinder(0.028, 0.032, armLen, {
      at: [pivot[0] + (dirX * armLen) / 2, pivot[1] + (dirY * armLen) / 2, 0],
      rotation: {z: handleAngle},
      segments: 10,
    });
    // 그립 — 핸들 끝을 가로지르는 T 자. 이것이 없으면 단순한 막대다.
    mesh.material('rubber');
    mesh.cylinder(0.03, 0.03, 0.34, {
      at: [pivot[0] + dirX * armLen, pivot[1] + dirY * armLen, 0],
      rotation: {x: Math.PI / 2, z: handleAngle},
      segments: 10,
    });
    // 펌프 레버.
    mesh.material('warning');
    mesh.box(0.05, 0.03, 0.16, {
      at: [pivot[0] + dirX * armLen * 0.82, pivot[1] + dirY * armLen * 0.82, 0.1],
      rotation: {z: handleAngle},
    });

    return mesh.finish();
  },
};

export default palletJack;
