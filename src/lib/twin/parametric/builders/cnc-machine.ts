import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * CNC 머시닝 센터.
 *
 * machine-cabinet(범용 함체)과 실루엣이 겹치지 않게 하는 것이 이 빌더의 과제라,
 * 세 가지를 반드시 그린다 — 큰 관측창, 옆으로 밀리는 도어, 그리고 뒤로 삐져나온
 * 칩 컨베이어. 셋 다 실물에서 이 기계를 알아보는 단서이자, 배치에서 실제로
 * 자리를 잡아먹는 부분이다(문이 열리는 폭·칩 배출 통로).
 */
const cncMachine: ParametricBuilder = {
  id: 'cnc-machine',
  nameKey: 'cncMachine',
  category: 'machine',
  tags: ['cnc', 'machining', 'mill', 'machine-tool', 'metalwork'],
  anim: [{name: 'door', kind: 'lift'}],
  params: {
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 2.4,
      min: 1.2,
      max: 5,
      step: 0.1,
      unit: 'm',
    },
    depth: {
      kind: 'number',
      labelKey: 'depth',
      default: 2.2,
      min: 1,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 2.4,
      min: 1.6,
      max: 3.5,
      step: 0.1,
      unit: 'm',
    },
    door: {
      kind: 'number',
      labelKey: 'door',
      default: 0,
      min: 0,
      max: 1,
      step: 0.01,
    },
  },
  build(params: ParamValues) {
    const width = num(params.width, 2.4);
    const depth = num(params.depth, 2.2);
    const height = num(params.height, 2.4);
    const door = Math.min(1, Math.max(0, num(params.door, 0)));

    const hx = width / 2;
    const hz = depth / 2;
    const baseH = height * 0.16;
    const doorW = width * 0.46;
    const doorH = height * 0.52;
    const doorY = baseH + doorH / 2 + height * 0.06;

    const mesh = new MeshBuilder();

    // 하부 베이스 — 기계 무게를 받는 부분이라 본체보다 조금 넓다.
    mesh.material('frame');
    mesh.box(width, baseH, depth, {at: [0, baseH / 2, 0]});
    mesh.material('metal');
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) {
        mesh.box(0.16, 0.03, 0.16, {
          at: [sx * (hx - 0.12), 0.015, sz * (hz - 0.12)],
        });
      }
    }

    // 본체 엔클로저.
    mesh.material('accent');
    mesh.box(width * 0.96, height - baseH, depth * 0.94, {
      at: [0, baseH + (height - baseH) / 2, 0],
    });

    // 슬라이드 도어 — 열리면 옆 패널 위로 겹쳐 밀린다. 열린 자리를 본체 폭
    // 안으로 잡는 것이 중요하다: 문이 밖으로 삐져나오면 열고 닫을 때마다
    // 발자국이 바뀌어, 옆 설비와의 간섭 검토가 문 상태에 따라 달라진다.
    const doorClosedX = -hx * 0.5;
    const doorOpenX = hx - doorW / 2 - 0.06;
    const doorX = doorClosedX + door * (doorOpenX - doorClosedX);
    mesh.material('metal');
    mesh.box(doorW, doorH, 0.06, {
      at: [doorX, doorY, hz * 0.94 + 0.03],
    });
    // 관측창 — 문짝의 대부분이 창이다.
    mesh.material('glass');
    mesh.box(doorW * 0.72, doorH * 0.6, 0.02, {
      at: [doorX, doorY + doorH * 0.08, hz * 0.94 + 0.07],
    });
    // 손잡이.
    mesh.material('frame');
    mesh.box(0.05, doorH * 0.5, 0.05, {
      at: [doorX + doorW * 0.42, doorY, hz * 0.94 + 0.08],
    });
    // 문이 열리면 드러나는 작업실 개구부. 문이 닫혔을 때 가리는 자리에 고정된다.
    mesh.material('frame');
    mesh.box(doorW, doorH, 0.02, {at: [doorClosedX, doorY, hz * 0.94]});

    // 조작 패널 — 문 옆에 붙는 팔걸이형. 이 기계가 사람이 붙어 쓰는 물건임을
    // 보여 준다.
    mesh.material('metal');
    mesh.box(0.1, 0.9, 0.5, {
      at: [hx * 0.92, baseH + height * 0.42, hz * 0.5],
      rotation: {y: -0.35},
    });
    mesh.material('glass');
    mesh.box(0.03, 0.34, 0.4, {
      at: [hx * 0.92 + 0.06, baseH + height * 0.56, hz * 0.5],
      rotation: {y: -0.35},
    });

    // 칩 컨베이어 — 뒤(−Z)로 비스듬히 빠져나온다. 칩 통이 놓일 자리까지가
    // 이 기계의 실제 점유 면적이다.
    const chipLen = depth * 0.5;
    mesh.material('metal');
    mesh.box(width * 0.34, 0.3, chipLen, {
      at: [-hx * 0.3, baseH * 0.9, -hz - chipLen * 0.35],
      rotation: {x: -0.22},
    });
    mesh.material('frame');
    mesh.box(width * 0.3, 0.5, 0.5, {
      at: [-hx * 0.3, 0.25, -hz - chipLen * 0.72],
    });

    // 상부 냉각 유닛과 신호등.
    mesh.material('frame');
    mesh.box(width * 0.5, height * 0.1, depth * 0.5, {
      at: [hx * 0.2, height + height * 0.05, 0],
    });
    mesh.material('warning');
    mesh.cylinder(0.05, 0.05, 0.24, {
      at: [-hx * 0.7, height + 0.12, hz * 0.3],
      segments: 10,
    });

    return mesh.finish();
  },
};

export default cncMachine;
