import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

/** 최대 길이 30m 를 최소 피치 0.1m 로 채우면 301 단이다. 그 전에 끊어야 한다. */
const MAX_RUNGS = 110;

/** 행거 간격(m)과, 길이 최대값(30m)에서 나오는 개수 상한. */
const HANGER_SPACING = 1.8;
const MAX_HANGERS = 18;

/** 트레이 한 절의 표준 길이(m). 이 간격마다 이음(스플라이스) 판이 붙는다. */
const SECTION_LENGTH = 3;
const MAX_SPLICES = 10;

/**
 * 사다리형(ladder) 케이블 트레이와 천장 행거.
 *
 * 길이 방향은 +X, 폭은 Z 다. elevation 은 트레이 밑면 높이로 잡는다 — 현장에서
 * 재는 값이 밑면이고, 그래야 아래를 지나는 설비와의 여유고를 그대로 읽는다.
 */
const cableTray: ParametricBuilder = {
  id: 'cable-tray',
  nameKey: 'cableTray',
  category: 'infrastructure',
  tags: ['tray', 'cable', 'utility', 'ladder'],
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
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 0.3,
      min: 0.1,
      max: 1,
      step: 0.05,
      unit: 'm',
    },
    elevation: {
      kind: 'number',
      labelKey: 'elevation',
      default: 3,
      min: 0.5,
      max: 8,
      step: 0.1,
      unit: 'm',
    },
    rungPitch: {
      kind: 'number',
      labelKey: 'rungPitch',
      default: 0.3,
      min: 0.1,
      max: 1,
      step: 0.05,
      unit: 'm',
    },
    cables: {kind: 'boolean', labelKey: 'cables', default: true},
  },
  build(params: ParamValues) {
    const length = num(params.length, 4);
    const width = num(params.width, 0.3);
    const elevation = num(params.elevation, 3);
    const rungPitch = num(params.rungPitch, 0.3);
    const cables = bool(params.cables, true);

    const mesh = new MeshBuilder();
    const railHeight = 0.06;
    const railWeb = 0.008;
    const halfWidth = width / 2;
    const base = elevation;

    // 사이드 레일. 실제 단면은 C 형강이고 extrude 는 볼록 단면만 다루므로,
    // 웨브 한 장과 리턴 플랜지 두 장으로 나눠 쌓는다.
    mesh.material('frame');
    for (const zs of [1, -1]) {
      const z = zs * halfWidth;
      mesh.box(length, railHeight, railWeb, {at: [0, base + railHeight / 2, z]});
      for (const y of [base + 0.005, base + railHeight - 0.005]) {
        mesh.box(length, 0.01, 0.026, {at: [0, y, z - zs * 0.017]});
      }
    }

    // 발판. 피치대로 개수를 세되 상한에서 끊고, 남은 개수로 다시 균등 배치한다 —
    // 앞쪽만 촘촘하고 뒤가 비면 트레이가 잘려 나간 것처럼 보인다.
    const rungs = Math.min(
      MAX_RUNGS,
      Math.max(2, Math.floor(length / Math.max(rungPitch, 0.05)) + 1)
    );
    mesh.material('metal');
    for (let i = 0; i < rungs; i++) {
      const x = -length / 2 + (length * i) / (rungs - 1);
      mesh.box(0.03, 0.012, width - railWeb, {at: [x, base + 0.016, 0]});
    }

    // 절 이음판. 긴 트레이가 한 장으로 뽑혀 나온 것처럼 보이지 않게 하는 디테일이다.
    const splices = Math.min(MAX_SPLICES, Math.floor(length / SECTION_LENGTH));
    for (let i = 1; i <= splices; i++) {
      const x = -length / 2 + i * SECTION_LENGTH;
      if (x > length / 2 - 0.2) {
        break;
      }
      for (const zs of [1, -1]) {
        mesh.box(0.18, railHeight - 0.014, 0.005, {
          at: [x, base + railHeight / 2, zs * (halfWidth + 0.007)],
        });
      }
    }

    // 트라피즈 행거. 천장 높이는 빌더가 알 수 없으니 무한정 올리는 대신 고정 드롭
    // 위에서 앵커 플레이트로 끊는다 — 실제 슬래브는 씬 쪽 구조물이 덮는다.
    const hangers = Math.min(
      MAX_HANGERS,
      Math.max(2, Math.floor(length / HANGER_SPACING) + 1)
    );
    const hangerInset = Math.min(0.2, length / 8);
    const rodZ = halfWidth + 0.035;
    const rodBottom = base - 0.05;
    const rodTop = base + railHeight + 0.45;
    for (let i = 0; i < hangers; i++) {
      const shift = i === 0 ? hangerInset : i === hangers - 1 ? -hangerInset : 0;
      const x = -length / 2 + (length * i) / (hangers - 1) + shift;
      mesh.material('frame').box(0.05, 0.045, width + 0.16, {at: [x, base - 0.028, 0]});
      mesh.material('metal');
      for (const zs of [1, -1]) {
        mesh.cylinder(0.007, 0.007, rodTop - rodBottom, {
          at: [x, (rodBottom + rodTop) / 2, zs * rodZ],
          segments: 8,
          caps: false,
        });
        mesh.box(0.07, 0.012, 0.07, {at: [x, rodTop + 0.006, zs * rodZ]});
      }
    }

    if (cables) {
      const inner = Math.max(0.04, width - 0.05);
      const bundles = Math.min(4, Math.max(1, Math.floor(width / 0.09)));
      const slot = inner / bundles;
      const cableRadius = Math.min(0.035, slot * 0.4);
      for (let i = 0; i < bundles; i++) {
        // 마지막 다발만 색을 달리해 전력선과 통신선을 구분한다.
        mesh.material(i === bundles - 1 ? 'accent' : 'rubber');
        // 다발 길이를 트레이에 정확히 맞춘다 — 트레이를 이어 붙였을 때 케이블도
        // 끊김 없이 이어진 것처럼 보이는 것이 이 에셋의 쓰임새다.
        mesh.cylinder(cableRadius, cableRadius, length, {
          at: [0, base + 0.022 + cableRadius, -inner / 2 + slot * (i + 0.5)],
          rotation: {z: Math.PI / 2},
          segments: 10,
          caps: false,
        });
      }
    }

    // 회로 식별 라벨. 이게 없으면 천장에 매달린 회색 사다리로만 읽힌다.
    mesh.material('warning');
    const tagInset = Math.min(0.4, length / 4);
    for (const x of [-length / 2 + tagInset, length / 2 - tagInset]) {
      mesh.box(0.1, 0.032, 0.004, {at: [x, base + railHeight / 2, halfWidth + 0.009]});
    }

    return mesh.finish();
  },
};

export default cableTray;
