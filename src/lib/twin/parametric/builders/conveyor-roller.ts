import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 롤러 하나(관 60 + 육각 축 36)가 정점 96 개다. 최소 피치(0.06)에 최대 길이(20)면
 * 333 개가 되어 이 설비 하나로 예산을 다 쓴다. 상한에 걸리면 간격만 벌어지고 실루엣은 같다.
 */
const MAX_ROLLERS = 96;
const MAX_LEGS = 24;

/**
 * 높이 조절 발 — 고무 패드와 그 위의 나사 스터드. 다리 기둥이 스터드 위에 앉는다.
 * 직선 벨트 컨베이어와 같은 발이라 라인에 섞어 놓아도 한 계열로 읽힌다.
 */
function feet(
  mesh: MeshBuilder,
  spots: readonly [number, number][],
  top: number
): void {
  // 재질마다 한 번에 그린다 — 발마다 재질을 오가면 그룹(드로우 콜)이 발 수만큼 는다.
  mesh.material('rubber');
  for (const [x, z] of spots) {
    mesh.cylinder(0.05, 0.05, 0.02, {at: [x, 0.01, z], segments: 6});
  }
  if (top > 0.025) {
    mesh.material('chrome');
    for (const [x, z] of spots) {
      mesh.cylinder(0.012, 0.012, top - 0.02, {
        at: [x, (top + 0.02) / 2, z],
        segments: 6,
        caps: false,
      });
    }
  }
}

/**
 * 무동력(중력식) 롤러 컨베이어.
 *
 * 길이는 +X, 폭은 Z, 바닥은 y = 0 으로 직선 벨트와 규약을 맞춘다. 롤러 윗면이
 * height 이고 양 끝이 ±length/2 라, 이 두 값이 라인에 이어 붙는 기준이다. 벨트가
 * 아니라 자유 회전 롤러가 늘어서므로, 이 설비의 성격을 정하는 값은 길이가 아니라
 * 피치다 — 피치가 짐의 최소 길이를 정한다.
 *
 * 모습은 C 형강 측판 두 장 사이에 육각 축 롤러가 걸린 꼴이다. 축 끝이 측판 웨브를
 * 뚫고 나와 줄지어 보이는 것이 롤러 컨베이어의 옆모습이고, 다리는 높이 조절 발 위에 선다.
 */
const conveyorRoller: ParametricBuilder = {
  id: 'conveyor-roller',
  nameKey: 'conveyorRoller',
  category: 'conveyor',
  tags: ['conveyor', 'roller', 'gravity', 'transport'],
  anim: [{name: 'rpm', kind: 'spin'}],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 3,
      min: 0.5,
      max: 20,
      step: 0.1,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 0.5,
      min: 0.2,
      max: 1.5,
      step: 0.05,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 0.8,
      min: 0.2,
      max: 2.5,
      step: 0.05,
      unit: 'm',
    },
    rollerPitch: {
      kind: 'number',
      labelKey: 'rollerPitch',
      default: 0.12,
      min: 0.06,
      max: 0.4,
      step: 0.01,
      unit: 'm',
    },
    legSpacing: {
      kind: 'number',
      labelKey: 'legSpacing',
      default: 1.5,
      min: 0.5,
      max: 8,
      step: 0.1,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const length = num(params.length, 3);
    const width = num(params.width, 0.5);
    const height = num(params.height, 0.8);
    const pitch = Math.max(0.06, num(params.rollerPitch, 0.12));
    const spacing = Math.max(0.5, num(params.legSpacing, 1.5));

    const mesh = new MeshBuilder();
    // 롤러 지름은 피치를 넘을 수 없다(옆 롤러와 닿는다). 위로는 60mm 급이 표준이라
    // 피치가 아무리 넓어도 그 이상 굵어지지 않는다.
    const rollerR = Math.min(0.033, pitch * 0.42);
    const axisY = height - rollerR;
    const webT = 0.035;
    const frameZ = width / 2 + 0.02;
    const flangeZ = frameZ + 0.02;
    const frameTop = axisY + 0.031;
    const frameBottom = axisY - 0.151;

    // 사이드 프레임은 C 형강이다. 압출 단면이 오목해서 한 번에 못 뽑으므로 웨브와
    // 플랜지 둘로 나눠 쌓는다. 웨브는 모서리를 깎아 판금의 접힌 모서리처럼 빛을 받는다.
    mesh.material('frame');
    for (const zs of [1, -1]) {
      mesh.bevelBox(length, 0.14, webT, {
        at: [0, axisY - 0.06, zs * frameZ],
        bevel: 0.006,
      });
    }
    for (const zs of [1, -1]) {
      mesh.box(length, 0.022, 0.07, {at: [0, frameTop - 0.011, zs * flangeZ]});
      mesh.box(length, 0.022, 0.07, {at: [0, frameBottom + 0.011, zs * flangeZ]});
    }

    // 롤러. 관은 축 위에서 돌므로 뚜껑을 그리지 않는다 — 끝은 측판 안쪽에 붙어 보이지
    // 않는다. 축은 육각 단면으로 웨브를 뚫고 나와 바깥에 머리를 내민다. 축 끝면은 웨브에
    // 바짝 붙어 있어 뚜껑 없이도 막힌 육각 머리로 보인다.
    const rollerCount = Math.min(MAX_ROLLERS, Math.max(1, Math.floor(length / pitch)));
    const step = length / rollerCount;
    const tube = width + 0.002;
    const axle = (frameZ + webT / 2 + 0.008) * 2;
    const rollerXs = Array.from(
      {length: rollerCount},
      (_, i) => -length / 2 + step * (i + 0.5)
    );
    mesh.material('metal');
    for (const x of rollerXs) {
      mesh.cylinder(rollerR, rollerR, tube, {
        at: [x, axisY, 0],
        rotation: {x: Math.PI / 2},
        segments: 10,
        caps: false,
      });
    }
    mesh.material('steel');
    for (const x of rollerXs) {
      mesh.cylinder(0.008, 0.008, axle, {
        at: [x, axisY, 0],
        rotation: {x: Math.PI / 2},
        segments: 6,
        caps: false,
      });
    }

    // 스탠드. 간격으로 개수를 정하되 양 끝은 반드시 세운다 — 끝이 뜨면 라인이
    // 허공에서 시작하는 것처럼 보인다.
    const legCount = Math.min(MAX_LEGS, Math.max(2, Math.round(length / spacing) + 1));
    const legZ = width / 2 + 0.035;
    const footTop = Math.min(0.06, frameBottom * 0.5);
    const postH = frameBottom - footTop;
    const spots: [number, number][] = [];
    mesh.material('frame');
    for (let i = 0; i < legCount; i++) {
      const x = -length / 2 + (length * i) / (legCount - 1);
      const xs = x + (i === 0 ? 0.07 : i === legCount - 1 ? -0.07 : 0);
      if (postH > 0.01) {
        for (const zs of [1, -1]) {
          mesh.box(0.05, postH, 0.05, {at: [xs, footTop + postH / 2, zs * legZ]});
        }
      }
      // 가로 타이. 다리 두 개를 묶어야 한 스탠드로 읽힌다. 다리가 길면 X 자 버팀을
      // 더해 흔들림을 막는 실물 스탠드처럼 둔다.
      if (postH > 0.2) {
        const tieY = footTop + postH * 0.28;
        mesh.box(0.04, 0.04, legZ * 2 - 0.05, {at: [xs, tieY, 0]});
        if (postH > 0.9) {
          for (const zs of [1, -1]) {
            mesh.beam(
              [xs, tieY + 0.02, zs * (legZ - 0.025)],
              [xs, frameBottom - 0.02, -zs * (legZ - 0.025)],
              0.025
            );
          }
        }
      }
      spots.push([xs, legZ], [xs, -legZ]);
    }

    feet(mesh, spots, footTop);

    // 양 끝 바깥면의 식별 띠. 통로 쪽으로 튀어나온 끝이 실제로 정강이를 치는 자리다.
    // 노랑 · 검정을 엇갈려 칠해 안전 표시로 읽히게 한다.
    const band = Math.min(0.26, length * 0.2);
    const stripes = 4;
    for (const [parity, key] of [
      [0, 'warning'],
      [1, 'rubber'],
    ] as const) {
      mesh.material(key);
      for (const zs of [1, -1]) {
        for (const xs of [-1, 1]) {
          const x0 = xs * (length / 2 - 0.14) - band / 2;
          for (let k = parity; k < stripes; k += 2) {
            mesh.box(band / stripes, 0.07, 0.004, {
              at: [
                x0 + (band / stripes) * (k + 0.5),
                axisY - 0.06,
                zs * (frameZ + webT / 2 + 0.002),
              ],
            });
          }
        }
      }
    }

    return mesh.finish();
  },
};

export default conveyorRoller;
