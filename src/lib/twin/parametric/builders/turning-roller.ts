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
 * 허브 볼트**를 함께 돌린다 — 회전을 읽히게 하는 것이 이 부품들의 존재 이유다. 그래서 `warning`
 * 재질은 림 마커에만 쓴다(시험이 그 무게중심으로 회전을 읽는다).
 *
 * 프레임은 Z 로 긴 보 둘과 가로보로 짠 용접 구조이고, 롤러마다 양쪽 받침대 위 베어링 블록이 크롬
 * 축을 문다. 롤러는 모서리를 죽인 우레탄 타이어와 강철 허브다. 레일을 깔면 대차 바퀴가 프레임
 * 아래 틈으로 드러난다.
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
    // 레일 위에서는 프레임 아래에 바퀴가 보일 틈을 둔다.
    const frameBottom = rails ? railH + 0.045 : 0;
    const beamH = frameTop - frameBottom;
    const frameZ = spacing + width * 0.4 + 0.4;
    // 축 높이는 롤러가 프레임 보에 파묻히지 않는 선에서 정한다 — 큰 롤러를 넣으면
    // 반지름이 페데스탈보다 커져 롤러 아랫면이 보 안으로 들어간다.
    const pedTop = Math.max(0.08, r * 0.55) + r * 0.55;
    const axisY = frameTop + pedTop;
    // 구동을 붙이면 프레임이 그쪽으로 자란다. 모터가 보 밖에 매달리면 무엇에
    // 물려 있는지 실루엣에서 사라진다.
    const frameX = width + 0.5 + (driven ? 0.5 : 0);
    const frameCx = driven ? 0.25 : 0;
    const pedX = width / 2 + 0.07;

    if (rails) {
      // 레일 — 밑판 · 복부 · 머리의 세 단. 상자 하나보다 레일로 읽힌다.
      mesh.material('steel');
      for (const z of [spacing / 2, -spacing / 2]) {
        mesh.box(RAIL_LENGTH, 0.016, 0.1, {at: [0, 0.008, z]});
        mesh.box(RAIL_LENGTH, railH - 0.04, 0.022, {
          at: [0, 0.016 + (railH - 0.04) / 2, z],
        });
      }
      mesh.material('chrome');
      for (const z of [spacing / 2, -spacing / 2]) {
        mesh.box(RAIL_LENGTH, 0.024, 0.05, {at: [0, railH - 0.012, z]});
      }
    }

    // 프레임 — Z 로 긴 보 둘 · 양끝 가로보 · 롤러 밑 가로보. 용접 구조라 보 사이가 비어 보인다.
    mesh.material('accent');
    const longX = frameX / 2 - 0.05;
    for (const sx of [1, -1]) {
      mesh.bevelBox(0.1, beamH, frameZ, {
        at: [frameCx + sx * longX, frameBottom + beamH / 2, 0],
        bevel: 0.012,
      });
    }
    for (const sz of [1, -1]) {
      mesh.box(frameX - 0.2, beamH * 0.8, 0.08, {
        at: [
          frameCx,
          frameBottom + beamH * 0.4 + beamH * 0.1,
          sz * (frameZ / 2 - 0.04),
        ],
      });
      // 롤러 밑 가로보 — 받침대가 이 위에 선다.
      mesh.box(frameX - 0.2, beamH - 0.012, 0.22, {
        at: [frameCx, frameBottom + (beamH - 0.012) / 2, (sz * spacing) / 2],
      });
    }
    // 덮개판 — 받침대 자리.
    mesh.material('steel');
    for (const sz of [1, -1]) {
      mesh.box(frameX - 0.2, 0.012, 0.28, {
        at: [frameCx, frameTop - 0.006, (sz * spacing) / 2],
      });
    }

    if (rails) {
      // 대차 바퀴 — 레일 머리 위를 구른다.
      const wheelR = 0.05;
      for (const z of [spacing / 2, -spacing / 2]) {
        for (const x of [width * 0.5 + 0.14, -(width * 0.5 + 0.14)]) {
          mesh.material('steel');
          mesh.cylinder(wheelR, wheelR, 0.05, {
            at: [x, railH + wheelR, z],
            rotation: {x: Math.PI / 2},
            segments: 12,
          });
          mesh.material('chrome');
          mesh.cylinder(wheelR * 1.25, wheelR * 1.25, 0.01, {
            at: [x, railH + wheelR, z + 0.03],
            rotation: {x: Math.PI / 2},
            segments: 12,
          });
        }
      }
    }

    // 롤러 두 벌. 축이 +X 라 관은 그대로 X 방향으로 눕는다.
    const hubR = r * 0.6;
    const tyre: [number, number][] = [
      [hubR, -width / 2],
      [r * 0.94, -width / 2],
      [r, -width / 2 + Math.min(0.014, width * 0.12)],
      [r, width / 2 - Math.min(0.014, width * 0.12)],
      [r * 0.94, width / 2],
      [hubR, width / 2],
    ];
    for (const rz of [spacing / 2, -spacing / 2]) {
      // 받침대 + 베어링 블록 — 축이 어디에 물려 있는지 보이게 양쪽에 세운다.
      for (const px of [pedX, -pedX]) {
        mesh.material('accent');
        mesh.box(0.07, pedTop - 0.05, 0.22, {
          at: [px, frameTop + (pedTop - 0.05) / 2, rz],
        });
        mesh.material('steel');
        mesh.bevelBox(0.09, 0.1, 0.26, {
          at: [px, axisY - 0.03, rz],
          bevel: 0.015,
        });
        mesh.material('chrome');
        for (const bz of [0.09, -0.09]) {
          mesh.cylinder(0.012, 0.012, 0.012, {
            at: [px, axisY + 0.026, rz + bz],
            segments: 6,
          });
        }
      }
      mesh.material('chrome');
      mesh.cylinder(0.028, 0.028, pedX * 2 + 0.1, {
        at: [0, axisY, rz],
        rotation: {z: Math.PI / 2},
        segments: 10,
      });

      mesh.material('rubber');
      mesh.lathe(tyre, {
        at: [0, axisY, rz],
        rotation: {z: Math.PI / 2},
        segments: 24,
        crease: 30,
      });

      // 허브와 볼트 원. 볼트가 각도를 따라 돌아 회전이 읽힌다.
      mesh.material('steel');
      mesh.cylinder(hubR, hubR, width + 0.008, {
        at: [0, axisY, rz],
        rotation: {z: Math.PI / 2},
        segments: 16,
      });
      mesh.material('chrome');
      for (const px of [width / 2 + 0.004, -(width / 2 + 0.004)]) {
        mesh.cylinder(hubR * 0.4, hubR * 0.4, 0.02, {
          at: [px, axisY, rz],
          rotation: {z: Math.PI / 2},
          segments: 12,
        });
        for (let i = 0; i < 6; i++) {
          const a = rotate + (i * Math.PI) / 3;
          mesh.box(0.016, 0.02, 0.02, {
            at: [px, axisY + Math.cos(a) * hubR * 0.72, rz + Math.sin(a) * hubR * 0.72],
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
      // 감속기 상자 · 전동기 몸통(회전체) · 냉각 핀 · 단자함 · 받침.
      const mz = spacing / 2;
      const gx = width / 2 + 0.36;
      mesh.material('accent');
      mesh.box(0.24, axisY - 0.13 - frameTop, 0.22, {
        at: [gx + 0.1, (axisY - 0.13 + frameTop) / 2, mz],
      });
      mesh.material('steel');
      mesh.bevelBox(0.26, 0.26, 0.24, {at: [gx, axisY, mz], bevel: 0.025});
      mesh.material('housing');
      mesh.lathe(
        [
          [0, -0.13],
          [0.085, -0.13],
          [0.09, -0.11],
          [0.09, 0.1],
          [0.07, 0.13],
          [0, 0.13],
        ],
        {at: [width / 2 + 0.62, axisY, mz], rotation: {z: -Math.PI / 2}, segments: 14}
      );
      for (let i = 0; i < 4; i++) {
        const a = Math.PI * (0.2 + i * 0.2);
        mesh.box(0.2, 0.02, 0.012, {
          at: [width / 2 + 0.62, axisY + Math.sin(a) * 0.092, mz + Math.cos(a) * 0.092],
          rotation: {x: -a + Math.PI / 2},
        });
      }
      mesh.box(0.08, 0.05, 0.08, {at: [width / 2 + 0.6, axisY + 0.11, mz]});
      mesh.material('chrome');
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
