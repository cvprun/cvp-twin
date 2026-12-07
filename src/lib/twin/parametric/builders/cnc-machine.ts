import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {
  button,
  emergencyStop,
  face,
  levelingFoot,
  louvre,
  plate,
  pullHandle,
  stackLight,
} from '@/lib/twin/parametric/builders/machine-parts';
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
    const footH = Math.min(0.06, baseH * 0.25);
    const doorW = width * 0.46;
    const doorH = height * 0.52;
    const doorY = baseH + doorH / 2 + height * 0.06;

    // 외함 — 앞면(+Z)에 작업실 개구부가 파인다. 판금 외함은 오목하게 압출할 수 없으므로 뒤 몸통 하나와 개구부를
    // 두르는 앞 테두리 넷으로 나눈다. 그래야 유리창 너머로 작업실(테이블 · 주축)이 보인다.
    const ex = hx * 0.96;
    const front = hz * 0.94;
    const recess = Math.min(0.5, depth * 0.24);
    const shellBack = -front;
    const shellFront = front - recess;
    const encH = height - baseH;
    const encY = baseH + encH / 2;
    const bevel = Math.min(0.045, width * 0.02);

    const doorClosedX = -hx * 0.5;
    const openW = doorW * 0.86;
    const openH = doorH * 0.86;
    const [ox0, ox1] = [doorClosedX - openW / 2, doorClosedX + openW / 2];
    const [oy0, oy1] = [doorY - openH / 2, doorY + openH / 2];

    const mesh = new MeshBuilder();

    // 하부 베이스 — 짙은 주물 받침. 레벨링 발 위에 떠 있어 무게가 읽힌다.
    mesh.bevelBox(width, baseH - footH, depth, {
      at: [0, footH + (baseH - footH) / 2, 0],
      bevel: Math.min(0.03, baseH * 0.1),
      material: 'steel',
    });
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) {
        levelingFoot(mesh, sx * (hx - 0.14), sz * (hz - 0.14), footH, 0.05);
      }
    }
    // 베이스 앞면의 칩 받이 점검 덮개 — 큰 면에 이음매를 하나 둔다.
    const baseFace = face([0, footH + (baseH - footH) / 2, hz], 0);
    plate(
      mesh,
      baseFace,
      -hx * 0.35,
      0,
      width * 0.36,
      (baseH - footH) * 0.6,
      0.008,
      'steel'
    );
    plate(
      mesh,
      baseFace,
      hx * 0.45,
      0,
      width * 0.3,
      (baseH - footH) * 0.6,
      0.008,
      'steel'
    );

    // 몸통과 앞 테두리.
    mesh.material('housing');
    mesh.bevelBox(ex * 2, encH, shellFront - shellBack, {
      at: [0, encY, (shellFront + shellBack) / 2],
      bevel,
    });
    const rim = (x0: number, x1: number, y0: number, y1: number) => {
      if (x1 - x0 > 1e-3 && y1 - y0 > 1e-3) {
        mesh.bevelBox(x1 - x0, y1 - y0, recess + bevel, {
          at: [(x0 + x1) / 2, (y0 + y1) / 2, front - (recess + bevel) / 2],
          bevel: Math.min(bevel, (x1 - x0) * 0.3, (y1 - y0) * 0.3),
        });
      }
    };
    rim(-ex, ox0, baseH, height);
    rim(ox1, ex, baseH, height);
    // 개구부 아래 턱은 그늘 속이라 모서리를 깎지 않는다.
    mesh.box(openW, oy0 - baseH, recess, {
      at: [doorClosedX, (baseH + oy0) / 2, front - recess / 2],
    });
    rim(ox0, ox1, oy1, height);

    // 작업실 — 짙은 안벽 · 테이블 · 바이스 · 주축 머리. 유리 너머로 보이는 것이 이 기계가 무엇인지 말해 준다.
    const cellZ = shellFront - 0.002;
    mesh.box(openW, openH, 0.004, {at: [doorClosedX, doorY, cellZ], material: 'steel'});
    const tableY = oy0 + openH * 0.18;
    mesh.box(openW * 0.98, tableY - oy0, recess * 0.96, {
      at: [doorClosedX, (oy0 + tableY) / 2, shellFront + recess * 0.48],
      material: 'steel',
    });
    mesh.box(openW * 0.7, 0.05, recess * 0.6, {
      at: [doorClosedX, tableY + 0.025, shellFront + recess * 0.45],
      material: 'metal',
    });
    mesh.box(openW * 0.16, 0.08, recess * 0.22, {
      at: [doorClosedX, tableY + 0.09, shellFront + recess * 0.45],
      material: 'accent',
    });
    const headH = openH * 0.28;
    mesh.box(openW * 0.26, headH, recess * 0.5, {
      at: [doorClosedX, oy1 - headH / 2, shellFront + recess * 0.27],
      material: 'housing',
    });
    const noseTop = oy1 - headH;
    const noseLen = Math.max(0.04, (noseTop - tableY - 0.14) * 0.6);
    mesh.lathe(
      [
        [0.07, 0],
        [0.07, -noseLen * 0.4],
        [0.03, -noseLen * 0.55],
        [0, -noseLen],
      ],
      {
        at: [doorClosedX, noseTop, shellFront + recess * 0.4],
        segments: 10,
        material: 'chrome',
      }
    );

    // 회사 띠 — 외함을 한 바퀴 두른다. 문 위쪽 높이라 문이 열려도 가려지지 않는다.
    const bandY = height - Math.min(0.28, encH * 0.16);
    mesh.box(ex * 2 + 0.004, Math.min(0.08, encH * 0.05), front * 2 + 0.004, {
      at: [0, bandY, 0],
      material: 'accent',
    });

    // 슬라이드 도어 — 열리면 옆 패널 위로 겹쳐 밀린다. 열린 자리를 본체 폭
    // 안으로 잡는 것이 중요하다: 문이 밖으로 삐져나오면 열고 닫을 때마다
    // 발자국이 바뀌어, 옆 설비와의 간섭 검토가 문 상태에 따라 달라진다.
    const doorOpenX = hx - doorW / 2 - 0.06;
    const doorX = doorClosedX + door * (doorOpenX - doorClosedX);
    const doorZ = front + 0.03;
    const stile = Math.min(0.1, doorW * 0.12);
    mesh.material('housing');
    for (const s of [-1, 1]) {
      mesh.box(stile, doorH, 0.05, {
        at: [doorX + s * (doorW / 2 - stile / 2), doorY, doorZ],
      });
      mesh.box(doorW - stile * 2, stile, 0.05, {
        at: [doorX, doorY + s * (doorH / 2 - stile / 2), doorZ],
      });
    }
    // 관측창 — 문짝의 대부분이 창이다.
    mesh.box(doorW - stile * 2 + 0.01, doorH - stile * 2 + 0.01, 0.012, {
      at: [doorX, doorY, doorZ],
      material: 'glass',
    });
    const doorFace = face([doorX, doorY, doorZ + 0.025], 0);
    pullHandle(mesh, doorFace, -doorW / 2 + stile / 2, 0, doorH * 0.42);
    // 도어 레일 — 문이 타는 위쪽 안내 레일. 열린 자리까지 이어져야 문이 어디로 가는지 보인다.
    const railX0 = doorClosedX - doorW / 2;
    const railX1 = doorOpenX + doorW / 2;
    mesh.box(railX1 - railX0, 0.035, 0.03, {
      at: [(railX0 + railX1) / 2, doorY + doorH / 2 + 0.03, front + 0.015],
      material: 'steel',
    });
    // 명판 — 개구부 아래 테두리.
    const frontFace = face([0, 0, front], 0);
    plate(
      mesh,
      frontFace,
      ox1 - openW * 0.18,
      baseH + (oy0 - baseH) * 0.5,
      0.22,
      0.07,
      0.004,
      'metal'
    );

    // 조작 패널 — 오른쪽 옆면 앞쪽에 비스듬히 붙는다. 작업자가 문 앞에 서서 화면을 보는 각도다.
    const panelYaw = Math.PI / 2 - 0.35;
    const panelH = Math.min(0.8, height * 0.33);
    const panelY = baseH + height * 0.42;
    const panelX = ex - 0.008;
    const panelZ = front - Math.min(0.35, depth * 0.2);
    mesh.bevelBox(0.5, panelH, 0.09, {
      at: [panelX, panelY, panelZ],
      rotation: {y: panelYaw},
      bevel: 0.02,
      material: 'housing',
    });
    const panel = face(
      [
        panelX + Math.sin(panelYaw) * 0.045,
        panelY,
        panelZ + Math.cos(panelYaw) * 0.045,
      ],
      panelYaw
    );
    plate(mesh, panel, 0, panelH * 0.2, 0.4, panelH * 0.4, 0.004, 'steel');
    plate(mesh, panel, 0, panelH * 0.21, 0.34, panelH * 0.32, 0.004, 'screen', 0.004);
    // 키 줄 둘 — 키 하나하나를 그리기보다 줄을 판으로 두는 편이 이 거리에서 더 키보드처럼 읽힌다.
    for (const row of [0, 1]) {
      plate(
        mesh,
        panel,
        -0.02,
        -panelH * 0.08 - row * 0.055,
        0.3,
        0.04,
        0.008,
        'metal'
      );
    }
    emergencyStop(mesh, panel, -0.13, -panelH * 0.34);
    button(mesh, panel, 0.02, -panelH * 0.34, 0.018, 'led');

    // 옆면 흡기 루버와 −X 면의 점검 도어.
    const right = face([ex, 0, 0], Math.PI / 2);
    louvre(
      mesh,
      right,
      hz * 0.2,
      baseH + encH * 0.62,
      Math.min(0.5, depth * 0.22),
      encH * 0.3
    );
    const left = face([-ex, 0, 0], -Math.PI / 2);
    const svcW = Math.min(0.9, depth * 0.4);
    const svcH = encH * 0.6;
    plate(mesh, left, 0, baseH + encH * 0.45, svcW, svcH, 0.006, 'housing');
    pullHandle(mesh, left, svcW * 0.38, baseH + encH * 0.45, svcH * 0.25, true, 0.006);

    // 뒤 전장함 — 몸통 뒤에 붙은 별도 함체. 문 이음매와 손잡이가 있어야 덧댄 상자가 아니라 함으로 읽힌다.
    const cabW = Math.min(0.9, width * 0.32);
    const cabH = encH * 0.78;
    const cabD = Math.min(0.32, depth * 0.14);
    const cabX = hx * 0.45;
    mesh.bevelBox(cabW, cabH, cabD, {
      at: [cabX, baseH + cabH / 2, shellBack - cabD / 2 + 0.01],
      bevel: 0.02,
      material: 'housing',
    });
    const cab = face([cabX, baseH, shellBack - cabD + 0.01], Math.PI);
    plate(mesh, cab, 0, cabH / 2, 0.006, cabH * 0.92, 0.003, 'steel');
    pullHandle(mesh, cab, cabW * 0.12, cabH * 0.5, cabH * 0.18);
    plate(mesh, cab, -cabW * 0.25, cabH * 0.8, cabW * 0.3, 0.06, 0.003, 'metal');

    // 칩 컨베이어 — 베이스 안에서 시작해 뒤(−Z)로 비스듬히 올라가 칩 통 위에서 떨군다. 칩 통이 놓일
    // 자리까지가 이 기계의 실제 점유 면적이다.
    const chipLen = depth * 0.5;
    const chipX = -hx * 0.3;
    const chipW = Math.min(0.6, width * 0.3);
    const binZ = -hz - chipLen * 0.72;
    const binH = 0.5;
    const headZ = binZ + 0.08;
    const headY = binH + 0.2;
    mesh.beam([chipX, baseH * 0.5, -hz + 0.1], [chipX, headY, headZ + 0.1], chipW, {
      depth: 0.22,
      material: 'steel',
    });
    mesh.box(chipW + 0.04, 0.26, 0.3, {at: [chipX, headY, headZ], material: 'steel'});
    // 구동 모터 — 헤드 옆에 붙은 짧은 원통.
    mesh.cylinder(0.08, 0.08, 0.18, {
      at: [chipX + chipW / 2 + 0.11, headY, headZ],
      rotation: {z: Math.PI / 2},
      segments: 10,
      material: 'accent',
    });
    // 칩 통 — 바퀴 달린 통. 앞쪽이 낮게 기울어진 실루엣이라 쓰레기통과 구별된다.
    const binW = Math.min(0.9, width * 0.3);
    const caster = 0.06;
    mesh.extrude(
      [
        [0.25, caster],
        [0.25, binH * 0.78],
        [0.16, binH],
        [-0.25, binH],
        [-0.25, caster],
      ],
      binW,
      {at: [chipX, 0, binZ], rotation: {y: Math.PI / 2}, material: 'steel'}
    );
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) {
        mesh.box(0.03, caster, caster, {
          at: [chipX + sx * (binW / 2 - 0.06), caster / 2, binZ + sz * 0.18],
          material: 'rubber',
        });
      }
    }
    mesh.cylinderBetween(
      [chipX - binW * 0.35, binH * 0.85, binZ - 0.27],
      [chipX + binW * 0.35, binH * 0.85, binZ - 0.27],
      0.012,
      {segments: 8, material: 'chrome'}
    );

    // 상부 — 주축 기둥을 덮는 뒤쪽 덮개와 그 위 배기 루버, 경광등.
    const topH = height * 0.1;
    const topW = width * 0.5;
    const topD = depth * 0.5;
    mesh.bevelBox(topW, topH, topD, {
      at: [hx * 0.2, height + topH / 2, -hz * 0.25],
      bevel: Math.min(0.04, topH * 0.3),
      material: 'housing',
    });
    const roof = face([hx * 0.2, height + topH / 2, -hz * 0.25 + topD / 2], 0);
    louvre(mesh, roof, 0, 0, topW * 0.5, topH * 0.5);
    stackLight(mesh, -hx * 0.7, height, hz * 0.3, 1.4);

    return mesh.finish();
  },
};

export default cncMachine;
