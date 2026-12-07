import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

const RAD = Math.PI / 180;

/**
 * 팔레트 랩핑기(스트레치 래퍼).
 *
 * 턴테이블 위의 팔레트가 돌고 마스트의 필름 캐리지가 오르내리며 감는다.
 * 회전을 `spin` 이 아니라 `rotation`(joint, 목표 각)으로 선언한 것은
 * turntable 과 같은 이유다 — 뷰어가 `spin` 을 소비하지 않고, 실물 제어도
 * "몇 바퀴/어느 각도"로 말한다.
 */
const palletWrapper: ParametricBuilder = {
  id: 'pallet-wrapper',
  nameKey: 'palletWrapper',
  category: 'machine',
  tags: ['wrapper', 'stretch', 'packaging', 'pallet', 'turntable'],
  anim: [
    {name: 'rotation', kind: 'joint'},
    {name: 'carriage', kind: 'lift'},
  ],
  params: {
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 1.6,
      min: 1,
      max: 2.6,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 2.6,
      min: 1.8,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    rotation: {
      kind: 'number',
      labelKey: 'rotation',
      default: 0,
      min: 0,
      max: 360,
      step: 5,
      unit: 'deg',
    },
    carriage: {
      kind: 'number',
      labelKey: 'carriage',
      default: 0.3,
      min: 0,
      max: 1,
      step: 0.01,
    },
  },
  build(params: ParamValues) {
    const diameter = num(params.diameter, 1.6);
    const mastH = num(params.height, 2.6);
    const angle = num(params.rotation, 0) * RAD;
    const carriage = Math.min(1, Math.max(0, num(params.carriage, 0.3)));

    const r = diameter / 2;
    const deckT = 0.1;
    // 마스트는 턴테이블 옆에 선다 — 겹치면 팔레트가 들어갈 자리가 없다.
    const mastX = -(r + 0.35);
    const mastW = 0.26;
    const carriageY = 0.25 + carriage * (mastH - 0.9);

    const mesh = new MeshBuilder();

    // 턴테이블 — 낮은 원반. 지게차가 팔레트를 얹어야 하므로 문턱이 낮다.
    mesh.material('frame');
    mesh.cylinder(r, r, deckT, {at: [0, deckT / 2, 0], segments: 26});
    mesh.material('metal');
    mesh.cylinder(r * 0.3, r * 0.34, 0.04, {at: [0, deckT + 0.02, 0], segments: 16});
    // 진입 램프 — 핸드 파레트 트럭이 올라오는 자리(+X 쪽).
    mesh.material('metal');
    mesh.box(0.4, deckT, diameter * 0.6, {
      at: [r + 0.16, deckT * 0.45, 0],
      rotation: {z: -0.18},
    });

    // 회전 표시 — 데크 가장자리의 표식. 각도를 눈으로 읽는 유일한 단서다.
    mesh.material('warning');
    mesh.box(0.22, deckT + 0.012, 0.1, {
      at: [
        Math.cos(angle) * r * 0.82,
        deckT * 0.5 + 0.006,
        -Math.sin(angle) * r * 0.82,
      ],
      rotation: {y: angle},
    });

    // 마스트와 베이스.
    mesh.material('frame');
    mesh.box(mastW * 2.2, 0.12, mastW * 3, {at: [mastX, 0.06, 0]});
    mesh.material('accent');
    mesh.box(mastW, mastH, mastW * 0.9, {at: [mastX, 0.12 + mastH / 2, 0]});
    // 마스트 앞면의 가이드 레일 — 캐리지가 타는 자리.
    mesh.material('metal');
    for (const dz of [mastW * 0.4, -mastW * 0.4]) {
      mesh.box(0.05, mastH * 0.94, 0.05, {
        at: [mastX + mastW * 0.52, 0.12 + mastH / 2, dz],
      });
    }

    // 필름 캐리지 — 롤과 프리스트레치 롤러 둘.
    mesh.material('accent');
    mesh.box(0.34, 0.4, 0.44, {at: [mastX + mastW * 0.7, carriageY, 0]});
    mesh.material('metal');
    for (const dz of [0.14, -0.14]) {
      mesh.cylinder(0.05, 0.05, 0.5, {
        at: [mastX + mastW * 0.7 + 0.22, carriageY, dz],
        segments: 10,
      });
    }
    // 필름 롤 자체 — 반투명이라 소모품임이 드러난다.
    mesh.material('glass');
    mesh.cylinder(0.12, 0.12, 0.52, {
      at: [mastX + mastW * 0.7 - 0.02, carriageY, 0],
      segments: 14,
    });

    // 조작 패널.
    mesh.material('metal');
    mesh.box(0.1, 0.34, 0.3, {
      at: [mastX - mastW * 0.6, 0.12 + mastH * 0.62, 0],
    });
    mesh.material('glass');
    mesh.box(0.03, 0.18, 0.22, {
      at: [mastX - mastW * 0.6 - 0.06, 0.12 + mastH * 0.64, 0],
    });

    // 바닥 안전 구역 — 도는 물건 주변이라 현장에서도 칠해져 있다.
    mesh.material('warning');
    mesh.arcBand(r + 0.12, r + 0.24, 0.008, 360, {
      at: [0, 0.004, 0],
      segments: 28,
    });

    return mesh.finish();
  },
};

export default palletWrapper;
