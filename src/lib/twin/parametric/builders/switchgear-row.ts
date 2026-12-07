import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 배전반 열(큐비클 스위치기어).
 *
 * machine-cabinet 과 달리 **열(row) 단위**가 기본이다 — 배전반은 한 면만
 * 놓이는 일이 거의 없고, 전기실 배치에서 세는 단위도 "몇 면"이다.
 *
 * 면마다 위는 계기실(저압 칸) 문, 아래는 차단기실 문으로 나뉜다. 계기실 문에 계기 · 표시등 ·
 * 조작 스위치가, 차단기실 문에 손잡이 · 경첩 · 점검창 · 통풍 루버 · 단선도(mimic)가 붙는다. 이
 * 두 칸 구성이 같은 회색 함체(machine-cabinet)와 배전반을 가르는 단서다. 상부는 모선 덕트가
 * 열 전체를 관통한다.
 */
const switchgearRow: ParametricBuilder = {
  id: 'switchgear-row',
  nameKey: 'switchgearRow',
  category: 'machine',
  tags: ['switchgear', 'electrical', 'panel', 'mcc', 'plant-room'],
  params: {
    panels: {kind: 'integer', labelKey: 'panels', default: 4, min: 1, max: 12},
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 2.2,
      min: 1.6,
      max: 2.6,
      step: 0.05,
      unit: 'm',
    },
    depth: {
      kind: 'number',
      labelKey: 'depth',
      default: 0.8,
      min: 0.4,
      max: 1.5,
      step: 0.05,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const panels = Math.min(12, int(params.panels, 4));
    const height = num(params.height, 2.2);
    const depth = num(params.depth, 0.8);

    // 면 폭은 규격이 대체로 정해져 있어 파라미터로 열지 않는다.
    const panelW = 0.8;
    const totalX = panels * panelW;
    const hx = totalX / 2;
    const hz = depth / 2;
    const plinth = 0.1;
    const bodyH = height - plinth;

    // 문 두 짝의 높이. 계기실은 사람 눈높이에 오도록 위쪽 1/4 남짓을 쓴다.
    const gap = 0.012;
    const lvH = bodyH * 0.27;
    const mainH = bodyH - lvH - gap * 3 - 0.06;
    const mainY = plinth + 0.03 + gap + mainH / 2;
    const lvY = mainY + mainH / 2 + gap + lvH / 2;
    const doorT = 0.02;
    const doorZ = hz + doorT / 2;
    const face = hz + doorT;

    const mesh = new MeshBuilder();

    // 기초 채널 — 전기실 바닥에 먼저 깔리는 형강이다. 앞을 살짝 들여 놓아 그림자 줄이 생긴다.
    mesh.material('steel');
    mesh.box(totalX, plinth, depth * 0.96, {at: [0, plinth / 2, -depth * 0.02]});

    for (let i = 0; i < panels; i++) {
      const cx = -hx + panelW * (i + 0.5);
      const doorW = panelW - 0.06;

      // 큐비클 본체. 모서리를 깎아 이웃 면과의 경계가 한 줄의 골로 읽힌다.
      mesh.material('housing');
      mesh.bevelBox(panelW - 0.004, bodyH, depth, {
        at: [cx, plinth + bodyH / 2, 0],
        bevel: 0.014,
      });

      // 문 두 짝 — 같은 회색이라도 두께와 깎은 모서리가 빛을 받아 문틈이 드러난다.
      mesh.bevelBox(doorW, lvH, doorT, {at: [cx, lvY, doorZ], bevel: 0.006});
      mesh.bevelBox(doorW, mainH, doorT, {at: [cx, mainY, doorZ], bevel: 0.006});

      // 경첩 — 문 왼쪽에 위아래로. 씬에 수십 면이 깔리므로 원기둥 대신 상자로 둔다.
      mesh.material('chrome');
      const hingeX = cx - doorW / 2 - 0.004;
      for (const y of [mainY - mainH * 0.38, mainY + mainH * 0.38, lvY]) {
        mesh.box(0.014, 0.07, 0.016, {at: [hingeX, y, face - 0.006]});
      }

      // 계기실: 아날로그 계기 둘 · 디지털 계측기 · 표시등 셋 · 조작 스위치.
      const meterY = lvY + lvH * 0.12;
      for (const mx of [-0.22, -0.08]) {
        mesh.material('rubber');
        mesh.box(0.11, 0.11, 0.012, {at: [cx + mx, meterY, face + 0.006]});
        mesh.material('paint');
        mesh.box(0.09, 0.09, 0.004, {at: [cx + mx, meterY, face + 0.014]});
      }
      mesh.material('screen');
      mesh.box(0.15, 0.09, 0.012, {at: [cx + 0.15, meterY, face + 0.006]});

      // 표시등 — 적(투입) · 녹(개방) · 녹(전원). 색만으로 차단기 상태가 읽힌다.
      const lampY = lvY - lvH * 0.26;
      const lamps = ['signal', 'led', 'led'] as const;
      lamps.forEach((lamp, k) => {
        mesh.material(lamp);
        mesh.cylinder(0.015, 0.018, 0.016, {
          at: [cx - 0.24 + k * 0.07, lampY, face + 0.008],
          rotation: {x: Math.PI / 2},
          segments: 6,
        });
      });
      // 조작 스위치(선택 레버) · 비상정지.
      mesh.material('rubber');
      mesh.box(0.04, 0.04, 0.012, {at: [cx + 0.05, lampY, face + 0.006]});
      mesh.box(0.01, 0.036, 0.014, {
        at: [cx + 0.05, lampY, face + 0.019],
        rotation: {z: 0.5},
      });
      mesh.material('signal');
      mesh.cylinder(0.026, 0.02, 0.022, {
        at: [cx + 0.15, lampY, face + 0.011],
        rotation: {x: Math.PI / 2},
        segments: 8,
      });

      // 차단기실: 명판 · 단선도 · 점검창 · 손잡이 · 루버.
      const top = mainY + mainH / 2;
      mesh.material('paint');
      mesh.box(panelW * 0.46, 0.06, 0.004, {at: [cx, top - 0.07, face + 0.002]});

      // 단선도 — 모선에서 내려와 차단기(사각)를 지나 케이블로 나가는 선이다. 브랜드색 한 줄.
      mesh.material('accent');
      const mimicTop = top - 0.13;
      const mimicLow = mainY - mainH * 0.05;
      const mimicMid = (mimicTop + mimicLow) / 2;
      mesh.box(0.16, 0.012, 0.003, {at: [cx - 0.08, mimicTop, face + 0.0015]});
      mesh.box(0.012, mimicTop - mimicLow, 0.003, {
        at: [cx - 0.08, mimicMid, face + 0.0015],
      });
      mesh.box(0.06, 0.06, 0.004, {at: [cx - 0.08, mimicMid, face + 0.002]});

      // 차단기 위치 점검창 — 검은 테두리 안의 짙은 유리.
      mesh.material('rubber');
      mesh.box(0.15, 0.1, 0.006, {at: [cx + 0.12, mainY + mainH * 0.12, face + 0.003]});
      mesh.material('screen');
      mesh.box(0.12, 0.074, 0.004, {
        at: [cx + 0.12, mainY + mainH * 0.12, face + 0.007],
      });

      // 회전식 손잡이 — 받침 · 축 · 레버. 레버가 받침에서 떠 있어야 손잡이로 읽힌다.
      const handleX = cx + doorW / 2 - 0.07;
      mesh.material('rubber');
      mesh.box(0.05, 0.14, 0.012, {at: [handleX, mainY, face + 0.006]});
      mesh.material('chrome');
      mesh.box(0.02, 0.02, 0.026, {at: [handleX, mainY + 0.04, face + 0.025]});
      mesh.box(0.026, 0.13, 0.016, {at: [handleX, mainY - 0.015, face + 0.044]});

      // 통풍 루버 — 차단기실 아래.
      mesh.material('steel');
      for (let k = 0; k < 4; k++) {
        mesh.box(doorW * 0.56, 0.012, 0.006, {
          at: [cx, mainY - mainH * 0.42 + k * 0.032, face + 0.003],
        });
      }

      // 뒷면 — 케이블실 덮개판과 배기 루버. 뒤에서 봐도 면 단위가 읽혀야 열이 벽처럼 보이지 않는다.
      mesh.material('housing');
      mesh.box(panelW - 0.1, bodyH - 0.16, 0.008, {
        at: [cx, plinth + bodyH / 2 - 0.02, -hz - 0.004],
      });
      mesh.material('steel');
      for (let k = 0; k < 3; k++) {
        mesh.box(panelW * 0.5, 0.012, 0.006, {
          at: [cx, plinth + bodyH - 0.16 - k * 0.032, -hz - 0.011],
        });
      }
    }

    // 상부 모선 덕트 — 열 전체를 관통한다. 이게 있어야 낱개 캐비닛이 아니라
    // 한 벌의 배전반으로 읽힌다. 면 경계마다 이음 플랜지가 선다.
    mesh.material('housing');
    const ductZ = -hz * 0.4;
    const ductD = depth * 0.5;
    mesh.bevelBox(totalX + 0.06, 0.18, ductD, {
      at: [0, height + 0.09, ductZ],
      bevel: 0.012,
    });
    mesh.material('steel');
    for (let i = 0; i <= panels; i++) {
      mesh.box(0.03, 0.184, ductD + 0.012, {
        at: [-hx + i * panelW, height + 0.09, ductZ],
      });
    }

    return mesh.finish();
  },
};

export default switchgearRow;
