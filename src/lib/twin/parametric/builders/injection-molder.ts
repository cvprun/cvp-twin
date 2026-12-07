import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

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
    const bedH = height * 0.34;
    const bedY = bedH / 2;
    const axisY = bedH + height * 0.24;

    const clampLen = length * 0.42;
    const injLen = length * 0.44;
    const clampX = -hx + clampLen / 2;
    const injX = hx - injLen / 2;

    const platenT = height * 0.1;
    const openMax = clampLen * 0.3;
    const open = clamp * openMax;

    const mesh = new MeshBuilder();

    // 베드 — 기계 전체를 잇는 하부 프레임.
    mesh.material('frame');
    mesh.box(length, bedH, width, {at: [0, bedY, 0]});
    mesh.material('metal');
    for (const sx of [1, -1]) {
      mesh.box(0.2, 0.04, width * 0.9, {at: [sx * (hx - 0.2), 0.02, 0]});
    }

    // 형체 유닛 — 고정 플래튼 · 이동 플래튼 · 엔드 플래튼과 그 사이를 꿴 타이 바 넷.
    // 이동 플래튼이 clamp 행정을 따라 −X 로 물러난다.
    const fixedX = clampX + clampLen / 2 - platenT / 2;
    // 엔드 플래튼을 두께의 절반만큼 안으로 들인다 — 베드 밖으로 나가면 기계
    // 전장이 파라미터보다 커져 라인 길이 계산이 그만큼 어긋난다.
    const endX = clampX - clampLen / 2 + platenT / 2;
    const movingX = fixedX - clampLen * 0.42 - open;

    mesh.material('accent');
    for (const [x, t] of [
      [fixedX, platenT],
      [endX, platenT],
      [movingX, platenT * 0.9],
    ] as const) {
      mesh.box(t, height * 0.66, width * 0.92, {at: [x, axisY, 0]});
    }
    // 타이 바 — 플래튼을 꿰는 굵은 봉. 이 넷이 있어야 사출기로 읽힌다.
    mesh.material('metal');
    for (const sy of [1, -1]) {
      for (const sz of [1, -1]) {
        mesh.cylinder(height * 0.035, height * 0.035, clampLen, {
          at: [clampX, axisY + sy * height * 0.24, sz * width * 0.32],
          rotation: {z: Math.PI / 2},
          segments: 10,
        });
      }
    }
    // 금형 — 두 반쪽이 벌어진다. 열린 틈이 곧 취출 로봇이 들어오는 자리다.
    mesh.material('frame');
    mesh.box(clampLen * 0.16, height * 0.34, width * 0.5, {
      at: [fixedX - platenT / 2 - clampLen * 0.08, axisY, 0],
    });
    mesh.box(clampLen * 0.16, height * 0.34, width * 0.5, {
      at: [movingX + platenT / 2 + clampLen * 0.08, axisY, 0],
    });

    // 사출 유닛 — 배럴과 히터 밴드, 그리고 그 위의 호퍼.
    mesh.material('frame');
    mesh.box(injLen * 0.62, height * 0.4, width * 0.72, {
      at: [injX + injLen * 0.16, axisY, 0],
    });
    mesh.material('metal');
    mesh.cylinder(height * 0.09, height * 0.09, injLen * 0.72, {
      at: [injX - injLen * 0.1, axisY, 0],
      rotation: {z: Math.PI / 2},
      segments: 14,
    });
    mesh.material('warning');
    for (let i = 0; i < 4; i++) {
      const x = injX - injLen * 0.4 + (i * injLen * 0.6) / 3;
      mesh.cylinder(height * 0.1, height * 0.1, injLen * 0.06, {
        at: [x, axisY, 0],
        rotation: {z: Math.PI / 2},
        segments: 14,
        caps: false,
      });
    }
    // 호퍼 — 원료가 들어가는 자리. 쐐기 단면으로 얹는다(hopper 빌더와 같은 이유).
    const hopperH = height * 0.42;
    mesh.material('accent');
    mesh.extrude(
      [
        [-width * 0.08, -hopperH / 2],
        [width * 0.08, -hopperH / 2],
        [width * 0.26, hopperH / 2],
        [-width * 0.26, hopperH / 2],
      ],
      width * 0.5,
      {at: [injX + injLen * 0.18, axisY + height * 0.2 + hopperH / 2, 0]}
    );

    // 제어반 — 형체 쪽 앞면(+Z)에 붙는다.
    mesh.material('metal');
    mesh.box(width * 0.5, height * 0.5, 0.12, {
      at: [clampX * 0.6, axisY + height * 0.08, width / 2 + 0.06],
    });
    mesh.material('glass');
    mesh.box(width * 0.34, height * 0.22, 0.03, {
      at: [clampX * 0.6, axisY + height * 0.16, width / 2 + 0.13],
    });

    // 안전 게이트 레일 — 형체부 상단. 사람이 손을 넣을 수 없는 구간이다.
    mesh.material('warning');
    mesh.box(clampLen, 0.05, 0.05, {
      at: [clampX, axisY + height * 0.36, width / 2],
    });

    return mesh.finish();
  },
};

export default injectionMolder;
