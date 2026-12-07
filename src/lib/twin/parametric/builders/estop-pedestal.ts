import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 비상정지 페데스탈 — 앵커로 박은 원판, 강관 기둥, 노란 함체에 붉은 버섯 버튼, 머리 위 안내판.
 *
 * 라인 옆에 서는 작은 기둥 하나지만, 안전 검토에서는 **어디에 몇 개가 있는가**가
 * 전부인 설비다. 그래서 실루엣을 단순하게 두되 노란 헤드와 붉은 버튼만은 크게
 * 잡는다 — 멀리서도 씬에서 눈에 띄어야 "여기서 라인을 세울 수 있다"가 읽힌다.
 * 버튼은 모든 비상정지와 같은 `signal` 이다.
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
    const headD = headW * 0.7;
    const headY = height - headH / 2;
    const face = headD / 2;

    const mesh = new MeshBuilder();

    // 바닥 원판(모서리를 깎은 주물)과 앵커 셋.
    mesh.lathe(
      [
        [baseR * 1.08, 0],
        [baseR * 1.08, baseH * 0.55],
        [baseR * 0.9, baseH],
        [poleR + 0.02, baseH],
        [poleR + 0.012, baseH + 0.03],
      ],
      {segments: 16, crease: 30, material: 'steel'}
    );
    mesh.material('metal');
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      mesh.cylinder(0.014, 0.014, 0.016, {
        at: [
          Math.cos(a) * baseR * 0.72,
          baseH * 0.55 + 0.008 + 0.012,
          Math.sin(a) * baseR * 0.72,
        ],
        segments: 6,
      });
    }

    // 기둥 — 배선이 지나는 강관. 함체 밑에는 케이블 글랜드 칼라가 물린다.
    const poleTop = height - headH;
    mesh.cylinder(poleR, poleR, poleTop - baseH, {
      at: [0, (baseH + poleTop) / 2, 0],
      segments: 12,
      caps: false,
      material: 'steel',
    });
    mesh.cylinder(poleR + 0.012, poleR + 0.006, 0.03, {
      at: [0, poleTop - 0.015, 0],
      segments: 12,
      material: 'rubber',
    });

    // 헤드 — 노란 함체. 이 색 덩어리가 멀리서 보이는 전부다. 뚜껑 이음매 한 줄과 모서리 나사 넷이
    // 그것을 상자가 아니라 볼트로 닫은 함체로 만든다.
    mesh.bevelBox(headW, headH, headD, {
      at: [0, headY, 0],
      bevel: 0.014,
      material: 'warning',
    });
    mesh.box(headW + 0.002, 0.006, headD + 0.002, {
      at: [0, height - 0.04, 0],
      material: 'steel',
    });
    mesh.material('metal');
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        mesh.box(0.012, 0.012, 0.004, {
          at: [
            sx * (headW / 2 - 0.022),
            headY + sy * (headH / 2 - 0.022) - (sy > 0 ? 0.02 : 0),
            face + 0.001,
          ],
        });
      }
    }

    // 버튼 — 검은 베젤에 앉은 붉은 버섯형. 앞(+Z)을 본다.
    const buttonY = height - headH * 0.44;
    const forward = {x: Math.PI / 2};
    mesh.cylinder(0.05, 0.054, 0.012, {
      at: [0, buttonY, face + 0.005],
      rotation: forward,
      segments: 18,
      material: 'rubber',
    });
    mesh.lathe(
      [
        [0.024, 0],
        [0.024, 0.016],
        [0.044, 0.018],
        [0.048, 0.027],
        [0.042, 0.038],
        [0.022, 0.044],
        [0, 0.045],
      ],
      {
        at: [0, buttonY, face + 0.01],
        rotation: forward,
        segments: 18,
        crease: 50,
        material: 'signal',
      }
    );

    // 리셋 버튼(파랑)과 상태 표시등 — 버튼 아래 한 줄.
    const lowY = height - headH * 0.84;
    mesh.cylinder(0.016, 0.016, 0.014, {
      at: [0.05, lowY, face + 0.006],
      rotation: forward,
      segments: 10,
      material: 'accent',
    });
    mesh.cylinder(0.009, 0.009, 0.01, {
      at: [-0.05, lowY, face + 0.004],
      rotation: forward,
      segments: 8,
      material: 'led',
    });

    // 안내판 — 헤드 위. 실물에도 반드시 붙는다. 흰 판에 붉은 글자띠를 1 mm 띄워 얹는다.
    const plateH = 0.105;
    mesh.box(headW * 1.3, plateH - 0.01, 0.012, {
      at: [0, height + plateH / 2, headW * 0.2],
      material: 'paint',
    });
    mesh.box(headW * 1.3 + 0.004, 0.01, 0.016, {
      at: [0, height + plateH - 0.005, headW * 0.2],
      material: 'steel',
    });
    mesh.box(headW * 1.05, 0.03, 0.002, {
      at: [0, height + plateH / 2, headW * 0.2 + 0.007],
      material: 'signal',
    });

    return mesh.finish();
  },
};

export default estopPedestal;
