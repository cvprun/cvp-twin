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
 * 사출 성형기.
 *
 * 긴 수평 축 위에 형체(클램프) 유닛과 사출 유닛이 일렬로 놓인 실루엣이 이
 * 기계의 전부다 — 길이 방향 +X 를 따라 왼쪽이 형체, 오른쪽이 사출이고 호퍼가
 * 사출 유닛 위에 얹힌다. 형체 행정을 파라미터로 여는 이유는 금형이 열린 순간이
 * 곧 취출 로봇이 들어오는 순간이라, 셀 배치 검토에서 그 자세가 필요하기 때문이다.
 */
const injectionMolder: ParametricBuilder = {
  id: 'injection-molder',
  nameKey: 'injectionMolder',
  category: 'machine',
  tags: ['injection', 'molding', 'plastic', 'press', 'machine-tool'],
  anim: [{name: 'clamp', kind: 'lift'}],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 5,
      min: 2.5,
      max: 12,
      step: 0.5,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 2,
      min: 1.2,
      max: 3.2,
      step: 0.1,
      unit: 'm',
    },
    clamp: {
      kind: 'number',
      labelKey: 'clamp',
      default: 0,
      min: 0,
      max: 1,
      step: 0.01,
    },
  },
  build(params: ParamValues) {
    const length = num(params.length, 5);
    const height = num(params.height, 2);
    // 0 = 금형 닫힘(성형 중), 1 = 완전 열림(취출).
    const clamp = Math.min(1, Math.max(0, num(params.clamp, 0)));

    const hx = length / 2;
    const width = height * 0.72;
    const hz = width / 2;
    const bedH = height * 0.34;
    const axisY = bedH + height * 0.24;
    const footH = Math.min(0.05, bedH * 0.12);
    const plinthH = Math.min(0.12, bedH * 0.2);

    const clampLen = length * 0.42;
    const injLen = length * 0.44;
    const clampX = -hx + clampLen / 2;
    const injX = hx - injLen / 2;

    const platenT = height * 0.1;
    const platenH = height * 0.66;
    const platenD = width * 0.92;
    const openMax = clampLen * 0.3;
    const open = clamp * openMax;

    const mesh = new MeshBuilder();

    // 베드 — 기계 전체를 잇는 하부 함체. 짙은 받침 위에 판금 함체가 얹히고, 윗모서리를 회사 띠가 두른다.
    mesh.bevelBox(length, plinthH, width * 0.92, {
      at: [0, footH + plinthH / 2, 0],
      bevel: 0.015,
      material: 'steel',
    });
    const feet = 2 + Math.floor(length / 6);
    for (let i = 0; i < feet; i++) {
      const x = -hx + 0.15 + ((length - 0.3) * i) / (feet - 1);
      for (const sz of [1, -1]) {
        levelingFoot(mesh, x, sz * (hz * 0.92 - 0.1), footH, 0.05);
      }
    }
    const shellH = bedH - footH - plinthH;
    mesh.bevelBox(length, shellH, width, {
      at: [0, footH + plinthH + shellH / 2, 0],
      bevel: Math.min(0.03, shellH * 0.1),
      material: 'housing',
    });
    mesh.box(length - 0.04, Math.min(0.06, shellH * 0.12), width + 0.004, {
      at: [0, bedH - Math.min(0.06, shellH * 0.12) / 2 - 0.02, 0],
      material: 'accent',
    });
    // 베드 앞면 점검 덮개 — 유압 · 전장이 든 자리라 칸마다 손잡이가 붙는다.
    const bedFace = face([0, footH + plinthH, hz], 0);
    const bays = Math.max(2, Math.round(length / 1.7));
    const bayW = (length - 0.1) / bays;
    for (let i = 0; i < bays; i++) {
      const u = -hx + 0.05 + bayW * (i + 0.5);
      plate(
        mesh,
        bedFace,
        u,
        shellH * 0.42,
        bayW - 0.04,
        shellH * 0.62,
        0.006,
        'housing'
      );
      plate(
        mesh,
        bedFace,
        u + bayW * 0.32,
        shellH * 0.42,
        0.03,
        shellH * 0.18,
        0.012,
        'steel'
      );
    }
    const rear = face([0, footH + plinthH, -hz], Math.PI);
    louvre(
      mesh,
      rear,
      -hx * 0.45,
      shellH * 0.45,
      Math.min(0.9, length * 0.18),
      shellH * 0.4
    );

    // 형체부 바닥 — 이동 플래튼이 타는 받침판과 리니어 가이드.
    mesh.box(clampLen, 0.02, platenD, {
      at: [clampX, bedH + 0.01, 0],
      material: 'steel',
    });
    for (const sz of [1, -1]) {
      mesh.box(clampLen - 0.02, 0.025, 0.04, {
        at: [clampX, bedH + 0.0325, sz * platenD * 0.38],
        material: 'chrome',
      });
    }

    // 형체 유닛 — 고정 플래튼 · 이동 플래튼 · 엔드 플래튼과 그 사이를 꿴 타이 바 넷.
    // 이동 플래튼이 clamp 행정을 따라 −X 로 물러난다.
    const fixedX = clampX + clampLen / 2 - platenT / 2;
    // 엔드 플래튼을 두께의 절반만큼 안으로 들인다 — 베드 밖으로 나가면 기계
    // 전장이 파라미터보다 커져 라인 길이 계산이 그만큼 어긋난다.
    const endX = clampX - clampLen / 2 + platenT / 2;
    const movingX = fixedX - clampLen * 0.42 - open;

    mesh.material('steel');
    for (const [x, t] of [
      [fixedX, platenT],
      [endX, platenT],
      [movingX, platenT * 0.9],
    ] as const) {
      mesh.bevelBox(t, platenH, platenD, {
        at: [x, axisY, 0],
        bevel: Math.min(0.03, t * 0.2),
      });
    }
    // 타이 바 — 플래튼을 꿰는 굵은 봉. 이 넷이 있어야 사출기로 읽힌다. 양 끝의 큰 너트가 봉을 플래튼에 잡는다.
    const barR = height * 0.035;
    const barY = height * 0.24;
    const barZ = width * 0.32;
    for (const sy of [1, -1]) {
      for (const sz of [1, -1]) {
        const [y, z] = [axisY + sy * barY, sz * barZ];
        mesh.cylinder(barR, barR, clampLen, {
          at: [clampX, y, z],
          rotation: {z: Math.PI / 2},
          segments: 10,
          caps: false,
          material: 'chrome',
        });
        // 너트는 고정 플래튼 바깥(사출 쪽)에만 단다. 엔드 플래튼 안쪽에 달면 이동 플래튼보다 앞에 고정 파트가
        // 서서, 금형이 열려도 형체부의 앞 끝이 그대로인 것처럼 읽힌다.
        const nutL = Math.min(0.08, platenT * 0.5);
        mesh.cylinder(barR * 1.7, barR * 1.7, nutL, {
          at: [fixedX + platenT / 2 + nutL / 2, y, z],
          rotation: {z: Math.PI / 2},
          segments: 6,
          material: 'steel',
        });
      }
    }
    // 형체 실린더 — 엔드 플래튼에 박힌 실린더 머리와 이동 플래튼을 미는 크롬 램. 금형이 열린 만큼 램이 짧아진다.
    // 실린더 머리는 엔드 플래튼을 관통해 양쪽으로 조금씩만 나온다 — 앞으로 길게 내밀면 고정 파트가 이동 플래튼
    // 자리를 차지한다.
    const ramR = height * 0.07;
    const capL = platenT * 1.3;
    mesh.cylinder(ramR * 1.7, ramR * 1.7, capL, {
      at: [endX, axisY, 0],
      rotation: {z: Math.PI / 2},
      segments: 16,
      material: 'steel',
    });
    const ramFrom = endX + capL / 2;
    const ramTo = movingX - platenT * 0.45;
    if (ramTo - ramFrom > 0.01) {
      mesh.cylinder(ramR, ramR, ramTo - ramFrom, {
        at: [(ramFrom + ramTo) / 2, axisY, 0],
        rotation: {z: Math.PI / 2},
        segments: 16,
        caps: false,
        material: 'chrome',
      });
    }
    // 금형 — 두 반쪽이 벌어진다. 열린 틈이 곧 취출 로봇이 들어오는 자리다. 냉각수 커플러가 금형임을 말해 준다.
    const moldT = clampLen * 0.08;
    const moldH = height * 0.34;
    const moldD = width * 0.5;
    mesh.material('metal');
    const fixedMold = fixedX - platenT / 2 - moldT;
    const movingMold = movingX + platenT * 0.45 + moldT;
    for (const x of [fixedMold, movingMold]) {
      mesh.bevelBox(moldT * 2, moldH, moldD, {at: [x, axisY, 0], bevel: 0.01});
    }
    mesh.material('accent');
    for (const x of [fixedMold, movingMold]) {
      mesh.cylinder(0.02, 0.02, 0.05, {
        at: [x, axisY + 0.25 * moldH, moldD / 2 + 0.025],
        rotation: {x: Math.PI / 2},
        segments: 6,
      });
    }

    // 안전 가드 — 형체부 앞뒤를 가리는 판금 틀과 큰 창. 윗면은 열어 두어 위에서 플래튼이 보이게 한다.
    // 틀의 세로 기둥은 형체부 양 끝에만 둔다 — 중간에 두면 열리는 플래튼과 겹쳐 보인다.
    const guardX0 = -hx + 0.02;
    const guardX1 = fixedX + platenT / 2 + 0.05;
    const guardTop = axisY + height * 0.36;
    const guardLen = guardX1 - guardX0;
    const guardMid = (guardX0 + guardX1) / 2;
    const kickH = Math.min(0.25, (guardTop - bedH) * 0.2);
    const railH = Math.min(0.08, (guardTop - bedH) * 0.08);
    const post = Math.min(0.08, guardLen * 0.05);
    for (const sz of [1, -1]) {
      const z = sz * (hz - 0.03);
      mesh.box(guardLen, kickH, 0.04, {
        at: [guardMid, bedH + kickH / 2, z],
        material: 'housing',
      });
      mesh.box(guardLen, railH, 0.05, {
        at: [guardMid, guardTop - railH / 2, z],
        material: 'housing',
      });
      for (const x of [guardX0 + post / 2, guardX1 - post / 2]) {
        mesh.box(post, guardTop - bedH, 0.05, {
          at: [x, (bedH + guardTop) / 2, z],
          material: 'housing',
        });
      }
      mesh.box(guardLen - post * 2, guardTop - bedH - kickH - railH, 0.012, {
        at: [guardMid, (bedH + kickH + guardTop - railH) / 2, z],
        material: 'glass',
      });
    }
    // 앞 가드의 손잡이 — 작업자가 밀어 여는 안전문이다.
    const gate = face([0, 0, hz - 0.005], 0);
    pullHandle(
      mesh,
      gate,
      guardX1 - post - 0.12,
      (bedH + guardTop) / 2,
      (guardTop - bedH) * 0.3
    );

    // 사출 유닛 — 노즐 · 배럴 · 히터 밴드와 그 뒤의 구동 함체, 위의 호퍼.
    const unitX = injX + injLen * 0.16;
    const unitL = injLen * 0.62;
    const unitH = height * 0.4;
    mesh.bevelBox(unitL, unitH, width * 0.72, {
      at: [unitX, axisY, 0],
      bevel: Math.min(0.04, unitH * 0.1),
      material: 'housing',
    });
    mesh.box(unitL + 0.004, Math.min(0.05, unitH * 0.1), width * 0.72 + 0.004, {
      at: [unitX, axisY + unitH * 0.28, 0],
      material: 'accent',
    });
    const unitFace = face([unitX, axisY, width * 0.36], 0);
    plate(
      mesh,
      unitFace,
      -unitL * 0.25,
      -unitH * 0.12,
      Math.min(0.3, unitL * 0.25),
      0.08,
      0.004,
      'metal'
    );
    louvre(mesh, unitFace, unitL * 0.22, -unitH * 0.12, unitL * 0.32, unitH * 0.36);
    // 사출 유닛을 받치는 캐리지 가이드 봉 둘 — 노즐을 금형에 붙였다 떼는 자리다.
    const unitLeft = unitX - unitL / 2;
    const platenFace = fixedX + platenT / 2;
    for (const sz of [1, -1]) {
      mesh.cylinderBetween(
        [platenFace, axisY - height * 0.1, sz * width * 0.26],
        [unitLeft, axisY - height * 0.1, sz * width * 0.26],
        height * 0.018,
        {segments: 8, caps: false, material: 'chrome'}
      );
    }
    const barrelR = height * 0.07;
    const nozzleL = Math.min(0.25, (unitLeft - platenFace) * 0.2);
    const barrelL = unitLeft - platenFace - nozzleL;
    mesh.cylinder(barrelR, barrelR, barrelL, {
      at: [platenFace + nozzleL + barrelL / 2, axisY, 0],
      rotation: {z: Math.PI / 2},
      segments: 14,
      caps: false,
      material: 'metal',
    });
    mesh.lathe(
      [
        [barrelR, 0],
        [barrelR * 0.55, nozzleL * 0.4],
        [barrelR * 0.3, nozzleL],
        [0, nozzleL],
      ],
      {
        at: [platenFace + nozzleL, axisY, 0],
        rotation: {z: Math.PI / 2},
        segments: 12,
        material: 'chrome',
      }
    );
    // 히터 밴드 — 배럴을 감은 검은 띠. 간격이 일정해야 가열 구역으로 읽힌다.
    const bands = Math.max(3, Math.min(6, Math.round(barrelL / 0.35)));
    for (let i = 0; i < bands; i++) {
      const x = platenFace + nozzleL + (barrelL * (i + 0.5)) / bands;
      mesh.cylinder(barrelR * 1.25, barrelR * 1.25, (barrelL / bands) * 0.55, {
        at: [x, axisY, 0],
        rotation: {z: Math.PI / 2},
        segments: 10,
        material: 'rubber',
      });
    }

    // 호퍼 — 원료 건조 호퍼. 목 · 원뿔 · 통 · 뚜껑의 회전체가 공급구 위에 선다.
    const hopperBase = axisY + unitH / 2;
    const hr = height * 0.2;
    mesh.lathe(
      [
        [height * 0.04, 0],
        [height * 0.04, height * 0.06],
        [hr, height * 0.17],
        [hr, height * 0.37],
        [hr * 0.3, height * 0.395],
        [0, height * 0.4],
      ],
      {
        at: [unitLeft + Math.min(0.25, unitL * 0.2), hopperBase, 0],
        segments: 14,
        crease: 35,
        material: 'metal',
      }
    );
    mesh.cylinder(hr * 1.01, hr * 1.01, height * 0.03, {
      at: [unitLeft + Math.min(0.25, unitL * 0.2), hopperBase + height * 0.3, 0],
      segments: 18,
      caps: false,
      material: 'accent',
    });

    // 조작반 — 고정 플래튼 옆의 작업자 쪽(+Z)에 선다. 문 앞에 서서 금형을 보며 만지는 자리다.
    const panelW = Math.min(0.7, width * 0.45);
    const panelH = height * 0.42;
    const panelX = fixedX + platenT / 2 + panelW * 0.3;
    const panelY = axisY + height * 0.1;
    mesh.bevelBox(panelW, panelH, 0.1, {
      at: [panelX, panelY, hz + 0.05],
      bevel: 0.02,
      material: 'housing',
    });
    const hmi = face([panelX, panelY, hz + 0.1], 0);
    plate(mesh, hmi, 0, panelH * 0.16, panelW * 0.84, panelH * 0.5, 0.004, 'steel');
    plate(
      mesh,
      hmi,
      0,
      panelH * 0.17,
      panelW * 0.76,
      panelH * 0.42,
      0.004,
      'screen',
      0.004
    );
    plate(
      mesh,
      hmi,
      -panelW * 0.08,
      -panelH * 0.24,
      panelW * 0.55,
      panelH * 0.1,
      0.008,
      'metal'
    );
    emergencyStop(mesh, hmi, panelW * 0.32, -panelH * 0.3);
    button(mesh, hmi, panelW * 0.32, -panelH * 0.14, 0.016, 'led');

    // 경광등 — 가드 위, 고정 플래튼 쪽. 멀리서 셀의 상태를 보는 자리다.
    stackLight(
      mesh,
      fixedX - Math.min(0.2, clampLen * 0.08),
      guardTop,
      -(hz - 0.03),
      1.5
    );

    return mesh.finish();
  },
};

export default injectionMolder;
