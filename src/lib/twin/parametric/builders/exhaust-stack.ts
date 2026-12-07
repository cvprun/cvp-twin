import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 배기 굴뚝(자립 스택).
 *
 * 세장비가 큰 물건이라 다른 설비와 실루엣이 겹치지 않는다. 사다리와 정상부
 * 플랫폼을 그리는 이유는 장식이 아니라 점검 동선이 있다는 표시이고, 가이 와이어
 * 대신 삼각 지지대를 쓴 것은 와이어 앵커까지 그리면 발자국이 실제보다 훨씬
 * 커 보이기 때문이다.
 */
const exhaustStack: ParametricBuilder = {
  id: 'exhaust-stack',
  nameKey: 'exhaustStack',
  category: 'infrastructure',
  tags: ['stack', 'chimney', 'exhaust', 'flue', 'outdoor'],
  params: {
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 8,
      min: 3,
      max: 25,
      step: 0.5,
      unit: 'm',
    },
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 0.7,
      min: 0.3,
      max: 2,
      step: 0.05,
      unit: 'm',
    },
    ladder: {kind: 'boolean', labelKey: 'ladder', default: true},
  },
  build(params: ParamValues) {
    const height = num(params.height, 8);
    const diameter = num(params.diameter, 0.7);
    const ladder = bool(params.ladder, true);

    const r = diameter / 2;
    const baseR = Math.max(r * 1.8, diameter * 0.9);
    const baseH = 0.25;
    const shaftH = height - baseH;

    const mesh = new MeshBuilder();

    // 기초와 앵커 플랜지.
    mesh.material('frame');
    mesh.cylinder(baseR, baseR * 1.05, baseH, {
      at: [0, baseH / 2, 0],
      segments: 20,
    });
    mesh.material('metal');
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      mesh.cylinder(0.03, 0.03, 0.08, {
        at: [Math.cos(a) * baseR * 0.72, baseH + 0.04, Math.sin(a) * baseR * 0.72],
        segments: 6,
      });
    }

    // 삼각 지지대 — 세 방향. 자립 스택이 넘어지지 않는 이유를 보여 준다.
    const braceH = shaftH * 0.3;
    const braceOut = baseR * 1.5;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const len = Math.hypot(braceOut - r, braceH);
      mesh.box(0.07, len, 0.07, {
        at: [
          (Math.cos(a) * (braceOut + r)) / 2,
          baseH + braceH / 2,
          (Math.sin(a) * (braceOut + r)) / 2,
        ],
        rotation: {y: -a, z: Math.atan2(braceOut - r, braceH)},
      });
      mesh.box(0.14, 0.06, 0.14, {
        at: [Math.cos(a) * braceOut, baseH * 0.6, Math.sin(a) * braceOut],
      });
    }

    // 스택 몸통 — 위로 갈수록 아주 약간 가늘어진다.
    mesh.material('accent');
    mesh.cylinder(r * 0.92, r, shaftH, {
      at: [0, baseH + shaftH / 2, 0],
      segments: 20,
      caps: false,
    });
    // 이음 플랜지 몇 줄.
    mesh.material('metal');
    const joints = Math.max(1, Math.round(shaftH / 3));
    for (let i = 1; i <= joints; i++) {
      const y = baseH + (i * shaftH) / (joints + 1);
      mesh.cylinder(r * 1.1, r * 1.1, 0.06, {at: [0, y, 0], segments: 20});
    }

    // 정상부 — 레인캡과 점검 플랫폼 난간. 전고가 파라미터와 정확히 맞도록
    // 제일 높은 파트(난간 상부 레일)의 윗면을 height 에 맞춘다.
    mesh.material('metal');
    mesh.cylinder(r * 1.25, r * 1.25, 0.05, {
      at: [0, height - 0.08, 0],
      segments: 20,
    });
    mesh.arcBand(r * 1.3, r * 1.75, 0.05, 360, {
      at: [0, height - 0.5, 0],
      segments: 20,
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      mesh.box(0.04, 0.5, 0.04, {
        at: [Math.cos(a) * r * 1.6, height - 0.25, Math.sin(a) * r * 1.6],
      });
    }
    mesh.arcBand(r * 1.5, r * 1.62, 0.04, 360, {
      at: [0, height - 0.02, 0],
      segments: 20,
    });

    // 항공 장애 표시 — 높은 굴뚝의 빨간 띠.
    mesh.material('warning');
    for (const t of [0.55, 0.78]) {
      mesh.cylinder(r * 1.02, r * 1.02, shaftH * 0.08, {
        at: [0, baseH + shaftH * t, 0],
        segments: 20,
        caps: false,
      });
    }

    if (ladder) {
      // 고정 사다리 — 레일 둘과 가로대. 케이지는 vertical-ladder 빌더의 몫이라
      // 여기서는 레일만 둔다(굴뚝에 케이지까지 그리면 몸통이 가려진다).
      mesh.material('metal');
      const ladderZ = r + 0.12;
      for (const dx of [-0.16, 0.16]) {
        mesh.box(0.035, shaftH * 0.96, 0.035, {
          at: [dx, baseH + (shaftH * 0.96) / 2, ladderZ],
        });
      }
      const rungs = Math.max(4, Math.round(shaftH / 0.35));
      for (let i = 0; i < rungs; i++) {
        const y = baseH + 0.2 + (i * (shaftH * 0.9)) / rungs;
        mesh.box(0.32, 0.025, 0.025, {at: [0, y, ladderZ]});
      }
    }

    return mesh.finish();
  },
};

export default exhaustStack;
