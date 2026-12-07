import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 현장 사무실 컨테이너.
 *
 * shipping-container 와 달리 **규격이 아니라 치수를 연다** — 현장 사무동은
 * 모듈을 이어 붙여 쓰는 물건이라 길이·폭이 실제로 달라지고, 창과 문의 배치가
 * 그에 따라간다. 2층으로 쌓으면 외부 계단이 함께 생긴다(안 그리면 2층에
 * 올라갈 방법이 없는 건물이 된다).
 */
const officeContainer: ParametricBuilder = {
  id: 'office-container',
  nameKey: 'officeContainer',
  category: 'infrastructure',
  tags: ['office', 'container', 'cabin', 'site', 'modular'],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 6,
      min: 3,
      max: 12,
      step: 0.5,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 2.4,
      min: 2,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    stack: {kind: 'integer', labelKey: 'stack', default: 1, min: 1, max: 2},
    window: {kind: 'boolean', labelKey: 'window', default: true},
  },
  build(params: ParamValues) {
    const length = num(params.length, 6);
    const width = num(params.width, 2.4);
    const stack = Math.min(2, int(params.stack, 1));
    const withWindow = bool(params.window, true);

    const hx = length / 2;
    const hz = width / 2;
    const floorH = 2.6;
    const cornerT = 0.12;

    const mesh = new MeshBuilder();

    for (let level = 0; level < stack; level++) {
      const y0 = level * floorH;

      // 몸통과 모서리 기둥.
      mesh.material('accent');
      mesh.box(length, floorH - 0.06, width, {at: [0, y0 + floorH / 2, 0]});
      mesh.material('frame');
      for (const sx of [1, -1]) {
        for (const sz of [1, -1]) {
          mesh.box(cornerT, floorH, cornerT, {
            at: [sx * (hx - cornerT / 2), y0 + floorH / 2, sz * (hz - cornerT / 2)],
          });
        }
      }
      // 상·하 레일.
      for (const y of [y0 + 0.06, y0 + floorH - 0.06]) {
        for (const sz of [1, -1]) {
          mesh.box(length, 0.12, 0.08, {at: [0, y, sz * (hz - 0.04)]});
        }
      }

      // 출입문 — 한쪽 끝(+X 쪽 앞면)에 하나.
      const doorW = 0.9;
      mesh.material('metal');
      mesh.box(doorW, 2.05, 0.05, {
        at: [hx - doorW * 0.8, y0 + 1.025, hz + 0.025],
      });
      mesh.material('frame');
      mesh.box(0.06, 0.12, 0.06, {
        at: [hx - doorW * 1.2, y0 + 1.05, hz + 0.06],
      });

      // 창 — 앞면에 균등 배치. 사무동임을 보여 주는 유일한 단서라 넓게 잡는다.
      if (withWindow) {
        const windows = Math.max(1, Math.round((length - 1.6) / 1.6));
        for (let i = 0; i < windows; i++) {
          const x = -hx + 0.7 + (i * (length - 2.6)) / Math.max(1, windows - 1);
          mesh.material('glass');
          mesh.box(1.1, 0.9, 0.04, {at: [x, y0 + 1.55, hz + 0.02]});
          mesh.material('frame');
          mesh.box(1.18, 0.06, 0.05, {at: [x, y0 + 1.1, hz + 0.03]});
          mesh.material('glass');
        }
        // 뒷면에도 작은 창 하나.
        mesh.box(0.8, 0.7, 0.04, {at: [-hx * 0.4, y0 + 1.6, -hz - 0.02]});
      }
    }

    // 지붕 — 맨 위에만. 물매를 조금 주어 평지붕이 아님을 보여 준다.
    mesh.material('frame');
    mesh.box(length + 0.12, 0.08, width + 0.12, {
      at: [0, stack * floorH + 0.04, 0],
    });

    if (stack === 2) {
      // 외부 계단과 2층 통로 — 없으면 올라갈 방법이 없는 건물이 된다.
      const stairW = 0.9;
      const stairZ = hz + stairW / 2 + 0.05;
      mesh.material('metal');
      mesh.box(length * 0.5, 0.08, stairW, {
        at: [hx - length * 0.25, floorH - 0.04, stairZ],
      });
      const steps = 10;
      for (let i = 0; i < steps; i++) {
        const t = (i + 1) / steps;
        mesh.box(0.26, 0.05, stairW, {
          at: [hx - length * 0.5 - 0.15 - i * 0.26, floorH * t - 0.03, stairZ],
        });
      }
      // 난간.
      mesh.material('frame');
      for (const sz of [stairZ + stairW / 2, stairZ - stairW / 2]) {
        mesh.box(length * 0.5, 0.05, 0.05, {
          at: [hx - length * 0.25, floorH + 0.95, sz],
        });
        for (let i = 0; i < 3; i++) {
          mesh.box(0.05, 1, 0.05, {
            at: [hx - length * 0.1 - i * length * 0.18, floorH + 0.5, sz],
          });
        }
      }
    }

    return mesh.finish();
  },
};

export default officeContainer;
