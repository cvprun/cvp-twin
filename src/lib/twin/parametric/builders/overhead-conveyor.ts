import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 천장 트롤리 컨베이어.
 *
 * 도장·조립 라인에서 부품을 매달아 나르는 설비다. 레일은 머리 위에 있고 짐은
 * 행어에 매달려 작업 높이(≈ 1 m)로 내려온다 — 캔버스의 흐름 표시자가 노드
 * 기준 y = 1.0 에 놓이므로, 행어 고리를 그 높이에 맞추면 표시자가 곧 매달린
 * 부품처럼 흐른다. 캔버스를 고치지 않고 규약에 맞춘 것이다.
 *
 * 모습은 H 형강 기둥이 받치는 I 형 레일이다. 트롤리는 하부 플랜지 위를 바퀴로 타고,
 * 트롤리들을 잇는 구동 체인이 플랜지 밑을 지난다. 레일 한 곳을 감싼 캐터필러 구동부와
 * 그 위의 모터가 이 설비가 움직이는 물건임을 알린다. 레일 끝은 노랑·검정 스토퍼로 막는다.
 */
const overheadConveyor: ParametricBuilder = {
  id: 'overhead-conveyor',
  nameKey: 'overheadConveyor',
  category: 'conveyor',
  tags: ['conveyor', 'overhead', 'trolley', 'monorail', 'paint'],
  anim: [{name: 'speed', kind: 'beltScroll'}],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 8,
      min: 3,
      max: 30,
      step: 0.5,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 2.6,
      min: 2,
      max: 5,
      step: 0.1,
      unit: 'm',
    },
    hangers: {kind: 'integer', labelKey: 'hangers', default: 5, min: 2, max: 14},
  },
  build(params: ParamValues) {
    const length = num(params.length, 8);
    const railY = num(params.height, 2.6);
    const hangers = Math.min(14, int(params.hangers, 5));

    const hx = length / 2;
    const beamH = 0.22;
    const flangeT = 0.02;
    const flangeW = 0.16;
    const webT = 0.012;
    const railTop = railY + beamH / 2;
    const railBottom = railY - beamH / 2;
    const flangeTop = railBottom + flangeT;
    // 행어 고리가 닿는 높이. 흐름 표시자와 같은 자리다.
    const carrierY = 1;

    const mesh = new MeshBuilder();

    // 지지 기둥 — 바닥에서 레일까지 서는 H 형강. 플랜지가 레일 방향(X)을 보고 서서
    // 옆에서 보면 넓은 면, 정면에서 보면 H 단면이 읽힌다.
    // 가운데 기둥은 행어 사이 경계로 옮긴다 — 행어 봉이 기둥을 꿰뚫어 보이지 않게.
    const posts = Math.max(2, Math.round(length / 3.5) + 1);
    const pitch = length / hangers;
    const postXs: number[] = [];
    for (let i = 0; i < posts; i++) {
      const ideal = -hx + 0.2 + (i * (length - 0.4)) / (posts - 1);
      const inner = i > 0 && i < posts - 1;
      const k = Math.min(hangers - 1, Math.max(1, Math.round((ideal + hx) / pitch)));
      postXs.push(inner && pitch >= 0.6 ? -hx + k * pitch : ideal);
    }
    const baseT = 0.02;
    const capT = 0.015;
    const postH = railBottom - capT - baseT;
    const postY = baseT + postH / 2;
    mesh.material('frame');
    for (const x of postXs) {
      for (const dx of [-0.054, 0.054]) {
        mesh.box(0.012, postH, 0.12, {at: [x + dx, postY, 0]});
      }
      mesh.box(0.096, postH, 0.01, {at: [x, postY, 0]});
    }
    // 베이스 판 · 머리 판과 앵커 볼트 너트. 판은 바닥과 레일에 기둥을 물리는 자리다.
    mesh.material('steel');
    for (const x of postXs) {
      mesh.box(0.264, baseT, 0.264, {at: [x, baseT / 2, 0]});
      mesh.box(0.18, capT, 0.18, {at: [x, railBottom - capT / 2, 0]});
    }
    mesh.material('chrome');
    for (const x of postXs) {
      for (const [dx, dz] of [
        [0.1, 0.1],
        [-0.1, 0.1],
        [0.1, -0.1],
        [-0.1, -0.1],
      ]) {
        mesh.box(0.022, 0.03, 0.022, {at: [x + dx, baseT + 0.015, dz]});
      }
    }

    // I 형 레일 — 상·하 플랜지와 웨브. 트롤리 바퀴가 하부 플랜지를 탄다.
    mesh.material('steel');
    mesh.box(length, flangeT, flangeW, {at: [0, railTop - flangeT / 2, 0]});
    mesh.box(length, beamH - flangeT * 2, webT, {at: [0, railY, 0]});
    mesh.box(length, flangeT, flangeW, {at: [0, railBottom + flangeT / 2, 0]});

    // 트롤리 — 하부 플랜지 위 웨브 양옆을 타는 바퀴 둘, 플랜지 가장자리를 돌아 내려오는
    // 브래킷 판 둘, 그 밑을 잇는 요크. 요크에 구동 체인과 행어 봉이 물린다.
    const wheelR = 0.04;
    const wheelY = flangeTop + wheelR;
    const wheelZ = webT / 2 + 0.022;
    const plateZ = flangeW / 2 + 0.012;
    const yokeY = railBottom - 0.05;
    const hangerXs: number[] = [];
    for (let i = 0; i < hangers; i++) {
      hangerXs.push(-hx + (length * (i + 0.5)) / hangers);
    }
    mesh.material('metal');
    for (const x of hangerXs) {
      for (const zs of [1, -1]) {
        mesh.box(0.1, wheelY + 0.025 - (yokeY - 0.015), 0.008, {
          at: [x, (wheelY + 0.025 + yokeY - 0.015) / 2, zs * plateZ],
        });
      }
      mesh.box(0.1, 0.03, plateZ * 2 + 0.008, {at: [x, yokeY, 0]});
    }
    mesh.material('steel');
    for (const x of hangerXs) {
      for (const zs of [1, -1]) {
        mesh.cylinder(wheelR, wheelR, 0.03, {
          at: [x, wheelY, zs * wheelZ],
          rotation: {x: Math.PI / 2},
          segments: 8,
        });
      }
    }
    mesh.material('chrome');
    for (const x of hangerXs) {
      mesh.cylinder(0.008, 0.008, plateZ * 2 + 0.01, {
        at: [x, wheelY, 0],
        rotation: {x: Math.PI / 2},
        segments: 6,
        caps: false,
      });
      // 행어 봉 — 요크에서 고리까지.
      const rodTop = yokeY - 0.015;
      const rodBottom = carrierY + 0.07;
      mesh.cylinder(0.012, 0.012, rodTop - rodBottom, {
        at: [x, (rodTop + rodBottom) / 2, 0],
        segments: 8,
        caps: false,
      });
    }

    // 구동 체인 — 요크 사이를 잇는다. 레일 밑을 따라 끊김 없이 흘러 트롤리들이 한 줄로 묶인
    // 것이 보인다.
    mesh.material('steel');
    mesh.box(length - 0.1, 0.022, 0.024, {at: [0, yokeY, 0]});

    // 고리 — 부품이 걸리는 자리라 눈에 띄어야 한다. 위가 트인 갈고리 꼴이다.
    mesh.material('accent');
    for (const x of hangerXs) {
      mesh.torus(0.055, 0.011, {
        at: [x, carrierY, 0],
        rotation: {z: Math.PI / 2},
        arc: 300,
        segments: 10,
        tubeSegments: 5,
      });
      mesh.box(0.05, 0.03, 0.03, {at: [x, carrierY + 0.065, 0]});
    }

    // 캐터필러 구동부 — 레일 한 토막을 감싸는 외함과 그 위의 모터. 기둥과 행어에서 가장
    // 먼 자리를 훑어 찾는다 — 기둥 위에 얹히면 받침과 겹치고, 트롤리 위에 얹히면 행어 봉이
    // 외함을 뚫고 나온다.
    let driveX = 0;
    let driveLen = 0;
    for (let x = -hx + 0.5; x <= hx - 0.5; x += 0.05) {
      const toPost = Math.min(...postXs.map(p => Math.abs(p - x)));
      const toHanger = Math.min(...hangerXs.map(h => Math.abs(h - x)));
      const room = Math.min(0.7, toPost * 2 - 0.3, toHanger * 2 - 0.16);
      if (room > driveLen + 1e-6) {
        driveLen = room;
        driveX = x;
      }
    }
    if (driveLen > 0.3) {
      const top = railTop + 0.006;
      const bottom = railBottom - 0.09;
      mesh.material('housing');
      mesh.bevelBox(driveLen, top - bottom, 0.24, {
        at: [driveX, (top + bottom) / 2, 0],
        bevel: 0.015,
      });
      // 모터는 레일 방향으로 누워 외함 위에 앉는다.
      const motorR = 0.042;
      const motorLen = Math.min(0.3, driveLen * 0.6);
      mesh.lathe(
        [
          [0.046, 0],
          [motorR, 0.008],
          [motorR, motorLen * 0.8],
        ],
        {
          at: [driveX - motorLen / 2, top + motorR, 0],
          rotation: {z: -Math.PI / 2},
          segments: 12,
        }
      );
      mesh.lathe(
        [
          [motorR - 0.003, motorLen * 0.8],
          [motorR - 0.003, motorLen],
          [0, motorLen + 0.008],
        ],
        {
          at: [driveX - motorLen / 2, top + motorR, 0],
          rotation: {z: -Math.PI / 2},
          segments: 12,
          material: 'steel',
        }
      );
      // 점검 덮개 이음매 — 외함 옆면의 가는 홈.
      mesh.material('steel');
      for (const zs of [1, -1]) {
        mesh.box(0.006, top - bottom - 0.04, 0.004, {
          at: [driveX, (top + bottom) / 2, zs * 0.121],
        });
      }
    }

    // 레일 끝단 스토퍼 — 노랑·검정을 엇갈려 칠한 완충판.
    const stopH = beamH * 0.8;
    const bands = 4;
    for (const [parity, key] of [
      [0, 'warning'],
      [1, 'rubber'],
    ] as const) {
      mesh.material(key);
      for (const sx of [1, -1]) {
        for (let k = parity; k < bands; k += 2) {
          mesh.box(0.05, stopH / bands, 0.24, {
            at: [sx * (hx - 0.025), railY - stopH / 2 + (stopH / bands) * (k + 0.5), 0],
          });
        }
      }
    }

    return mesh.finish();
  },
};

export default overheadConveyor;
