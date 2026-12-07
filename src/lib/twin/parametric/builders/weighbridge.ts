import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 트럭 스케일(계량대).
 *
 * 야드 입구에서 차량이 올라서는 계량 플랫폼이다. box-truck 과 짝을 이루므로
 * 진입 방향을 같은 +X 규약으로 두고, 양 끝에 완만한 콘크리트 램프를 붙인다 — 램프가
 * 없으면 차가 올라갈 수 없는 단이고, 그 램프까지가 이 설비의 점유 길이다.
 *
 * 피트 매립형이 아니라 지상형(피트리스)이다: 바닥 아래를 파는 형상은 "설비는
 * y = 0 위" 규약으로 표현할 수 없다(dock-leveler 와 같은 이유).
 *
 * 데크는 6 m 안팎의 강재 모듈 몇 장을 이어 놓은 것이고, 모듈 이음매마다 콘크리트
 * 기초 위 로드셀이 받친다. 데크 밑 틈으로 로드셀이 보여야 저울로 읽힌다 — 바닥에
 * 놓인 철판과 계량대를 가르는 것은 그것뿐이다. 양 끝 신호등과 옆의 대형 표시기는
 * 운전자가 진입 · 계근 결과를 읽는 자리다.
 */
const DECK_H = 0.42;
const DECK_T = 0.28;
/** 데크 윗판 두께. 몸체 위에 얹혀 둘레에 단이 진다. */
const PLATE = 0.012;
/** 모듈 사이 이음매. */
const JOINT = 0.02;
/** 측면 채널의 플랜지가 몸체 밖으로 나온 폭. */
const LIP = 0.05;
/** 로드셀이 데크 가장자리에서 들어온 거리. */
const CELL_INSET = 0.4;
/** 가드레일 — 데크 가장자리 안쪽에 세운 낮은 안내 난간. */
const RAIL_H = 0.35;
const RAIL_R = 0.045;
const RAIL_INSET = 0.06;

const weighbridge: ParametricBuilder = {
  id: 'weighbridge',
  nameKey: 'weighbridge',
  category: 'infrastructure',
  tags: ['weighbridge', 'scale', 'truck', 'yard', 'gate'],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 12,
      min: 6,
      max: 24,
      step: 0.5,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 3,
      min: 2.5,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const length = num(params.length, 12);
    const width = num(params.width, 3);

    const rampLen = Math.min(2.2, length * 0.2);
    const hx = length / 2;
    const hz = width / 2;
    const bottom = DECK_H - DECK_T;

    // 모듈 — 6 m 안팎으로 나눈다. 짧은 데크도 둘로 나눠 이음매 · 가운데 지지가 보이게 한다.
    const modules = Math.max(2, Math.round(length / 6));
    const pitch = length / modules;
    const spans = Array.from({length: modules}, (_, m) => {
      const start = -hx + pitch * m + (m > 0 ? JOINT / 2 : 0);
      const end = -hx + pitch * (m + 1) - (m < modules - 1 ? JOINT / 2 : 0);
      return {cx: (start + end) / 2, len: end - start};
    });
    // 지지선 — 데크 양 끝 가까이와 모듈 이음매마다.
    const supports = [-hx + 0.5];
    for (let m = 1; m < modules; m++) {
      supports.push(-hx + pitch * m);
    }
    supports.push(hx - 0.5);

    const mesh = new MeshBuilder();

    // 기초 — 지지선마다 데크 밑을 가로지르는 콘크리트 띠. 진입 · 진출 램프도 콘크리트다.
    // 압출 단면은 로컬 원점에서 +x 로 자라므로, 두꺼운 끝(x = rampLen)이 데크 모서리에
    // 닿도록 원점을 바깥에 두고 +X 쪽만 뒤집는다.
    mesh.material('concrete');
    for (const x of supports) {
      mesh.box(0.6, 0.06, width - 0.2, {at: [x, 0.03, 0]});
    }
    for (const sx of [1, -1]) {
      mesh.extrude(
        [
          [0, 0],
          [rampLen, 0],
          [rampLen, DECK_H],
          [0, DECK_H * 0.06],
        ],
        width,
        {
          at: [sx * (hx + rampLen), 0, 0],
          rotation: {y: sx > 0 ? Math.PI : 0},
        }
      );
    }

    // 데크 모듈 몸체 — 모서리를 깎은 강재 상자. 옆면에는 채널의 위아래 플랜지와 보강
    // 리브가 붙어 판재가 아니라 구조물로 읽힌다.
    mesh.material('steel');
    for (const {cx, len} of spans) {
      mesh.bevelBox(len, DECK_T - PLATE, width, {
        at: [cx, bottom + (DECK_T - PLATE) / 2, 0],
        bevel: 0.02,
      });
      for (const sz of [1, -1]) {
        for (const y of [bottom + 0.012, DECK_H - PLATE - 0.012]) {
          mesh.box(len, 0.024, LIP, {at: [cx, y, sz * (hz + LIP / 2 - 0.005)]});
        }
        const ribs = Math.max(2, Math.round(len / 1.5));
        for (let i = 0; i < ribs; i++) {
          const x = cx - len / 2 + (len * (i + 0.5)) / ribs;
          mesh.box(0.04, DECK_T - PLATE - 0.048, LIP * 0.8, {
            at: [x, bottom + (DECK_T - PLATE) / 2, sz * (hz + LIP * 0.4 - 0.005)],
          });
        }
      }
    }
    // 미끄럼 방지 띠 — 윗판 위를 가로지르는 낮은 돌기.
    for (const {cx, len} of spans) {
      const bands = Math.max(3, Math.round(len / 1.2));
      for (let i = 0; i < bands; i++) {
        const x = cx - len / 2 + (len * (i + 0.5)) / bands;
        mesh.box(0.06, 0.008, width * 0.9, {at: [x, DECK_H + 0.004, 0]});
      }
    }
    // 램프와 데크가 만나는 모서리의 강재 노징 — 바퀴가 콘크리트 모서리를 깨지 않게 한다.
    for (const sx of [1, -1]) {
      mesh.box(0.1, 0.03, width, {at: [sx * (hx + 0.05), DECK_H - 0.015, 0]});
    }
    // 램프의 미끄럼 방지 홈 — 경사면을 따라 눕힌 가는 띠. 맨 콘크리트 쐐기는 빛을 받으면
    // 흰 면 하나로 날아가 경사가 읽히지 않는다.
    const rise = DECK_H * 0.94;
    const slope = Math.atan2(rise, rampLen);
    const grooves = Math.max(2, Math.round(rampLen / 0.5));
    for (const sx of [1, -1]) {
      for (let i = 0; i < grooves; i++) {
        // 데크 쪽 끝(t = 0)에서 바깥 끝(t = 1)으로. 노징과 바깥 모서리는 비운다.
        const t = (i + 0.7) / (grooves + 0.4);
        const x = sx * (hx + rampLen * t);
        const y = DECK_H - rise * t + 0.004 / Math.cos(slope);
        mesh.box(0.05, 0.006, width * 0.92, {
          at: [x, y, 0],
          rotation: {z: -sx * slope},
        });
      }
    }
    // 로드셀 받침판.
    for (const x of supports) {
      for (const sz of [1, -1]) {
        mesh.box(0.24, 0.016, 0.24, {at: [x, 0.068, sz * (hz - CELL_INSET)]});
      }
    }
    // 가드레일 기둥 — 데크 윗면에 선다.
    const posts = Math.max(4, Math.round(length / 3) + 1);
    const postXs = Array.from(
      {length: posts},
      (_, i) => -hx + 0.3 + (i * (length - 0.6)) / (posts - 1)
    );
    for (const sz of [1, -1]) {
      for (const x of postXs) {
        mesh.box(0.07, RAIL_H, 0.07, {
          at: [x, DECK_H + RAIL_H / 2, sz * (hz - RAIL_INSET)],
        });
      }
    }

    // 로드셀 — 이 설비가 저울이라는 구조적 단서. 받침판과 데크 밑면 사이를 채운다.
    mesh.material('metal');
    for (const x of supports) {
      for (const sz of [1, -1]) {
        mesh.cylinder(0.07, 0.08, bottom - 0.076, {
          at: [x, 0.076 + (bottom - 0.076) / 2, sz * (hz - CELL_INSET)],
          segments: 8,
        });
      }
    }
    // 윗판 — 몸체보다 조금 들여 앉혀 둘레에 단이 지게 한다.
    for (const {cx, len} of spans) {
      mesh.box(len - 0.03, PLATE, width - 0.03, {at: [cx, DECK_H - PLATE / 2, 0]});
    }

    // 가드레일 — 둥근 관. 양 끝은 데크로 꺾여 내려가 차가 걸리지 않는다.
    mesh.material('warning');
    const railY = DECK_H + RAIL_H;
    const runX = hx - 0.3;
    for (const sz of [1, -1]) {
      const z = sz * (hz - RAIL_INSET);
      mesh.cylinderBetween([-runX, railY, z], [runX, railY, z], RAIL_R, {segments: 8});
      for (const sx of [1, -1]) {
        mesh.cylinderBetween(
          [sx * runX, railY, z],
          [sx * (hx - 0.06), DECK_H + 0.02, z],
          RAIL_R,
          {segments: 8, caps: false}
        );
      }
    }

    // 대형 표시기 — 진입하는 차(−X 쪽)를 향한다. 계근값을 운전석에서 읽는 자리다.
    const sign: [number, number] = [hx * 0.5, hz + 0.9];
    mesh.material('concrete');
    mesh.cylinder(0.16, 0.18, 0.1, {at: [sign[0], 0.05, sign[1]], segments: 12});
    // 신호등 기둥 받침 — 데크 양 끝 바깥쪽, 표시기와 같은 줄에 선다.
    for (const sx of [1, -1]) {
      mesh.cylinder(0.12, 0.14, 0.08, {
        at: [sx * (hx - 0.3), 0.04, sign[1]],
        segments: 10,
      });
    }

    mesh.material('steel');
    mesh.cylinder(0.06, 0.07, 1.98, {at: [sign[0], 0.1 + 0.99, sign[1]], segments: 12});
    mesh.bevelBox(0.16, 0.34, 0.52, {at: [sign[0], 2.15, sign[1]], bevel: 0.02});
    // 해가림 차양.
    mesh.box(0.1, 0.014, 0.52, {at: [sign[0] - 0.12, 2.313, sign[1]]});
    // 신호등 — 데크 양 끝에서 바깥(진입하는 차)을 본다.
    for (const sx of [1, -1]) {
      const x = sx * (hx - 0.3);
      mesh.cylinder(0.045, 0.05, 1.5, {at: [x, 0.08 + 0.75, sign[1]], segments: 10});
      mesh.bevelBox(0.16, 0.42, 0.2, {at: [x, 1.78, sign[1]], bevel: 0.02});
      for (const y of [1.88, 1.68]) {
        mesh.box(0.08, 0.016, 0.16, {at: [x + sx * 0.1, y + 0.075, sign[1]]});
      }
    }

    // 표시기 앞면 — 검은 유리에 붉은 숫자 다섯 자리.
    mesh.material('screen');
    mesh.box(0.02, 0.24, 0.44, {at: [sign[0] - 0.085, 2.15, sign[1]]});
    mesh.material('signal');
    for (let i = 0; i < 5; i++) {
      mesh.box(0.006, 0.13, 0.055, {
        at: [sign[0] - 0.098, 2.15, sign[1] - 0.16 + i * 0.08],
      });
    }
    // 신호등 등 — 위가 정지(빨강), 아래가 진행(초록).
    const lamp = (sx: number, y: number) =>
      mesh.cylinder(0.06, 0.06, 0.02, {
        at: [sx * (hx - 0.3) + sx * 0.085, y, sign[1]],
        rotation: {z: Math.PI / 2},
        segments: 8,
      });
    for (const sx of [1, -1]) {
      lamp(sx, 1.88);
    }
    mesh.material('led');
    for (const sx of [1, -1]) {
      lamp(sx, 1.68);
    }

    return mesh.finish();
  },
};

export default weighbridge;
