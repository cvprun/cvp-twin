import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {
  around,
  axisFrame,
  boltCircle,
  handwheel,
  type Axis,
} from '@/lib/twin/parametric/builders/pipe-parts';
import {bool, int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 배관 헤더(매니폴드).
 *
 * 굵은 헤더 하나에서 가지가 여러 갈래로 나간다. 유틸리티 스테이션·분배기·소방
 * 헤더가 전부 이 모양이라, 가짓수와 방향만 바꾸면 대부분의 자리를 덮는다.
 *
 * 헤더는 양 끝이 타원형 헤드로 막힌 관이고 안장 둘에 앉는다. 가지마다 보강 목(웰드올렛) ·
 * 웰드넥 플랜지 · 플랜지형 게이트 밸브가 쌓이고, 밸브 핸드휠은 헤더 굵기 안에서 옆(위 가지) 또는
 * 위(옆 가지)를 본다. 압력계는 반대쪽(-Z) 면에 붙어 어느 쪽이 조작 면인지 정해 준다.
 *
 * 가지는 위(+Y) 또는 옆(+Z)으로 나간다. 아래로 내보내지 않는 이유는 바닥 규약
 * 때문이 아니라 실물이 그렇기 때문이다 — 드레인이 아니면 헤더 아래로는 뽑지 않는다.
 */
const pipeManifold: ParametricBuilder = {
  id: 'pipe-manifold',
  nameKey: 'pipeManifold',
  category: 'infrastructure',
  tags: ['pipe', 'manifold', 'header', 'process', 'plant', 'utility'],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 3,
      min: 1,
      max: 10,
      step: 0.1,
      unit: 'm',
    },
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 0.4,
      min: 0.1,
      max: 1.2,
      step: 0.05,
      unit: 'm',
    },
    branches: {kind: 'integer', labelKey: 'branches', default: 4, min: 2, max: 8},
    branchDiameter: {
      kind: 'number',
      labelKey: 'branchDiameter',
      default: 0.15,
      min: 0.05,
      max: 0.5,
      step: 0.01,
      unit: 'm',
    },
    elevation: {
      kind: 'number',
      labelKey: 'elevation',
      default: 1.2,
      min: 0.3,
      max: 5,
      step: 0.1,
      unit: 'm',
    },
    branchUp: {kind: 'boolean', labelKey: 'branchUp', default: true},
  },
  build(params: ParamValues) {
    const length = num(params.length, 3);
    const diameter = num(params.diameter, 0.4);
    const branches = Math.min(8, int(params.branches, 4));
    const branchDiameter = Math.min(num(params.branchDiameter, 0.15), diameter * 0.85);
    const elevation = num(params.elevation, 1.2);
    const branchUp = bool(params.branchUp, true);

    const mesh = new MeshBuilder();
    const r = diameter / 2;
    const br = branchDiameter / 2;
    const axisY = Math.max(elevation, r + 0.35);
    const shellLen = length * 0.86;
    const hx = shellLen / 2;
    const rise = r * 0.5;
    const alongX = {z: -Math.PI / 2};

    // 가지 배치 — 가지 축(위 또는 +Z)과 밸브 보닛 축(가지와 직교, 조작 면을 본다).
    const step = shellLen / branches;
    const neck = Math.max(0.12, br * 2.2);
    const branchAxis: Axis = branchUp ? 'y' : 'z';
    const bonnetAxis: Axis = branchUp ? 'z' : 'y';
    // 웰드올렛 밑동이 헤더 곡면에 걸치는 깊이. 밑동 가장자리가 헤더 표면에 닿게 잡아 떠 보이지 않는다.
    const base = Math.min(br * 1.45, r * 0.95);
    const root = Math.sqrt(Math.max(0, r * r - base * base)) - 0.002;
    // 가지 끝 — 위 가지는 높이를, 옆 가지는 깊이를 이전 모습과 같게 맞춘다.
    const endT = r * 0.92 + neck + br * (branchUp ? 1.95 : 1.4);
    const valveLen = Math.min(br * 4.2, (endT - root) * 0.62);
    const neckEnd = endT - valveLen;
    const ft = Math.max(0.006, br * 0.28);
    const faceR = br * 1.75;
    const valveR = br * 1.4;
    // 핸드휠은 헤더(또는 가지 플랜지) 굵기 안에 둔다 — 밖으로 내면 발자국이 커진다.
    const rim = Math.max(0.005, br * 0.12);
    const wheelAt = Math.max(Math.max(r, faceR) - rim - 0.003, valveR + rim * 0.5);
    const wheelR = br * 1.25;
    const xs = Array.from({length: branches}, (_, i) => -hx + step * (i + 0.5));
    const lateral = (x: number): {at: [number, number, number]} => ({
      at: [x, axisY, 0],
    });
    const valveCentre = (x: number) =>
      around(lateral(x).at, branchAxis, neckEnd + valveLen / 2);

    // 헤더 동체와 양 끝 타원형(2:1) 헤드를 한 회전체로. 헤드가 있어야 관이 아니라 용기로 읽힌다.
    const profile: [number, number][] = [[0, -hx - rise]];
    for (let k = 1; k <= 4; k++) {
      const t = (k / 4) * (Math.PI / 2);
      profile.push([r * Math.sin(t), -hx - rise * Math.cos(t)]);
    }
    for (let k = 4; k >= 1; k--) {
      const t = (k / 4) * (Math.PI / 2);
      profile.push([r * Math.sin(t), hx + rise * Math.cos(t)]);
    }
    profile.push([0, hx + rise]);
    mesh.material('metal');
    mesh.lathe(profile, {
      at: [0, axisY, 0],
      rotation: alongX,
      segments: 20,
      crease: 30,
    });

    // 가지 목 — 웰드올렛 원뿔 + 관 + 웰드넥 플랜지(가지 쪽 면은 밸브가 덮는다).
    const hub = Math.max(
      0.004,
      Math.min(ft * 1.2, (neckEnd - root - br * 0.5 - ft) * 0.5)
    );
    for (const x of xs) {
      mesh.lathe(
        [
          [base, 0],
          [br * 1.04, br * 0.45],
          [br, neckEnd - root - ft - hub],
          [br * 1.3, neckEnd - root - ft],
          [faceR, neckEnd - root - ft],
          [faceR, neckEnd - root],
        ],
        {
          at: around(lateral(x).at, branchAxis, root),
          rotation: axisFrame(branchAxis).rotation(),
          segments: 12,
          crease: 30,
        }
      );
    }
    // 압력계 목.
    const gaugeX = -hx + 0.12;
    mesh.cylinder(br * 0.18, br * 0.18, 0.12, {
      at: [gaugeX, axisY, -(r + 0.02)],
      rotation: {x: Math.PI / 2},
      segments: 8,
      caps: false,
    });

    // 가지 밸브 — 플랜지형 게이트 밸브 몸통과 보닛. 매니폴드는 가지마다 잠글 수 있어야 매니폴드다.
    mesh.material('accent');
    for (const x of xs) {
      mesh.lathe(
        [
          [faceR, 0],
          [faceR, ft],
          [br * 1.1, ft],
          [valveR * 0.9, valveLen * 0.3],
          [valveR, valveLen * 0.5],
          [valveR * 0.9, valveLen * 0.7],
          [br * 1.1, valveLen - ft],
          [faceR, valveLen - ft],
          [faceR, valveLen],
          [0, valveLen],
        ],
        {
          at: around(lateral(x).at, branchAxis, neckEnd),
          rotation: axisFrame(branchAxis).rotation(),
          segments: 12,
          crease: 30,
        }
      );
      const c = valveCentre(x);
      mesh.cylinder(br * 0.55, br * 0.62, wheelAt - valveR * 0.7, {
        at: around(c, bonnetAxis, (wheelAt + valveR * 0.7) / 2 - br * 0.25),
        rotation: axisFrame(bonnetAxis).rotation(),
        segments: 10,
      });
    }

    // 안장 지지 둘 — 헤더는 스스로 서지 못한다. 웨브 · 리브 둘 · 바닥판 · 마모판.
    const saddleW = Math.max(0.14, r * 0.5);
    const seat = axisY - r * Math.cos(Math.PI / 6);
    mesh.material('steel');
    for (const sign of [1, -1]) {
      const x = sign * hx * 0.62;
      mesh.box(0.02, seat - 0.03, r * 1.3, {at: [x, 0.03 + (seat - 0.03) / 2, 0]});
      for (const z of [r * 0.45, -r * 0.45]) {
        mesh.box(saddleW, seat - 0.03, 0.016, {at: [x, 0.03 + (seat - 0.03) / 2, z]});
      }
    }
    mesh.material('metal');
    for (const sign of [1, -1]) {
      const x = sign * hx * 0.62;
      mesh.box(saddleW * 1.5, 0.03, r * 1.7, {at: [x, 0.015, 0]});
      mesh.arcBand(r, r + Math.max(0.01, r * 0.05), saddleW * 1.1, 120, {
        at: [x, axisY, 0],
        rotation: {x: (120 * Math.PI) / 180, z: Math.PI / 2},
        segments: 8,
      });
    }
    // 밸브 입구 플랜지 쌍을 꿰는 스터드 넷.
    for (const x of xs) {
      boltCircle(mesh, {
        at: around(lateral(x).at, branchAxis, neckEnd + ft + ft * 0.5),
        axis: branchAxis,
        radius: br * 1.45,
        count: 4,
        size: Math.max(0.006, br * 0.2),
        seat: 0,
        stud: ft * 3,
      });
    }

    // 스템과 핸드휠.
    mesh.material('chrome');
    for (const x of xs) {
      mesh.cylinder(br * 0.14, br * 0.14, br * 0.3 + rim, {
        at: around(valveCentre(x), bonnetAxis, wheelAt + (rim - br * 0.3) / 2),
        rotation: axisFrame(bonnetAxis).rotation(),
        segments: 6,
      });
    }
    mesh.material('signal');
    for (const x of xs) {
      handwheel(mesh, {
        at: around(valveCentre(x), bonnetAxis, wheelAt),
        axis: bonnetAxis,
        radius: wheelR,
        rim,
        spokes: 3,
        segments: 12,
        material: 'signal',
      });
    }

    // 압력계 — 헤더에는 반드시 하나 붙는다. 크롬 테 + 흰 눈금판 + 적색 바늘.
    const dialZ = -(r + 0.12);
    mesh.material('chrome');
    mesh.cylinder(br * 0.9, br * 0.9, 0.034, {
      at: [gaugeX, axisY, dialZ + 0.003],
      rotation: {x: Math.PI / 2},
      segments: 14,
    });
    mesh.material('housing');
    mesh.cylinder(br * 0.78, br * 0.78, 0.004, {
      at: [gaugeX, axisY, dialZ - 0.0155],
      rotation: {x: Math.PI / 2},
      segments: 14,
    });
    mesh.material('signal');
    mesh.box(br * 0.08, br * 0.6, 0.003, {
      at: [gaugeX + br * 0.12, axisY + br * 0.2, dialZ - 0.0185],
      rotation: {z: -0.6},
    });

    return mesh.finish();
  },
};

export default pipeManifold;
