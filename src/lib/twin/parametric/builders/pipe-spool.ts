import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num, pick} from '@/lib/twin/parametric/builders/shared';
import {ringSegments, saddle, tube} from '@/lib/twin/parametric/builders/vessel';

const ENDS = ['plain', 'flange'] as const;

/**
 * 대구경 관재(스풀 / 튜브).
 *
 * 도면의 Trunk 다. 터닝 롤러 위에 눕히거나 안장 위에 올려 두고 용접하는 **가공
 * 대상물**이라 설비가 아니라 소품(prop)으로 분류한다.
 *
 * 중공관이라 끝이 뚫려 보인다. 원기둥으로 그리면 같은 실루엣이라도 봉으로 읽히고,
 * 관재를 다루는 현장에서는 그 차이가 곧 무슨 공정인지의 차이다.
 */
const pipeSpool: ParametricBuilder = {
  id: 'pipe-spool',
  nameKey: 'pipeSpool',
  category: 'prop',
  tags: ['pipe', 'spool', 'tube', 'workpiece', 'shipbuilding', 'plant'],
  params: {
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 2.4,
      min: 0.3,
      max: 6,
      step: 0.1,
      unit: 'm',
    },
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 8,
      min: 1,
      max: 20,
      step: 0.5,
      unit: 'm',
    },
    wall: {
      kind: 'number',
      labelKey: 'wall',
      default: 0.03,
      min: 0.005,
      max: 0.2,
      step: 0.005,
      unit: 'm',
    },
    ends: {kind: 'enum', labelKey: 'ends', default: 'plain', options: ENDS},
    saddles: {kind: 'boolean', labelKey: 'saddles', default: true},
    rings: {kind: 'boolean', labelKey: 'rings', default: false},
  },
  build(params: ParamValues) {
    const diameter = num(params.diameter, 2.4);
    const length = num(params.length, 8);
    const wall = num(params.wall, 0.03);
    const ends = pick(params.ends, ENDS, 'plain');
    const saddles = bool(params.saddles, true);
    const rings = bool(params.rings, false);

    const mesh = new MeshBuilder();
    const r = diameter / 2;
    const clearance = saddles ? Math.min(0.6, Math.max(0.2, r * 0.2)) : 0.02;
    // 플랜지는 관보다 크다. 바닥 직치일 때 관 반지름만 보고 높이를 잡으면 플랜지가
    // 바닥을 파고든다 — 실물도 그래서 플랜지 스풀은 굄목을 더 높이 받친다.
    const faceR = r * 1.16 + 0.03;
    const axisY =
      ends === 'flange' ? Math.max(r + clearance, faceR + 0.03) : r + clearance;
    const segments = ringSegments(r);
    const supportX = length * 0.28;

    mesh.material('metal');
    tube(mesh, {at: [0, axisY, 0], length, radius: r, wall, segments});

    // 길이 방향 용접 심. 관재가 어떻게 말려 만들어졌는지를 보이는 한 줄이라,
    // 이것 하나로 봉이 아니라 판을 만 관으로 읽힌다.
    mesh.material('warning');
    mesh.box(length * 0.94, 0.014, Math.max(0.04, r * 0.09), {
      at: [0, axisY + r + 0.007, 0],
    });

    if (rings) {
      // 보강링(스티프너). 진원도를 잡는 부품이라 큰 관재에만 붙는다.
      mesh.material('frame');
      const count = Math.max(1, Math.min(6, Math.floor(length / 2.2)));
      for (let i = 1; i <= count; i++) {
        mesh.cylinder(
          r + Math.max(0.03, r * 0.05),
          r + Math.max(0.03, r * 0.05),
          0.07,
          {
            at: [-length / 2 + (length * i) / (count + 1), axisY, 0],
            rotation: {z: Math.PI / 2},
            segments,
            caps: false,
          }
        );
      }
    }

    if (ends === 'flange') {
      // 플랜지는 보어가 남아야 관 끝이 계속 뚫려 보인다 — 원판으로 막으면 관이
      // 아니라 봉이 된다. 그래서 여기서도 링(arcBand)을 쓴다.
      const boltR = Math.min(0.05, Math.max(0.018, r * 0.06));
      const bolts = Math.max(6, Math.min(16, Math.round(r * 8)));
      for (const sign of [1, -1]) {
        const x = (sign * length) / 2 - sign * 0.02;
        mesh.material('accent');
        mesh.arcBand(r, faceR, 0.04, 360, {
          at: [x, axisY, 0],
          rotation: {z: Math.PI / 2},
          segments,
        });
        mesh.material('metal');
        for (let i = 0; i < bolts; i++) {
          const a = (i / bolts) * Math.PI * 2;
          mesh.box(0.05, boltR, boltR, {
            at: [
              x,
              axisY + Math.cos(a) * (faceR - boltR),
              Math.sin(a) * (faceR - boltR),
            ],
            rotation: {x: a},
          });
        }
      }
    }

    if (saddles) {
      for (const sign of [1, -1]) {
        saddle(mesh, {
          x: sign * supportX,
          axisY,
          radius: r,
          width: Math.max(0.2, r * 0.32),
        });
      }
    } else {
      // 바닥 직치면 굄목을 받친다. 굄목 없는 관재는 굴러갈 물건으로 읽힌다.
      mesh.material('frame');
      for (const sign of [1, -1]) {
        mesh.box(Math.max(0.2, r * 0.3), Math.max(0.06, r * 0.16), r * 1.5, {
          at: [sign * supportX, Math.max(0.03, r * 0.08), 0],
        });
      }
    }

    return mesh.finish();
  },
};

export default pipeSpool;
