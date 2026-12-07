import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 비상정지 페데스탈.
 *
 * 라인 옆에 서는 작은 기둥 하나지만, 안전 검토에서는 **어디에 몇 개가 있는가**가
 * 전부인 설비다. 그래서 실루엣을 단순하게 두되 노란 헤드와 붉은 버튼만은 크게
 * 잡는다 — 멀리서도 씬에서 눈에 띄어야 "여기서 라인을 세울 수 있다"가 읽힌다.
 */
const estopPedestal: ParametricBuilder = {
  id: 'estop-pedestal',
  nameKey: 'estopPedestal',
  category: 'sensor',
  tags: ['estop', 'emergency', 'stop', 'safety', 'pedestal'],
  params: {
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 1.1,
      min: 0.6,
      max: 1.6,
      step: 0.05,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const height = num(params.height, 1.1);

    const poleR = 0.035;
    const baseR = 0.15;
    const baseH = 0.05;
    const headH = 0.22;
    const headW = 0.2;

    const mesh = new MeshBuilder();

    // 바닥 플레이트와 앵커.
    mesh.material('frame');
    mesh.cylinder(baseR, baseR * 1.08, baseH, {
      at: [0, baseH / 2, 0],
      segments: 16,
    });
    mesh.material('metal');
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      mesh.cylinder(0.015, 0.015, 0.03, {
        at: [Math.cos(a) * baseR * 0.62, baseH + 0.015, Math.sin(a) * baseR * 0.62],
        segments: 6,
      });
    }

    // 기둥.
    mesh.material('metal');
    mesh.cylinder(poleR, poleR, height - baseH - headH, {
      at: [0, baseH + (height - baseH - headH) / 2, 0],
      segments: 12,
    });

    // 헤드 — 노란 함체. 이 색 덩어리가 멀리서 보이는 전부다.
    mesh.material('warning');
    mesh.box(headW, headH, headW * 0.7, {
      at: [0, height - headH / 2, 0],
    });

    // 버튼 — 붉은 버섯형과 그 아래 리셋 스위치.
    mesh.material('accent');
    mesh.cylinder(0.05, 0.045, 0.03, {
      at: [0, height - headH * 0.42, headW * 0.36],
      rotation: {x: Math.PI / 2},
      segments: 14,
    });
    mesh.material('metal');
    mesh.cylinder(0.06, 0.06, 0.015, {
      at: [0, height - headH * 0.42, headW * 0.35 - 0.012],
      rotation: {x: Math.PI / 2},
      segments: 14,
    });
    mesh.cylinder(0.018, 0.018, 0.02, {
      at: [0.055, height - headH * 0.8, headW * 0.35],
      rotation: {x: Math.PI / 2},
      segments: 8,
    });

    // 안내판 — 헤드 위. 실물에도 반드시 붙는다.
    mesh.material('frame');
    mesh.box(headW * 1.3, 0.09, 0.02, {
      at: [0, height + 0.06, headW * 0.2],
    });

    return mesh.finish();
  },
};

export default estopPedestal;
