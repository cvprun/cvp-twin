import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';
import {
  ALONG_MINUS_X,
  ALONG_MINUS_Y,
  ALONG_PLUS_X,
  dishedHead,
  nozzle,
  saddle,
  tube,
} from '@/lib/twin/parametric/builders/vessel';

/**
 * 수평 드럼(리시버 / 세퍼레이터 / 버퍼 탱크).
 *
 * 접시형 헤드 + 안장 둘이 기본형이다. `storage-tank`(수직 사일로)와 나뉘는 지점은
 * 눕느냐 서느냐가 아니라 **압력 용기냐 대기압 탱크냐**이고, 그 차이가 접시형 헤드로
 * 드러난다 — 평평한 뚜껑은 압력을 못 견딘다.
 *
 * 레벨 게이지를 기본으로 붙이는 이유: 드럼은 안에 액면이 있는 물건이고, 트윈에서
 * 그 액면을 어디서 읽는지가 곧 계측점의 자리다.
 */
const horizontalDrum: ParametricBuilder = {
  id: 'horizontal-drum',
  nameKey: 'horizontalDrum',
  category: 'storage',
  tags: ['drum', 'vessel', 'receiver', 'process', 'plant', 'tank'],
  params: {
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 1.6,
      min: 0.5,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 4,
      min: 1,
      max: 12,
      step: 0.1,
      unit: 'm',
    },
    elevation: {
      kind: 'number',
      labelKey: 'elevation',
      default: 1,
      min: 0.3,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    manway: {kind: 'boolean', labelKey: 'manway', default: true},
    nozzles: {kind: 'boolean', labelKey: 'nozzles', default: true},
  },
  build(params: ParamValues) {
    const diameter = num(params.diameter, 1.6);
    const length = num(params.length, 4);
    const elevation = num(params.elevation, 1);
    const manway = bool(params.manway, true);
    const nozzles = bool(params.nozzles, true);

    const mesh = new MeshBuilder();
    const r = diameter / 2;
    const axisY = Math.max(elevation, r + 0.3);
    // 전체 길이에서 양 끝 헤드가 차지하는 몫을 뺀 것이 동체다.
    const rise = r * 0.5;
    const shellLen = Math.max(0.4, length - rise * 2);
    const hx = shellLen / 2;

    mesh.material('metal');
    tube(mesh, {at: [0, axisY, 0], length: shellLen, radius: r, wall: r * 0.06});
    for (const [x, rotation] of [
      [hx, ALONG_PLUS_X],
      [-hx, ALONG_MINUS_X],
    ] as const) {
      dishedHead(mesh, {at: [x, axisY, 0], radius: r, rotation, material: 'metal'});
    }

    // 원주 용접선 — 동체가 판을 말아 이은 것임을 보이는 줄.
    mesh.material('frame');
    const seams = Math.max(1, Math.min(5, Math.floor(shellLen / 1.6)));
    for (let i = 1; i <= seams; i++) {
      mesh.cylinder(r + 0.008, r + 0.008, 0.025, {
        at: [-hx + (shellLen * i) / (seams + 1), axisY, 0],
        rotation: {z: Math.PI / 2},
        segments: 24,
        caps: false,
      });
    }

    if (manway) {
      // 맨홀 — 사람이 들어가는 구멍이라 지름이 규격(약 500 mm)이다. 용기 크기를
      // 따라 키우면 축척 감각이 무너진다.
      const manR = Math.min(r * 0.55, 0.28);
      // 목 길이도 규격을 따른다 — 지름만 규격에 묶고 길이를 용기 크기에 비례시키면
      // 큰 드럼에서 맨홀이 굴뚝처럼 솟는다.
      const neck = Math.min(r * 0.35, 0.35);
      nozzle(mesh, {
        at: [-hx + shellLen * 0.22, axisY + r * 0.96, 0],
        radius: manR,
        length: neck,
      });
      mesh.material('frame');
      mesh.cylinder(manR * 1.75, manR * 1.75, 0.05, {
        at: [-hx + shellLen * 0.22, axisY + r * 0.96 + neck + 0.07, 0],
        segments: 16,
      });
      // 경첩 — 뚜껑이 열리는 물건임이 보이게.
      mesh.material('metal');
      mesh.box(0.1, 0.12, 0.06, {
        at: [-hx + shellLen * 0.22 - manR * 1.8, axisY + r * 0.96 + neck + 0.02, 0],
      });
    }

    if (nozzles) {
      const nozzleR = Math.max(0.05, r * 0.16);
      // 아래로 뻗는 노즐은 바닥까지의 여유가 상한이다.
      const drop = Math.max(0.08, Math.min(r * 0.4, axisY - r * 0.96 - 0.2));
      nozzle(mesh, {
        at: [hx - shellLen * 0.2, axisY + r * 0.96, 0],
        radius: nozzleR,
        length: r * 0.4,
      });
      nozzle(mesh, {
        at: [0, axisY - r * 0.96, 0],
        rotation: ALONG_MINUS_Y,
        radius: nozzleR,
        length: drop,
      });

      // 레벨 게이지 — 옆면에 붙은 유리관과 위아래 인출 노즐.
      const gz = r * 0.94;
      const gx = hx - shellLen * 0.34;
      mesh.material('metal');
      for (const dy of [r * 0.45, -r * 0.45]) {
        mesh.cylinder(nozzleR * 0.42, nozzleR * 0.42, r * 0.3, {
          at: [gx, axisY + dy, gz + r * 0.15],
          rotation: {x: Math.PI / 2},
          segments: 8,
        });
      }
      mesh.material('glass');
      mesh.cylinder(nozzleR * 0.32, nozzleR * 0.32, r * 0.9, {
        at: [gx, axisY, gz + r * 0.3],
        segments: 10,
      });
    }

    for (const sign of [1, -1]) {
      saddle(mesh, {
        x: sign * hx * 0.6,
        axisY,
        radius: r,
        width: Math.max(0.18, r * 0.34),
      });
    }

    return mesh.finish();
  },
};

export default horizontalDrum;
