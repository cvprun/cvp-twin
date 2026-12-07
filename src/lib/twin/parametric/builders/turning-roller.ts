import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

const RAD = Math.PI / 180;

/** 레일 길이(m). 대차가 관 길이 방향으로 자리를 옮기는 구간이다. */
const RAIL_LENGTH = 3;

/**
 * 터닝 롤러(파이프 회전 지지 대차).
 *
 * 도면의 Turning Roller 다. 관 축이 +X 이므로 롤러 축도 +X 고, 두 롤러는 Z 로
 * 벌어져 관을 받친다. 벌림(`spacing`)이 곧 받칠 수 있는 관 지름을 정한다.
 *
 * 회전을 `spin` 이 아니라 `joint`(목표 각)로 낸 이유는 뷰어가 `spin` 을 소비하지
 * 않아서이고, 민무늬 원기둥은 돌아도 도는 것으로 보이지 않으므로 **림 인덱스 마커와
 * 단면 볼트**를 함께 돌린다 — 회전을 읽히게 하는 것이 이 부품들의 존재 이유다.
 */
const turningRoller: ParametricBuilder = {
  id: 'turning-roller',
  nameKey: 'turningRoller',
  category: 'machine',
  tags: ['welding', 'roller', 'rotator', 'pipe', 'shipbuilding', 'turning'],
  anim: [{name: 'rotate', kind: 'joint'}],
  params: {
    rollerDiameter: {
      kind: 'number',
      labelKey: 'rollerDiameter',
      default: 0.35,
      min: 0.15,
      max: 0.9,
      step: 0.01,
      unit: 'm',
    },
    spacing: {
      kind: 'number',
      labelKey: 'spacing',
      default: 0.6,
      min: 0.2,
      max: 1.8,
      step: 0.05,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 0.2,
      min: 0.08,
      max: 0.6,
      step: 0.01,
      unit: 'm',
    },
    rotate: {
      kind: 'number',
      labelKey: 'rotate',
      default: 0,
      min: 0,
      max: 360,
      step: 5,
      unit: 'deg',
    },
    driven: {kind: 'boolean', labelKey: 'driven', default: true},
    rails: {kind: 'boolean', labelKey: 'rails', default: true},
  },
  build(params: ParamValues) {
    const rollerDiameter = num(params.rollerDiameter, 0.35);
    const spacing = num(params.spacing, 0.6);
    const width = num(params.width, 0.2);
    const rotate = num(params.rotate, 0) * RAD;
    const driven = bool(params.driven, true);
    const rails = bool(params.rails, true);

    const mesh = new MeshBuilder();
    const r = rollerDiameter / 2;
    const railH = rails ? 0.08 : 0;
    const frameH = 0.2;
    const frameTop = railH + frameH;
    const frameZ = spacing + width * 0.4 + 0.4;
    // 축 높이는 롤러가 프레임 보에 파묻히지 않는 선에서 정한다 — 큰 롤러를 넣으면
    // 반지름이 페데스탈보다 커져 롤러 아랫면이 보 안으로 들어간다.
    const pedTop = Math.max(0.08, r * 0.55) + r * 0.55;
    const axisY = frameTop + pedTop;
    // 구동을 붙이면 프레임이 그쪽으로 자란다. 모터가 보 밖에 매달리면 무엇에
    // 물려 있는지 실루엣에서 사라진다.
    const frameX = width + 0.5 + (driven ? 0.5 : 0);
    const frameCx = driven ? 0.25 : 0;

    if (rails) {
      mesh.material('metal');
      for (const z of [spacing / 2, -spacing / 2]) {
        mesh.box(RAIL_LENGTH, railH, 0.1, {at: [0, railH / 2, z]});
      }
    }

    // 프레임 — Z 로 길게 놓인 상자 보와 그 아래 주행 차륜.
    mesh.material('frame');
    mesh.box(frameX, frameH, frameZ, {at: [frameCx, railH + frameH / 2, 0]});
    if (rails) {
      mesh.material('metal');
      for (const z of [spacing / 2, -spacing / 2]) {
        for (const x of [width * 0.5 + 0.14, -(width * 0.5 + 0.14)]) {
          mesh.cylinder(railH * 0.75, railH * 0.75, 0.06, {
            at: [x, railH, z],
            rotation: {x: Math.PI / 2},
            segments: 10,
          });
        }
      }
    }

    // 롤러 두 벌. 축이 +X 라 관은 그대로 X 방향으로 눕는다.
    for (const rz of [spacing / 2, -spacing / 2]) {
      // 베어링 페데스탈 — 축이 어디에 물려 있는지 보이게 양쪽에 세운다.
      mesh.material('frame');
      for (const px of [width / 2 + 0.07, -(width / 2 + 0.07)]) {
        mesh.box(0.1, pedTop, 0.26, {at: [px, frameTop + pedTop / 2, rz]});
      }

      mesh.material('rubber');
      mesh.cylinder(r, r, width, {
        at: [0, axisY, rz],
        rotation: {z: Math.PI / 2},
        segments: 20,
      });

      // 단면 플랜지와 볼트 원. 볼트가 각도를 따라 돌아 회전이 읽힌다.
      mesh.material('metal');
      for (const px of [width / 2 + 0.012, -(width / 2 + 0.012)]) {
        mesh.cylinder(r * 0.45, r * 0.45, 0.024, {
          at: [px, axisY, rz],
          rotation: {z: Math.PI / 2},
          segments: 14,
        });
        for (let i = 0; i < 4; i++) {
          const a = rotate + (i * Math.PI) / 2;
          mesh.box(0.03, 0.03, 0.03, {
            at: [px, axisY + Math.cos(a) * r * 0.3, rz + Math.sin(a) * r * 0.3],
            rotation: {x: a},
          });
        }
      }

      // 림 인덱스 마커 — 회전각을 눈으로 읽는 눈금.
      mesh.material('warning');
      mesh.box(width * 0.92, 0.022, r * 0.34, {
        at: [0, axisY + Math.cos(rotate) * r, rz + Math.sin(rotate) * r],
        rotation: {x: rotate},
      });
    }

    if (driven) {
      // 기어드 모터 — 한쪽 롤러만 구동한다(실물도 한 축만 구동이고, 반대는 유동).
      const mz = spacing / 2;
      mesh.material('accent');
      mesh.box(0.26, 0.26, 0.24, {at: [width / 2 + 0.36, axisY, mz]});
      mesh.material('metal');
      mesh.cylinder(0.09, 0.09, 0.26, {
        at: [width / 2 + 0.62, axisY, mz],
        rotation: {z: Math.PI / 2},
        segments: 12,
      });
      mesh.cylinder(0.03, 0.03, 0.2, {
        at: [width / 2 + 0.16, axisY, mz],
        rotation: {z: Math.PI / 2},
        segments: 8,
      });
    }

    return mesh.finish();
  },
};

export default turningRoller;
