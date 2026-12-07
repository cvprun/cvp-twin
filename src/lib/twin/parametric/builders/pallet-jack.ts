import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

const RAD = Math.PI / 180;

/**
 * 핸드 팔레트 트럭(하이 리프트).
 *
 * 포크가 +X 로 뻗고 조향부·핸들이 뒤(−X)에 있다. 수동 장비라 구동 채널이 없다 —
 * 씬에서 이 물건의 역할은 "여기서 사람이 팔레트를 옮긴다"는 표시이고, 그건
 * 정적 실루엣으로 충분하다. 핸들 각도만 파라미터로 둔 이유는 세워 둔 것과
 * 눕혀 둔 것이 현장에서 전혀 다른 상태(주차 / 사용 중)를 뜻하기 때문이다.
 *
 * 모습: 주황 C 형 단면 포크 둘(윗판 + 옆 스커트, 끝이 얇아지는 테이퍼, 밑의 탠덤 로드
 * 롤러), 뒤쪽의 강철 조향 헤드와 크롬 램이 보이는 유압 펌프, 고무 조향륜, 그리고
 * D 자 고리 손잡이의 틸러.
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
    const bladeTop = bladeY + bladeT / 2;
    const plateT = 0.012;
    const skirtT = 0.008;
    const straight = forkLength * 0.82;

    const mesh = new MeshBuilder();

    // ── 포크 ──────────────────────────────────────────────
    // 아래가 열린 C 형 단면 — 윗판과 옆 스커트 둘. 앞끝은 얇아지는 테이퍼가 팔레트로
    // 파고드는 물건임을 말해 준다.
    mesh.material('safety');
    for (const z of [tineZ, -tineZ]) {
      mesh.box(straight, plateT, tineW, {at: [straight / 2, bladeTop - plateT / 2, z]});
      for (const side of [1, -1]) {
        mesh.box(straight, bladeT, skirtT, {
          at: [straight / 2, bladeY, z + side * (tineW / 2 - skirtT / 2)],
        });
      }
      // 옆에서 본 쐐기 단면을 Z(포크 폭)로 압출한다 — 밑면은 평평하고 윗면이 끝으로
      // 내려앉는다.
      mesh.extrude(
        [
          [0, -bladeT / 2],
          [forkLength * 0.18, -bladeT / 2 + 0.004],
          [forkLength * 0.18, -bladeT / 2 + 0.018],
          [0, bladeT / 2],
        ],
        tineW,
        {at: [straight, bladeY, z]}
      );
    }
    // 포크 뿌리를 잇는 섀시.
    mesh.bevelBox(0.2, 0.11, tineZ * 2 + tineW, {
      at: [0.02, bladeY + 0.01, 0],
      bevel: 0.015,
    });

    // 로드 롤러 — 포크 끝 안쪽에 앞뒤 둘씩(탠덤) 숨어 있다.
    mesh.material('rubber');
    for (const z of [tineZ, -tineZ]) {
      for (const x of [forkLength * 0.74, forkLength * 0.74 + loadR * 2.3]) {
        mesh.cylinder(loadR, loadR, 0.05, {
          at: [x, loadR, z],
          rotation: {x: Math.PI / 2},
          segments: 10,
        });
      }
    }

    // ── 조향 헤드 · 유압 펌프 ─────────────────────────────
    // 주물 헤드가 조향륜을 품고, 그 위에 펌프 실린더와 크롬 램이 선다. 틸러는 펌프 옆구리의 축 핀에 물린다.
    mesh.material('steel');
    mesh.bevelBox(0.24, 0.2, 0.26, {at: [-0.15, 0.2, 0], bevel: 0.03});
    mesh.lathe(
      [
        [0, 0.3],
        [0.06, 0.3],
        [0.06, 0.34],
        [0.05, 0.36],
        [0.05, 0.46],
        [0, 0.46],
      ],
      {at: [-0.15, 0, 0], segments: 12}
    );
    for (const z of [0.09, -0.09]) {
      mesh.cylinder(steerR * 0.5, steerR * 0.5, 0.064, {
        at: [-0.15, steerR, z],
        rotation: {x: Math.PI / 2},
        segments: 8,
      });
    }
    mesh.material('chrome');
    mesh.cylinder(0.03, 0.03, 0.04, {at: [-0.15, 0.48, 0], segments: 10});
    // 핸들 축 핀.
    mesh.cylinder(0.012, 0.012, 0.16, {
      at: [-0.15, 0.42, 0],
      rotation: {x: Math.PI / 2},
      segments: 8,
    });

    // 조향륜 — 굵은 고무 한 쌍이 헤드 아래에 붙는다.
    mesh.material('rubber');
    for (const z of [0.09, -0.09]) {
      mesh.cylinder(steerR, steerR, 0.06, {
        at: [-0.15, steerR, z],
        rotation: {x: Math.PI / 2},
        segments: 14,
      });
    }

    // ── 틸러(핸들) ────────────────────────────────────────
    // 조향 헤드에서 각도만큼 뒤로 눕는다. 0° 면 수직으로 선다. 끝은 D 자 고리 —
    // 고리 평면은 핸들 방향과 Z 가 이루는 면이고, 그 축은 핸들에 수직인 XY 방향이다.
    const pivot: Vec3 = [-0.15, 0.42, 0];
    const dir: Vec3 = [-Math.sin(handleAngle), Math.cos(handleAngle), 0];
    const along = (t: number): Vec3 => [
      pivot[0] + dir[0] * t,
      pivot[1] + dir[1] * t,
      pivot[2],
    ];
    const tubeLen = 0.86;
    const loopR = 0.12;
    mesh.material('safety');
    // 요크 — 핸들 뿌리를 무는 판 둘.
    for (const z of [0.062, -0.062]) {
      mesh.box(0.08, 0.1, 0.012, {at: [pivot[0], pivot[1], z]});
    }
    mesh.cylinderBetween(pivot, along(tubeLen + 0.01), 0.022, {
      segments: 10,
      caps: false,
    });
    mesh.torus(loopR, 0.016, {
      at: along(tubeLen + loopR),
      rotation: {z: handleAngle - Math.PI / 2},
      segments: 16,
      tubeSegments: 5,
    });
    // 손잡이 그립 — 고리 맨 끝에서 Z 로 걸친 고무 슬리브.
    const gripAt = along(tubeLen + loopR * 2);
    mesh.material('rubber');
    mesh.cylinder(0.022, 0.022, 0.15, {
      at: gripAt,
      rotation: {x: Math.PI / 2},
      segments: 10,
    });
    // 하강 레버 — 고리 안쪽에 걸린 짧은 크롬 손잡이.
    mesh.material('chrome');
    const leverEnd = along(tubeLen + loopR * 1.3);
    mesh.beam(along(tubeLen + 0.02), [leverEnd[0], leverEnd[1], 0.05], 0.014);

    return mesh.finish();
  },
};

export default palletJack;
