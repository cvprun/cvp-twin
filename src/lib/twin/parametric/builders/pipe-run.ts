import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

import {
  boltCircle,
  flange,
  pipeSegments,
  weldBead,
} from '@/lib/twin/parametric/builders/pipe-parts';
import {bool, num} from '@/lib/twin/parametric/builders/shared';

/** 스풀 한 본의 표준 길이(m). 실제 배관은 이 정도로 끊어 반입해 현장에서 잇는다. */
const SPOOL_LENGTH = 6;
const MAX_JOINTS = 5;

/** 서포트 간격(m)과, 길이 최대값(30m)에서 나오는 개수 상한. */
const SUPPORT_SPACING = 2.5;
const MAX_SUPPORTS = 13;

/** 맞댄 플랜지 사이 가스켓 두께(m). */
const GASKET = 0.006;

/**
 * 서포트 위에 얹힌 직관 배관 런과, 끝단의 선택적 90도 엘보.
 *
 * 길이 방향은 +X, 중심선 높이는 elevation, 바닥은 y = 0 이다. 배관은 한 본으로
 * 끝나는 법이 없어서 이음 플랜지 자리를 길이에서 계산해 둔다 — 같은 런을 여러 개
 * 이어 붙여도 스풀 경계가 일정한 간격으로 맞는다.
 *
 * 양 끝은 웰드넥 플랜지의 맞대는 면이 `x = ±(length/2 - 0.002)` 에 오고 바깥 반지름은
 * 지름에서만 정해진다. 런을 이어 붙이면 이웃 런의 플랜지 면과 그대로 맞닿는다.
 *
 * 서포트는 H 형강 기둥 + T 헤드 보 + 관 아래의 슈 + 관을 감싸는 U 볼트다. 관을 보 위에
 * 그냥 얹어 두면 무엇이 잡고 있는지 실루엣에 남지 않는다.
 */
const pipeRun: ParametricBuilder = {
  id: 'pipe-run',
  nameKey: 'pipeRun',
  category: 'infrastructure',
  tags: ['pipe', 'process', 'utility', 'plumbing'],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 4,
      min: 0.3,
      max: 30,
      step: 0.1,
      unit: 'm',
    },
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 0.15,
      min: 0.02,
      max: 1,
      step: 0.01,
      unit: 'm',
    },
    elevation: {
      kind: 'number',
      labelKey: 'elevation',
      default: 2.2,
      min: 0,
      max: 8,
      step: 0.1,
      unit: 'm',
    },
    elbow: {kind: 'boolean', labelKey: 'elbow', default: false},
    supports: {kind: 'boolean', labelKey: 'supports', default: true},
  },
  build(params: ParamValues) {
    const length = num(params.length, 4);
    const diameter = num(params.diameter, 0.15);
    const elevation = num(params.elevation, 2.2);
    const elbow = bool(params.elbow, false);
    const supports = bool(params.supports, true);

    const mesh = new MeshBuilder();
    const radius = diameter / 2;
    const alongX = {z: Math.PI / 2};
    const endX = length / 2;
    const segments = pipeSegments(radius);

    // 바닥과의 간섭을 정하는 것은 관이 아니라 관보다 넓은 플랜지다. elevation 이
    // 0 이면 아래 절반이 바닥을 뚫으므로 플랜지 반경만큼 들어 올려, 받침목 위에
    // 뉘어 놓은 배관으로 읽히게 한다.
    const faceRadius = radius * 1.7 + 0.02;
    const axisY = Math.max(elevation, faceRadius + 0.02);

    // 플랜지 치수 — 판 두께 · 허브 · 볼트는 모두 지름에서 나온다. 같은 지름의 런끼리는
    // 플랜지가 똑같이 생겨야 이어 붙인 자리가 한 벌로 읽힌다.
    const thick = Math.min(0.06, Math.max(0.014, radius * 0.3));
    const hub = thick * 1.3;
    const boltRing = radius + (faceRadius - radius) * 0.74;
    const boltSize = Math.min(0.05, Math.max(0.008, (faceRadius - radius) * 0.26));
    const bolts = radius < 0.05 ? 4 : radius < 0.2 ? 8 : radius < 0.35 ? 12 : 16;
    const nutLength = boltSize * 0.9;

    // 끝 플랜지(면 위치 · 방향)와 이음 플랜지 쌍(가스켓 중심)을 먼저 모은다. 한 벌씩 그리면
    // 재질을 오가느라 긴 런에서 드로우 그룹이 수십 개로 쪼개진다.
    const ends: {at: Vec3; axis: 'x' | '-x' | 'y'; bore: number}[] = [
      {at: [-endX + 0.002, axisY, 0], axis: '-x', bore: thick * 0.7},
    ];
    if (!elbow) {
      ends.push({at: [endX - 0.002, axisY, 0], axis: 'x', bore: thick * 0.7});
    }
    const joints: number[] = [];
    const jointCount = Math.min(MAX_JOINTS, Math.floor(length / SPOOL_LENGTH));
    for (let i = 1; i <= jointCount; i++) {
      const x = -endX + i * SPOOL_LENGTH;
      // 끝단 플랜지와 겹칠 자리면 이음을 세우지 않는다.
      if (x > endX - 0.4) {
        break;
      }
      joints.push(x);
    }

    // 엘보 치수. 굽힘 반경 1.5D 는 장반경(LR) 엘보의 규격값이다.
    const bendRadius = Math.max(diameter * 1.5, radius + 0.06);
    const centreY = axisY + bendRadius;
    const riserX = endX + bendRadius;
    const riserHeight = Math.max(0.4, diameter * 2);
    const riserTop = centreY + riserHeight + 0.028;
    if (elbow) {
      // 열린 관 끝은 미시공으로 읽힌다. 블라인드 플랜지로 막아 둔다.
      ends.push({at: [riserX, riserTop, 0], axis: 'y', bore: 0});
    }

    // 관 본체. 이음 · 끝 플랜지의 허브가 관을 덮으므로 관은 끝에서 끝까지 한 본으로 둔다.
    // 엘보가 붙는 쪽은 관이 끝까지 가야 용접 비드 아래에 틈이 남지 않는다.
    const pipeEnd = elbow ? endX : endX - 0.005;
    mesh.material('metal').cylinder(radius, radius, pipeEnd + endX - 0.005, {
      at: [(pipeEnd - endX + 0.005) / 2, axisY, 0],
      rotation: alongX,
      segments,
      caps: false,
    });

    if (elbow) {
      // 장반경 엘보 — torus 의 1/4. 단면이 원으로 남고, 마이터 마디처럼 바깥쪽에 틈이 생기지 않는다.
      mesh.torus(bendRadius, radius, {
        at: [endX, centreY, 0],
        rotation: {x: Math.PI / 2},
        arc: 90,
        segments: 10,
        tubeSegments: segments,
      });
      mesh.cylinder(radius, radius, riserTop - thick - hub - centreY + 0.004, {
        at: [riserX, (centreY + riserTop - thick - hub) / 2, 0],
        segments,
        caps: false,
      });
    }

    for (const end of ends) {
      flange(mesh, {
        at: end.at,
        axis: end.axis,
        pipeR: radius,
        faceR: faceRadius,
        thick,
        hub,
        bore: end.bore,
        raisedFace: false,
      });
    }
    for (const x of joints) {
      for (const [face, axis] of [
        [x - GASKET / 2, 'x'],
        [x + GASKET / 2, '-x'],
      ] as const) {
        flange(mesh, {
          at: [face, axisY, 0],
          axis,
          pipeR: radius,
          faceR: faceRadius,
          thick,
          hub,
          raisedFace: false,
        });
      }
    }

    // 맞대기 용접 비드 — 엘보 양 끝. 엘보가 관과 한 덩어리가 아니라 용접한 피팅임을 보인다.
    if (elbow) {
      mesh.material('steel');
      weldBead(mesh, [endX, axisY, 0], 'x', radius, {segments});
      weldBead(mesh, [riserX, centreY, 0], 'y', radius, {segments});
    }

    // 너트 — 끝 플랜지는 판 뒷면에, 이음 쌍은 두 판을 꿰는 스터드 하나로 그린다.
    mesh.material('steel');
    for (const end of ends) {
      boltCircle(mesh, {
        at: end.at,
        axis: end.axis,
        radius: boltRing,
        count: bolts,
        size: boltSize,
        seat: thick,
        stud: boltSize * 0.35,
      });
    }
    const through = 2 * (thick + nutLength) + GASKET;
    for (const x of joints) {
      boltCircle(mesh, {
        at: [x + through / 2 + boltSize * 0.3, axisY, 0],
        axis: 'x',
        radius: boltRing,
        count: bolts,
        size: boltSize,
        seat: 0,
        stud: through + boltSize * 0.6 - nutLength,
      });
    }
    // 가스켓 — 맞댄 두 판 사이의 검은 한 줄이 이음 자리를 멀리서도 읽히게 한다.
    if (joints.length > 0) {
      mesh.material('rubber');
      for (const x of joints) {
        mesh.cylinder(
          boltRing - boltSize * 0.6,
          boltRing - boltSize * 0.6,
          GASKET + 0.002,
          {
            at: [x, axisY, 0],
            rotation: alongX,
            segments,
            caps: false,
          }
        );
      }
    }

    // 유체 식별 색 띠와 흐름 방향 화살표. 배관은 띠 하나로 무슨 유체인지 읽는 설비여서,
    // 회색 관만 놓으면 파이프가 아니라 봉으로 보인다.
    if (length > 1.2) {
      const bandX = -endX + 0.6;
      mesh.material('warning').cylinder(radius + 0.004, radius + 0.004, 0.12, {
        at: [bandX, axisY, 0],
        rotation: alongX,
        segments,
        caps: false,
      });
      // 화살표는 관 윗면에 붙인 얇은 판이다. 폭을 반지름의 0.4 배로 묶어야 곡면에서 뜨지 않는다.
      const w = radius * 0.4;
      const tip = Math.min(0.22, radius * 1.6 + 0.05);
      const arrowAt: Vec3 = [bandX + 0.1, axisY + radius + 0.0035, 0];
      // extrude 는 볼록 단면만 받으므로 화살촉과 몸통을 따로 민다. {x: π/2} 가 단면을 관 윗면에 눕힌다.
      for (const profile of [
        [
          [tip * 0.55, -w],
          [tip, 0],
          [tip * 0.55, w],
        ],
        [
          [0, -w * 0.45],
          [tip * 0.56, -w * 0.45],
          [tip * 0.56, w * 0.45],
          [0, w * 0.45],
        ],
      ] as [number, number][][]) {
        mesh.extrude(profile, 0.003, {at: arrowAt, rotation: {x: Math.PI / 2}});
      }
    }

    if (supports) {
      const count = Math.min(
        MAX_SUPPORTS,
        Math.max(2, Math.floor(length / SUPPORT_SPACING) + 1)
      );
      const inset = Math.min(0.14, length / 8);
      const cradle = Math.max(0.3, diameter + 0.18);
      // 관 → 슈 → 보 → 기둥 순으로 아래로 내려온다.
      const shoeH = Math.min(0.06, Math.max(0.025, radius * 0.5));
      const beamTop = axisY - radius - shoeH;
      const beamH = 0.05;
      const postTop = beamTop - beamH;
      const col = Math.min(0.16, Math.max(0.1, diameter * 0.25));
      const rod = Math.min(0.02, Math.max(0.005, radius * 0.09));
      const xs: number[] = [];
      for (let i = 0; i < count; i++) {
        const shift = i === 0 ? inset : i === count - 1 ? -inset : 0;
        xs.push(-endX + (length * i) / (count - 1) + shift);
      }
      // U 볼트는 양 끝과 한 칸 건너 하나씩만 — 실제로도 중간 서포트 상당수는 관을 얹기만 하는
      // 슈이고, 긴 런에서 정점을 반 가까이 아낀다.
      const clamped = (i: number) => i % 2 === 0 || i === count - 1;

      if (postTop > 0.2) {
        mesh.material('steel');
        const postH = postTop - 0.016;
        for (const x of xs) {
          // H 형강 기둥 — 플랜지 둘 + 웨브. 각관 하나보다 상자가 둘 더 들지만 구조강으로 읽히는 차이가 크다.
          for (const zs of [1, -1]) {
            mesh.box(col, postH, 0.01, {
              at: [x, 0.016 + postH / 2, zs * (col / 2 - 0.005)],
            });
          }
          mesh.box(0.01, postH, col - 0.02, {at: [x, 0.016 + postH / 2, 0]});
          // T 헤드 보와 어깨의 가셋 둘. 가셋이 없으면 보가 기둥 위에 얹혀만 있는 것처럼 보인다.
          mesh.box(col, beamH, cradle, {at: [x, postTop + beamH / 2, 0]});
          const g = Math.min(0.09, (cradle - col) / 2);
          for (const zs of [1, -1]) {
            mesh.extrude(
              [
                [0, -g],
                [g, 0],
                [0, 0],
              ],
              0.008,
              {at: [x, postTop, (zs * col) / 2], rotation: {y: -zs * (Math.PI / 2)}}
            );
          }
        }
        mesh.material('metal');
        for (const x of xs) {
          mesh.box(0.24, 0.016, 0.24, {at: [x, 0.008, 0]});
          // 앵커는 대각 두 자리만 — 네 개를 다 그려도 이 크기에서는 구별되지 않는다.
          for (const s of [1, -1]) {
            mesh.box(0.026, 0.024, 0.026, {at: [x + s * 0.09, 0.028, s * 0.09]});
          }
        }
      } else {
        // 낮게 깔린 배관은 기둥이 설 자리가 없어 콘크리트 받침(슬리퍼) 위에 앉는다.
        mesh.material('concrete');
        const height = Math.max(0.03, beamTop);
        for (const x of xs) {
          mesh.bevelBox(0.16, height, cradle, {at: [x, height / 2, 0], bevel: 0.012});
        }
      }

      // 슈 · U 볼트는 아연 도금 철물이다.
      mesh.material('metal');
      const shoeY = Math.max(0.004, beamTop);
      xs.forEach((x, i) => {
        // 슈 — 바닥판 + 세운 웨브. 관을 보에서 띄워 보온재 · 열팽창을 받는 부품이다.
        mesh.box(0.22, 0.008, Math.max(0.05, radius * 0.9), {
          at: [x, shoeY + 0.004, 0],
        });
        mesh.box(0.22, shoeH + radius * 0.3, Math.max(0.008, radius * 0.12), {
          at: [x, shoeY + (shoeH + radius * 0.3) / 2, 0],
        });
        if (!clamped(i)) {
          return;
        }
        // U 볼트 — 관 윗면을 반 바퀴 감싸고 다리가 보까지 내려와 너트로 조인다.
        // {z: -π/2} 가 고리를 YZ 평면에 세우고, {x: -π/2} 가 반원을 위로 돌린다.
        const ux = x + 0.06;
        mesh.torus(radius + rod, rod, {
          at: [ux, axisY, 0],
          rotation: {x: -Math.PI / 2, z: -Math.PI / 2},
          arc: 180,
          segments: 6,
          tubeSegments: 5,
        });
        for (const zs of [1, -1]) {
          const z = zs * (radius + rod);
          mesh.cylinderBetween([ux, axisY, z], [ux, beamTop - 0.01, z], rod, {
            segments: 6,
            caps: false,
          });
          mesh.box(rod * 3, rod * 2, rod * 3, {at: [ux, beamTop + rod, z]});
        }
      });
    }

    return mesh.finish();
  },
};

export default pipeRun;
