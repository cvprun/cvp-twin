import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num, pick} from '@/lib/twin/parametric/builders/shared';

const TOPS = ['flat', 'dome', 'cone'] as const;

/**
 * 저장 탱크 / 사일로.
 *
 * 뚜껑 모양이 파라미터인 이유: 액체 탱크는 돔, 분체 사일로는 원뿔, 공정 버퍼는
 * 평면이 표준이다. 셋을 따로 만들면 지름·높이 파라미터가 세 벌로 갈린다.
 */
const storageTank: ParametricBuilder = {
  id: 'storage-tank',
  nameKey: 'storageTank',
  category: 'storage',
  tags: ['tank', 'silo', 'vessel', 'process'],
  params: {
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 2.4,
      min: 0.5,
      max: 12,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 3.5,
      min: 0.5,
      max: 20,
      step: 0.1,
      unit: 'm',
    },
    top: {kind: 'enum', labelKey: 'top', default: 'dome', options: TOPS},
    legHeight: {
      kind: 'number',
      labelKey: 'legHeight',
      default: 0.8,
      min: 0,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    ladder: {kind: 'boolean', labelKey: 'ladder', default: true},
  },
  build(params: ParamValues) {
    const diameter = num(params.diameter, 2.4);
    const height = num(params.height, 3.5);
    const top = pick(params.top, TOPS, 'dome');
    const legHeight = num(params.legHeight, 0.8);
    const ladder = bool(params.ladder, true);

    const mesh = new MeshBuilder();
    const radius = diameter / 2;
    const shellBottom = legHeight;
    const shellTop = legHeight + height;

    // 다리. 높이가 0 이면 바닥 직치 탱크다.
    if (legHeight > 0.01) {
      mesh.material('frame');
      for (let i = 0; i < 4; i++) {
        const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
        mesh.box(0.09, legHeight, 0.09, {
          at: [
            Math.cos(angle) * radius * 0.8,
            legHeight / 2,
            Math.sin(angle) * radius * 0.8,
          ],
        });
      }
      mesh.material('metal');
      mesh.cylinder(radius * 0.95, radius * 0.95, 0.06, {
        at: [0, legHeight - 0.03, 0],
        segments: 24,
        caps: false,
      });
    }

    // 동체.
    mesh.material('metal');
    mesh.cylinder(radius, radius, height, {
      at: [0, shellBottom + height / 2, 0],
      segments: 28,
      caps: top === 'flat',
    });

    // 뚜껑.
    if (top === 'dome') {
      // 돔은 원뿔대 두 단으로 근사한다 — 구를 쓰면 정점이 배로 늘고, 이 거리에서
      // 실루엣 차이는 보이지 않는다.
      const rise = radius * 0.45;
      mesh.cylinder(radius * 0.72, radius, rise * 0.6, {
        at: [0, shellTop + rise * 0.3, 0],
        segments: 28,
        caps: false,
      });
      mesh.cylinder(radius * 0.18, radius * 0.72, rise * 0.4, {
        at: [0, shellTop + rise * 0.8, 0],
        segments: 28,
      });
    } else if (top === 'cone') {
      mesh.cylinder(0, radius, radius * 0.7, {
        at: [0, shellTop + radius * 0.35, 0],
        segments: 28,
      });
    }

    // 맨홀 노즐.
    mesh.material('accent');
    mesh.cylinder(0.16, 0.16, 0.18, {at: [0, shellTop + 0.09, 0], segments: 12});

    if (ladder) {
      mesh.material('frame');
      const lx = radius + 0.12;
      const ladderTop = shellTop;
      for (const z of [-0.18, 0.18]) {
        mesh.box(0.04, ladderTop, 0.04, {at: [lx, ladderTop / 2, z]});
      }
      const rungs = Math.max(2, Math.floor(ladderTop / 0.3));
      for (let i = 1; i <= rungs; i++) {
        mesh.box(0.03, 0.03, 0.36, {at: [lx, (ladderTop * i) / (rungs + 1), 0]});
      }
    }

    return mesh.finish();
  },
};

export default storageTank;
