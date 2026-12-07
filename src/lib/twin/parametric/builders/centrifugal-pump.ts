import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';
import {ALONG_PLUS_X, nozzle} from '@/lib/twin/parametric/builders/vessel';

/**
 * 원심 펌프(베이스플레이트 + 모터 + 볼류트).
 *
 * 흡입은 +X(축 방향), 토출은 위(+Y)다 — 실제 엔드석션 펌프의 배관 방향이고, 이
 * 방향이 고정돼 있어야 배관 랙 아래에 여러 대를 같은 방향으로 줄 세울 수 있다.
 *
 * 커플링 가드를 파라미터로 둔 이유: 가드가 빠진 펌프는 안전 점검에서 지적 사항이라,
 * 트윈에서 "가드 없음"을 표현할 수 있어야 그 점검을 화면으로 할 수 있다.
 */
const centrifugalPump: ParametricBuilder = {
  id: 'centrifugal-pump',
  nameKey: 'centrifugalPump',
  category: 'machine',
  tags: ['pump', 'pipe', 'process', 'plant', 'rotating'],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 1.8,
      min: 0.8,
      max: 3.5,
      step: 0.05,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 0.7,
      min: 0.4,
      max: 1.5,
      step: 0.05,
      unit: 'm',
    },
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 0.5,
      min: 0.2,
      max: 1.2,
      step: 0.05,
      unit: 'm',
    },
    baseplate: {kind: 'boolean', labelKey: 'baseplate', default: true},
    guard: {kind: 'boolean', labelKey: 'guard', default: true},
  },
  build(params: ParamValues) {
    const length = num(params.length, 1.8);
    const width = num(params.width, 0.7);
    const casing = num(params.diameter, 0.5);
    const baseplate = bool(params.baseplate, true);
    const guard = bool(params.guard, true);

    const mesh = new MeshBuilder();
    const hx = length / 2;
    const caseR = casing / 2;
    const plateH = baseplate ? Math.min(0.16, Math.max(0.08, casing * 0.2)) : 0;
    // 축 높이는 볼류트가 베이스에 닿지 않는 선에서 정해진다.
    const shaftY = plateH + caseR + 0.06;

    if (baseplate) {
      // 스키드 — 채널 프레임 + 앵커 구멍 자리. 펌프와 모터가 한 판 위에 있다는
      // 것이 정렬(얼라인먼트)을 말해 준다.
      mesh.material('frame');
      mesh.box(length, plateH, width, {at: [0, plateH / 2, 0]});
      mesh.material('metal');
      for (const sx of [1, -1]) {
        for (const sz of [1, -1]) {
          mesh.cylinder(0.035, 0.035, 0.05, {
            at: [sx * (hx - 0.09), plateH, sz * (width / 2 - 0.08)],
            segments: 8,
          });
        }
      }
      mesh.material('warning');
      mesh.box(length, 0.02, 0.06, {at: [0, plateH - 0.01, width / 2 - 0.03]});
    }

    // 모터 — 뒤쪽(-X) 절반. 냉각 핀과 팬 카울, 단자함.
    const motorR = Math.max(0.12, caseR * 0.78);
    const motorLen = length * 0.42;
    const motorX = -hx + motorLen / 2 + 0.06;
    mesh.material('accent');
    mesh.cylinder(motorR, motorR, motorLen, {
      at: [motorX, shaftY, 0],
      rotation: {z: Math.PI / 2},
      segments: 18,
    });
    mesh.material('metal');
    const fins = Math.max(3, Math.min(8, Math.floor(motorLen / 0.09)));
    for (let i = 0; i < fins; i++) {
      mesh.cylinder(motorR * 1.06, motorR * 1.06, 0.018, {
        at: [motorX - motorLen / 2 + ((i + 0.5) * motorLen) / fins, shaftY, 0],
        rotation: {z: Math.PI / 2},
        segments: 18,
        caps: false,
      });
    }
    // 팬 카울과 단자함.
    mesh.material('frame');
    mesh.cylinder(motorR * 0.92, motorR * 0.92, 0.12, {
      at: [-hx + 0.02, shaftY, 0],
      rotation: {z: Math.PI / 2},
      segments: 14,
    });
    mesh.box(motorR * 0.9, motorR * 0.6, motorR * 1.1, {
      at: [motorX, shaftY + motorR + motorR * 0.28, 0],
    });
    // 모터 받침 — 축 높이를 스키드에 앉힌다.
    mesh.box(motorLen * 0.8, shaftY - plateH, motorR * 1.7, {
      at: [motorX, plateH + (shaftY - plateH) / 2, 0],
    });

    // 볼류트를 스키드 앞 끝에 먼저 앉히고, 남은 구간이 커플링이다. 반대로 잡으면
    // 짧은 스키드에 큰 케이싱을 얹었을 때 펌프가 판 밖으로 나간다.
    const caseX = hx - caseR * 0.5 - 0.05;
    const motorEnd = motorX + motorLen / 2;
    const couplingX = (motorEnd + caseX - caseR * 0.45) / 2;
    const couplingLen = Math.max(0.08, caseX - caseR * 0.45 - motorEnd);

    // 커플링과 가드 — 모터와 펌프 사이의 짧은 구간.
    mesh.material('metal');
    mesh.cylinder(motorR * 0.32, motorR * 0.32, couplingLen, {
      at: [couplingX, shaftY, 0],
      rotation: {z: Math.PI / 2},
      segments: 12,
    });
    if (guard) {
      mesh.material('warning');
      mesh.box(couplingLen * 1.1, motorR * 1.5, motorR * 1.5, {
        at: [couplingX, shaftY, 0],
      });
    }

    // 볼류트 케이싱 — 축과 직각인 원판. 앞(+X)이 흡입, 위가 토출이다.
    mesh.material('accent');
    mesh.cylinder(caseR, caseR, caseR * 0.8, {
      at: [caseX, shaftY, 0],
      rotation: {z: Math.PI / 2},
      segments: 20,
    });
    mesh.material('metal');
    mesh.cylinder(caseR * 0.55, caseR * 0.62, 0.14, {
      at: [caseX - caseR * 0.5, shaftY, 0],
      rotation: {z: Math.PI / 2},
      segments: 14,
    });
    // 펌프 받침 다리.
    mesh.material('frame');
    mesh.box(caseR * 1.1, shaftY - plateH - caseR * 0.6, caseR * 1.4, {
      at: [caseX, plateH + Math.max(0.02, (shaftY - plateH - caseR * 0.6) / 2), 0],
    });

    // 흡입(축 방향) · 토출(위) 노즐.
    nozzle(mesh, {
      at: [caseX + caseR * 0.4, shaftY, 0],
      rotation: ALONG_PLUS_X,
      radius: caseR * 0.42,
      length: Math.max(0.1, caseR * 0.5),
    });
    nozzle(mesh, {
      at: [caseX, shaftY + caseR * 0.85, 0],
      radius: caseR * 0.34,
      length: Math.max(0.1, caseR * 0.55),
    });

    return mesh.finish();
  },
};

export default centrifugalPump;
