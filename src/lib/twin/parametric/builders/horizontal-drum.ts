import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';
import {
  ALONG_MINUS_X,
  ALONG_MINUS_Y,
  ALONG_PLUS_X,
  boltCircle,
  dishedHead,
  girthSeam,
  nameplate,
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
 *
 * 모습: 2:1 타원 머리와 원주 용접선, 콘크리트 받침 위의 안장 둘, 위쪽의 맨홀(볼트로 조인 뚜껑 · 경첩 · 손잡이)
 * 과 인양 러그, 입구 노즐 · 안전밸브 · 압력계, 앞면의 자석식 레벨 게이지와 명판, 아래 배출 노즐.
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
    const topY = axisY + r * 0.96;

    mesh.material('metal');
    tube(mesh, {at: [0, axisY, 0], length: shellLen, radius: r, wall: r * 0.06});
    for (const [x, rotation] of [
      [hx, ALONG_PLUS_X],
      [-hx, ALONG_MINUS_X],
    ] as const) {
      dishedHead(mesh, {at: [x, axisY, 0], radius: r, rotation, material: 'metal'});
      // 머리와 동체의 이음도 용접선이다.
      girthSeam(mesh, {at: [x, axisY, 0], radius: r, rotation: ALONG_PLUS_X});
    }

    // 원주 용접선 — 동체가 판을 말아 이은 것임을 보이는 줄.
    const seams = Math.max(1, Math.min(5, Math.floor(shellLen / 1.6)));
    for (let i = 1; i <= seams; i++) {
      girthSeam(mesh, {
        at: [-hx + (shellLen * i) / (seams + 1), axisY, 0],
        radius: r,
        rotation: ALONG_PLUS_X,
      });
    }

    // 인양 러그 — 위쪽 양 끝의 구멍 뚫린 판 둘. 드럼이 크레인으로 놓이는 물건이라는 표시다.
    mesh.material('steel');
    const lug = Math.max(0.06, Math.min(0.16, r * 0.12));
    for (const sign of [1, -1]) {
      const x = sign * hx * 0.82;
      mesh.box(lug * 1.6, lug, Math.max(0.015, lug * 0.25), {
        at: [x, axisY + r + lug * 0.35, 0],
      });
      mesh.material('rubber');
      mesh.box(lug * 0.45, lug * 0.45, Math.max(0.015, lug * 0.25) + 0.004, {
        at: [x, axisY + r + lug * 0.5, 0],
      });
      mesh.material('steel');
    }

    if (manway) {
      // 맨홀 — 사람이 들어가는 구멍이라 지름이 규격(약 500 mm)이다. 용기 크기를
      // 따라 키우면 축척 감각이 무너진다.
      const manR = Math.min(r * 0.55, 0.28);
      // 목 길이도 규격을 따른다 — 지름만 규격에 묶고 길이를 용기 크기에 비례시키면
      // 큰 드럼에서 맨홀이 굴뚝처럼 솟는다.
      const neck = Math.min(r * 0.35, 0.35);
      const mx = -hx + shellLen * 0.22;
      nozzle(mesh, {at: [mx, topY, 0], radius: manR, length: neck});
      // 뚜껑(블라인드) — 목의 플랜지 위에 같은 지름의 판이 볼트로 조여 있다.
      const flangeTop = topY + neck + manR * 0.15;
      const lidT = Math.max(0.02, manR * 0.14);
      mesh.material('steel');
      mesh.cylinder(manR * 1.7, manR * 1.7, lidT, {
        at: [mx, flangeTop + lidT / 2 + 0.003, 0],
        segments: 16,
      });
      boltCircle(mesh, {
        at: [mx, flangeTop + lidT + 0.012, 0],
        radius: manR * 1.46,
        count: 8,
        size: Math.max(0.018, manR * 0.11),
        height: 0.024,
        phase: Math.PI / 8,
      });
      // 손잡이 — 뚜껑 위의 고리.
      mesh.material('chrome');
      const grip = manR * 0.5;
      for (const dx of [-grip, grip]) {
        mesh.box(0.02, 0.05, 0.02, {at: [mx + dx, flangeTop + lidT + 0.025, 0]});
      }
      mesh.box(grip * 2 + 0.02, 0.02, 0.02, {at: [mx, flangeTop + lidT + 0.05, 0]});
      // 경첩 — 뚜껑이 열리는 물건임이 보이게.
      mesh.material('steel');
      mesh.box(0.1, lidT + manR * 0.3 + 0.04, 0.07, {
        at: [mx - manR * 1.78, flangeTop - manR * 0.15 + lidT / 2, 0],
      });
    }

    if (nozzles) {
      const nozzleR = Math.max(0.05, r * 0.16);
      // 아래로 뻗는 노즐은 바닥까지의 여유가 상한이다.
      const drop = Math.max(0.08, Math.min(r * 0.4, axisY - r * 0.96 - 0.2));
      // 입구(위) · 출구(아래).
      nozzle(mesh, {
        at: [hx - shellLen * 0.2, topY, 0],
        radius: nozzleR,
        length: r * 0.4,
      });
      nozzle(mesh, {
        at: [0, axisY - r * 0.96, 0],
        rotation: ALONG_MINUS_Y,
        radius: nozzleR,
        length: drop,
      });
      // 배출(드레인) — 왼쪽 끝 아래의 작은 노즐.
      nozzle(mesh, {
        at: [-hx * 0.7, axisY - r * 0.98, 0],
        rotation: ALONG_MINUS_Y,
        radius: Math.max(0.03, nozzleR * 0.5),
        length: Math.min(drop, 0.15),
      });

      // 안전밸브(PSV) — 짧은 노즐 위의 밸브 몸통과 스프링 덮개. 압력 용기의 가장 중요한 안전장치다. 아주 작은
      // 드럼에서는 밸브가 맨홀보다 높이 솟아 키가 바뀌므로 두지 않는다.
      const psvX = hx - shellLen * 0.05;
      const psvR = Math.max(0.035, Math.min(0.07, r * 0.06));
      const psvNeck = Math.max(0.05, r * 0.06);
      if (r >= 0.4) {
        nozzle(mesh, {at: [psvX, axisY + r * 0.97, 0], radius: psvR, length: psvNeck});
        const body = axisY + r * 0.97 + psvNeck + psvR * 0.15;
        mesh.material('signal');
        mesh.lathe(
          [
            [psvR * 1.5, 0],
            [psvR * 1.5, psvR * 1.2],
            [psvR * 1.1, psvR * 1.5],
            [psvR * 0.8, psvR * 3.6],
            [psvR * 0.55, psvR * 3.6],
            [0, psvR * 3.8],
          ],
          {at: [psvX, body, 0], segments: 10}
        );
        // 토출 측 — 옆으로 나간 짧은 관.
        mesh.material('metal');
        mesh.cylinderBetween(
          [psvX, body + psvR * 0.7, 0],
          [psvX, body + psvR * 0.7, -psvR * 3],
          psvR * 0.7,
          {segments: 8}
        );
      }

      // 압력계 — 입구 노즐 옆의 작은 관 끝에 앞을 보는 다이얼.
      const piX = -hx + shellLen * 0.45;
      const piH = Math.max(0.05, r * 0.18);
      mesh.material('steel');
      mesh.cylinder(0.012, 0.012, piH, {at: [piX, topY + piH / 2, 0], segments: 6});
      mesh.cylinder(0.065, 0.065, 0.035, {
        at: [piX, topY + piH + 0.05, 0],
        rotation: {x: Math.PI / 2},
        segments: 14,
      });
      mesh.material('housing');
      mesh.cylinder(0.055, 0.055, 0.004, {
        at: [piX, topY + piH + 0.05, 0.019],
        rotation: {x: Math.PI / 2},
        segments: 14,
      });

      // 레벨 게이지 — 옆면(+Z)의 자석식 게이지. 위아래 인출 노즐에 매달린 챔버와 앞면의 플랩 띠(아래 액면 빨강,
      // 위 빈 칸 흰색).
      const gx = hx - shellLen * 0.34;
      const span = r * 1.1;
      const chamberR = Math.max(0.025, nozzleR * 0.42);
      const gz = r + Math.max(0.05, r * 0.18);
      mesh.material('steel');
      for (const dy of [span / 2, -span / 2]) {
        const z0 = Math.sqrt(Math.max(0, r * r - dy * dy)) - 0.01;
        mesh.cylinderBetween(
          [gx, axisY + dy, z0],
          [gx, axisY + dy, gz],
          chamberR * 0.6,
          {
            segments: 8,
          }
        );
      }
      mesh.material('metal');
      mesh.cylinder(chamberR, chamberR, span + chamberR * 3, {
        at: [gx, axisY, gz],
        segments: 10,
      });
      const level = 0.5;
      const fz = gz + chamberR + 0.006;
      mesh.material('signal');
      mesh.box(chamberR * 1.1, span * level, 0.01, {
        at: [gx, axisY - span / 2 + (span * level) / 2, fz],
      });
      mesh.material('housing');
      mesh.box(chamberR * 1.1, span * (1 - level), 0.01, {
        at: [gx, axisY - span / 2 + span * level + (span * (1 - level)) / 2, fz],
      });
    }

    // 명판 — 앞면 왼쪽, 동체 옆구리.
    {
      const w = Math.min(0.3, r * 0.35);
      const dy = -r * 0.32;
      nameplate(mesh, {
        at: [-hx * 0.3, axisY + dy, Math.sqrt(r * r - dy * dy) + 0.004],
        facing: Math.PI / 2,
        width: w,
        height: w * 0.65,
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
