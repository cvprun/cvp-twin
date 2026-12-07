import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, int} from '@/lib/twin/parametric/builders/shared';

/**
 * 가스 실린더 보관 랙.
 *
 * 실린더는 반드시 묶여 있어야 하는 물건이라, 체인 바 두 줄이 이 에셋의 요점이다
 * (안전 점검에서 제일 먼저 보는 자리). 케이지를 끄면 옥외 벽면 거치대가 된다.
 */
const gasCylinderRack: ParametricBuilder = {
  id: 'gas-cylinder-rack',
  nameKey: 'gasCylinderRack',
  category: 'storage',
  tags: ['gas', 'cylinder', 'bottle', 'safety', 'rack'],
  params: {
    cylinders: {kind: 'integer', labelKey: 'cylinders', default: 6, min: 2, max: 12},
    caged: {kind: 'boolean', labelKey: 'caged', default: true},
  },
  build(params: ParamValues) {
    const cylinders = Math.min(12, int(params.cylinders, 6));
    const caged = bool(params.caged, true);

    // 산업용 40 L 실린더: 지름 0.23 m · 높이 1.5 m(보호캡 포함 1.62).
    const r = 0.115;
    const bodyH = 1.5;
    const pitch = r * 2 + 0.05;
    const frameH = 1.75;
    const depth = 0.42;
    const width = cylinders * pitch + 0.12;
    const bar = 0.035;

    const mesh = new MeshBuilder();
    const baseH = 0.06;
    const fz = depth / 2 - bar / 2;
    const fx = width / 2 - bar / 2;

    // 바닥판과 기둥 · 윗 테두리 — 아연 도금 각관 틀.
    mesh.material('steel');
    mesh.box(width, baseH, depth, {at: [0, baseH / 2, 0]});
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) {
        mesh.box(bar, frameH - baseH, bar, {
          at: [sx * fx, baseH + (frameH - baseH) / 2, sz * fz],
        });
      }
      mesh.box(bar, bar, depth - bar * 2, {at: [sx * fx, frameH - bar / 2, 0]});
    }
    for (const sz of [1, -1]) {
      mesh.box(width, bar, bar, {at: [0, frameH - bar / 2, sz * fz]});
    }

    // 실린더 — 몸통 · 색 표시 어깨 · 보호캡. 어깨 곡선과 캡이 없으면 파이프로 보인다. 어깨는 가스 종류를
    // 알리는 색띠 자리(EN 1089-3)라 몸통과 다른 색으로 칠한다.
    const shoulderY = bodyH * 0.8;
    const bodyProfile: [number, number][] = [
      [0, 0],
      [r * 0.86, 0],
      [r, 0.025],
      [r, shoulderY],
    ];
    const shoulderProfile: [number, number][] = [
      [r, shoulderY],
      [r * 0.97, bodyH * 0.87],
      [r * 0.85, bodyH * 0.93],
      [r * 0.6, bodyH * 0.972],
      [r * 0.34, bodyH * 0.994],
      [r * 0.3, bodyH],
    ];
    // 튤립형 밸브 보호캡 — 밸브를 덮어 운반 중 부러지지 않게 한다.
    const capProfile: [number, number][] = [
      [r * 0.56, 0],
      [r * 0.6, 0.015],
      [r * 0.6, 0.075],
      [r * 0.5, 0.11],
      [r * 0.2, 0.125],
      [0, 0.125],
    ];
    for (let i = 0; i < cylinders; i++) {
      const x = -width / 2 + 0.06 + pitch * (i + 0.5);
      mesh.lathe(bodyProfile, {at: [x, baseH, 0], segments: 12, material: 'accent'});
      mesh.lathe(shoulderProfile, {
        at: [x, baseH, 0],
        segments: 12,
        crease: 50,
        material: 'paint',
      });
      mesh.lathe(capProfile, {
        at: [x, baseH + bodyH - 0.02, 0],
        segments: 8,
        crease: 50,
        material: 'steel',
      });
    }

    // 구속 체인 두 줄 — 실린더 앞을 가로지른다. 고리를 눕힌 것과 세운 것을 번갈아 이어야 봉이 아니라 체인으로
    // 읽힌다(안전 점검에서 제일 먼저 보는 자리).
    mesh.material('metal');
    const linkPitch = 0.08;
    const run = width - bar * 2;
    const links = Math.max(2, Math.round(run / linkPitch));
    for (const y of [baseH + bodyH * 0.35, baseH + bodyH * 0.72]) {
      for (let k = 0; k < links; k++) {
        const x = -run / 2 + (run * (k + 0.5)) / links;
        const flat = k % 2 === 0;
        mesh.box(linkPitch + 0.012, flat ? 0.02 : 0.007, flat ? 0.007 : 0.02, {
          at: [x, y, r + 0.016],
        });
      }
    }

    if (caged) {
      // 케이지 — 뒷면·측면 격자와 지붕. 옥외 보관장의 표준 형상이다.
      mesh.material('metal');
      for (let i = 0; i < 7; i++) {
        const y = 0.1 + (i * (frameH - 0.2)) / 6;
        mesh.box(width - bar, 0.016, 0.016, {at: [0, y, -(depth / 2 - bar)]});
      }
      const verticals = Math.max(4, Math.round(width / 0.3));
      for (let i = 0; i < verticals; i++) {
        const x = -width / 2 + bar + (i * (width - bar * 2)) / (verticals - 1);
        mesh.box(0.016, frameH - 0.1, 0.016, {
          at: [x, frameH / 2, -(depth / 2 - bar)],
        });
      }
      for (const sx of [1, -1]) {
        for (let i = 0; i < 5; i++) {
          const y = 0.15 + (i * (frameH - 0.3)) / 4;
          mesh.box(0.016, 0.016, depth - bar * 2, {
            at: [sx * (width / 2 - bar), y, 0],
          });
        }
      }
      // 지붕 — 비를 막는 처마. 모서리를 깎아 판금 지붕으로 읽히게 한다.
      mesh.bevelBox(width + 0.08, 0.04, depth + 0.06, {
        at: [0, frameH + 0.02, 0],
        bevel: 0.012,
        material: 'frame',
      });
      // 위험물 표지 — 앞 윗 테두리 가운데에 매단 마름모판.
      mesh.box(0.17, 0.17, 0.004, {
        at: [0, frameH - bar - 0.13, depth / 2 + 0.002],
        rotation: {z: Math.PI / 4},
        material: 'warning',
      });
    }

    return mesh.finish();
  },
};

export default gasCylinderRack;
