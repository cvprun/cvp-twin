import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 트럭 스케일(계량대).
 *
 * 야드 입구에서 차량이 올라서는 계량 플랫폼이다. box-truck 과 짝을 이루므로
 * 진입 방향을 같은 +X 규약으로 두고, 양 끝에 완만한 램프를 붙인다 — 램프가
 * 없으면 차가 올라갈 수 없는 단이고, 그 램프까지가 이 설비의 점유 길이다.
 *
 * 피트 매립형이 아니라 지상형(피트리스)이다: 바닥 아래를 파는 형상은 "설비는
 * y = 0 위" 규약으로 표현할 수 없다(dock-leveler 와 같은 이유).
 */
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

    const deckH = 0.42;
    const deckT = 0.28;
    const rampLen = Math.min(2.2, length * 0.2);
    const hx = length / 2;
    const hz = width / 2;

    const mesh = new MeshBuilder();

    // 계량 데크 — 로드셀 위에 얹힌 강재 플랫폼.
    mesh.material('metal');
    mesh.box(length, deckT, width, {at: [0, deckH - deckT / 2, 0]});
    // 데크 표면의 미끄럼 방지 무늬.
    mesh.material('frame');
    const bands = Math.max(4, Math.round(length / 1.5));
    for (let i = 0; i < bands; i++) {
      const x = -hx + (length * (i + 0.5)) / bands;
      mesh.box(0.08, 0.012, width * 0.94, {at: [x, deckH + 0.006, 0]});
    }

    // 로드셀 네 개 — 데크 아래 모서리. 이 설비가 저울이라는 유일한 구조적 단서다.
    mesh.material('accent');
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) {
        mesh.cylinder(0.1, 0.12, deckH - deckT, {
          at: [sx * (hx - 0.6), (deckH - deckT) / 2, sz * (hz - 0.4)],
          segments: 12,
        });
      }
    }
    // 중간 지지대.
    mesh.material('frame');
    for (const sz of [1, -1]) {
      mesh.box(length * 0.9, 0.1, 0.12, {
        at: [0, deckH - deckT - 0.05, sz * (hz - 0.4)],
      });
    }

    // 진입·진출 램프 — 양 끝. 압출 단면은 로컬 원점에서 +x 로 자라므로, 두꺼운
    // 끝(x = rampLen)이 데크 모서리에 닿도록 원점을 바깥에 두고 +X 쪽만 뒤집는다.
    mesh.material('frame');
    for (const sx of [1, -1]) {
      mesh.extrude(
        [
          [0, 0],
          [rampLen, 0],
          [rampLen, deckH],
          [0, deckH * 0.06],
        ],
        width,
        {
          at: [sx * (hx + rampLen), 0, 0],
          rotation: {y: sx > 0 ? Math.PI : 0},
        }
      );
    }

    // 측면 가드레일 — 차가 옆으로 떨어지지 않게.
    mesh.material('warning');
    for (const sz of [1, -1]) {
      mesh.box(length, 0.12, 0.1, {
        at: [0, deckH + 0.35, sz * (hz + 0.05)],
      });
      for (let i = 0; i < 5; i++) {
        const x = -hx + 0.4 + (i * (length - 0.8)) / 4;
        mesh.box(0.09, 0.42, 0.09, {
          at: [x, deckH + 0.21, sz * (hz + 0.05)],
        });
      }
    }

    // 표시기 포스트 — 계근 결과를 운전자가 읽는 자리.
    mesh.material('frame');
    mesh.cylinder(0.06, 0.07, 2, {
      at: [hx * 0.5, 1, hz + 0.9],
      segments: 12,
    });
    mesh.material('accent');
    mesh.box(0.5, 0.34, 0.16, {at: [hx * 0.5, 2.15, hz + 0.9]});
    mesh.material('glass');
    mesh.box(0.38, 0.2, 0.03, {at: [hx * 0.5, 2.15, hz + 0.99]});

    return mesh.finish();
  },
};

export default weighbridge;
