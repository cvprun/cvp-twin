import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

import {boltCircle, flange} from '@/lib/twin/parametric/builders/pipe-parts';
import {bool, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 원심 펌프(베이스플레이트 + 모터 + 볼류트).
 *
 * 흡입은 +X(축 방향), 토출은 위(+Y)다 — 실제 엔드석션 펌프의 배관 방향이고, 이
 * 방향이 고정돼 있어야 배관 랙 아래에 여러 대를 같은 방향으로 줄 세울 수 있다.
 *
 * 한 판(베이스플레이트) 위에 뒤에서부터 팬 카울 · 전폐형 모터(축 방향 냉각 핀 · 단자함 ·
 * 아이볼트) · 커플링과 가드 · 베어링 프레임 · 볼류트 케이싱이 한 축으로 늘어선다. 볼류트는
 * 원판 하나가 아니라 토출 쪽으로 부푼 달팽이꼴이어야 펌프로 읽힌다.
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
    const alongX = {z: -Math.PI / 2};

    // 모터 — 뒤쪽(-X) 절반.
    const motorR = Math.max(0.12, caseR * 0.78);
    const motorLen = length * 0.42;
    const motorX = -hx + motorLen / 2 + 0.06;
    const motorStart = motorX - motorLen / 2;
    const motorEnd = motorX + motorLen / 2;

    // 볼류트를 스키드 앞 끝에 먼저 앉히고, 남은 구간이 커플링이다. 반대로 잡으면
    // 짧은 스키드에 큰 케이싱을 얹었을 때 펌프가 판 밖으로 나간다.
    const caseX = hx - caseR * 0.5 - 0.05;
    const backX = caseX - caseR * 0.45;
    const couplingLen = Math.max(0.08, backX - motorEnd);
    // 베어링 프레임은 케이싱 뒤에서 커플링 쪽으로 커플링 구간의 절반까지 차지한다. 긴 스키드에서
    // 프레임이 끝없이 늘어나지 않게 케이싱 크기로 묶는다.
    const frameLen = Math.max(0.04, Math.min(couplingLen * 0.5, caseR * 1.4 + 0.08));
    const frameR = Math.max(0.05, Math.min(motorR * 0.55, caseR * 0.5));

    // 흡입 · 토출 노즐의 플랜지 면. 바깥 치수(면 위치 · 플랜지 지름)는 이전 모습과 같게 둔다 —
    // 펌프 앞에 놓인 배관이 이 면에 맞춰져 있다.
    const suctionR = caseR * 0.42;
    const suctionFace =
      caseX + caseR * 0.4 + Math.max(0.1, caseR * 0.5) + suctionR * 0.15;
    const dischargeR = caseR * 0.34;
    const dischargeRoot = shaftY + caseR * 0.85;
    const dischargeFace =
      dischargeRoot + Math.max(0.1, caseR * 0.55) + dischargeR * 0.15;

    if (baseplate) {
      // 베이스플레이트 — 모서리를 깎은 판 하나와 가장자리의 앵커 너트.
      // 펌프와 모터가 한 판 위에 있다는 것이 정렬(얼라인먼트)을 말해 준다.
      mesh.material('steel');
      mesh.bevelBox(length, plateH, width, {
        at: [0, plateH / 2, 0],
        bevel: Math.min(0.015, plateH * 0.2),
      });
      mesh.material('metal');
      const anchorsX =
        length > 1.4 ? [-hx + 0.09, 0, hx - 0.09] : [-hx + 0.09, hx - 0.09];
      for (const x of anchorsX) {
        for (const sz of [1, -1]) {
          mesh.cylinder(0.03, 0.03, 0.035, {
            at: [x, plateH + 0.0175, sz * (width / 2 - 0.07)],
            segments: 6,
          });
        }
      }
    }

    // 모터 받침 발 — 모터 몸통 아래 두 줄. 통짜 블록이면 모터가 상자 위에 얹힌 것처럼 보인다.
    const footTop = shaftY - motorR * 0.55;
    mesh.material('steel');
    for (const sz of [1, -1]) {
      mesh.box(motorLen * 0.62, footTop - plateH, motorR * 0.42, {
        at: [motorX, plateH + (footTop - plateH) / 2, sz * motorR * 0.62],
      });
    }
    // 케이싱 받침 · 베어링 프레임 받침.
    const caseFootTop = shaftY - caseR * 0.6;
    mesh.box(caseR * 1.1, Math.max(0.02, caseFootTop - plateH), caseR * 1.4, {
      at: [caseX - caseR * 0.05, plateH + Math.max(0.02, caseFootTop - plateH) / 2, 0],
    });
    const frameFootTop = shaftY - frameR * 0.8;
    mesh.box(Math.max(0.04, frameLen * 0.6), frameFootTop - plateH, frameR * 2.2, {
      at: [backX - frameLen * 0.55, plateH + (frameFootTop - plateH) / 2, 0],
    });
    // 팬 카울 끝의 흡기 그릴 — 짙은 원판 하나가 그물망을 대신한다.
    mesh.cylinder(motorR * 0.8, motorR * 0.8, 0.004, {
      at: [-hx - 0.039, shaftY, 0],
      rotation: alongX,
      segments: 18,
    });

    // 모터 몸통 — 팬 카울 · 몸통 · 구동측 엔드실드를 한 회전체로. 축은 X.
    mesh.material('accent');
    mesh.lathe(
      [
        [0, -hx - 0.04 - motorX],
        [motorR * 0.86, -hx - 0.04 - motorX],
        [motorR * 0.94, -hx + 0.02 - motorX],
        [motorR * 0.94, motorStart - motorX + 0.03],
        [motorR, motorStart - motorX + 0.03],
        [motorR, motorLen / 2 - 0.03],
        [motorR * 0.8, motorLen / 2],
        [motorR * 0.32, motorLen / 2 + 0.015],
        [0, motorLen / 2 + 0.015],
      ],
      {at: [motorX, shaftY, 0], rotation: alongX, segments: 20, crease: 35}
    );
    // 냉각 핀 — 몸통을 따라 뻗는 얇은 판. 발이 있는 아랫면은 비운다.
    const finH = motorR * 0.12;
    for (let i = 0; i < 12; i++) {
      const a = -Math.PI * 0.62 + (i / 11) * Math.PI * 1.24;
      const rr = motorR + finH / 2 - 0.004;
      mesh.box(motorLen - 0.1, finH, 0.008, {
        at: [motorX, shaftY + Math.cos(a) * rr, Math.sin(a) * rr],
        rotation: {x: a},
      });
    }
    // 단자함 — 몸통 위, 케이블 글랜드는 옆을 본다.
    const tbH = motorR * 0.5;
    const tbY = shaftY + motorR + finH * 0.6 + tbH / 2;
    mesh.bevelBox(motorR * 0.9, tbH, motorR * 0.9, {
      at: [motorX + motorLen * 0.12, tbY, 0],
      bevel: tbH * 0.12,
    });
    // 베어링 프레임과 케이싱 — 펌프 쪽도 같은 도장이다.
    mesh.lathe(
      [
        [frameR * 0.7, backX - frameLen - 0.01],
        [frameR, backX - frameLen + 0.01],
        [frameR, backX - caseR * 0.08],
        [caseR * 0.62, backX],
        [caseR * 0.88, backX],
        [caseR * 0.88, backX + caseR * 0.08],
      ].map(([rr, x]) => [rr, x - caseX] as [number, number]),
      {at: [caseX, shaftY, 0], rotation: alongX, segments: 18, crease: 35}
    );
    // 볼류트 — 축 둘레 원판에, 토출 쪽(위 · 앞)으로 치우친 두 번째 원판을 겹쳐 달팽이꼴을 낸다.
    mesh.lathe(
      [
        [caseR * 0.86, -caseR * 0.37],
        [caseR * 0.97, -caseR * 0.3],
        [caseR, -caseR * 0.1],
        [caseR * 0.97, caseR * 0.12],
        [caseR * 0.78, caseR * 0.28],
        [suctionR * 1.1, caseR * 0.4],
        [suctionR, caseR * 0.4 + 0.02],
      ],
      {at: [caseX, shaftY, 0], rotation: alongX, segments: 24, crease: 40}
    );
    mesh.cylinder(caseR * 0.86, caseR * 0.86, caseR * 0.46, {
      at: [caseX - caseR * 0.06, shaftY + caseR * 0.13, caseR * 0.06],
      rotation: alongX,
      segments: 20,
    });
    // 흡입 · 토출 목.
    mesh.cylinder(suctionR, suctionR, suctionFace - (caseX + caseR * 0.4), {
      at: [(suctionFace + caseX + caseR * 0.4) / 2, shaftY, 0],
      rotation: alongX,
      segments: 16,
      caps: false,
    });
    mesh.cylinder(dischargeR, dischargeR * 1.25, dischargeFace - shaftY - caseR * 0.6, {
      at: [caseX, (dischargeFace + shaftY + caseR * 0.6) / 2, 0],
      segments: 16,
      caps: false,
    });

    const nozzles = [
      {at: [suctionFace, shaftY, 0] as Vec3, axis: 'x' as const, r: suctionR},
      {at: [caseX, dischargeFace, 0] as Vec3, axis: 'y' as const, r: dischargeR},
    ];
    for (const n of nozzles) {
      flange(mesh, {
        at: n.at,
        axis: n.axis,
        pipeR: n.r,
        faceR: n.r * 1.7,
        thick: n.r * 0.3,
        hub: n.r * 0.25,
        bore: n.r * 0.3,
        raisedFace: false,
        segments: 16,
      });
    }

    // 볼트 — 노즐 플랜지 뒷면과 케이싱 뒤 덮개 이음.
    mesh.material('metal');
    for (const n of nozzles) {
      boltCircle(mesh, {
        at: n.at,
        axis: n.axis,
        radius: n.r * 1.42,
        count: 8,
        size: n.r * 0.2,
        seat: n.r * 0.3,
        stud: n.r * 0.06,
      });
    }
    boltCircle(mesh, {
      at: [backX + caseR * 0.08, shaftY, 0],
      axis: '-x',
      radius: caseR * 0.78,
      count: 8,
      size: Math.max(0.012, caseR * 0.08),
      seat: 0,
    });
    // 모터 아이볼트 · 명판.
    mesh.torus(motorR * 0.12, motorR * 0.025, {
      at: [motorX - motorLen * 0.25, shaftY + motorR + finH + motorR * 0.12, 0],
      rotation: {x: Math.PI / 2},
      segments: 10,
      tubeSegments: 4,
    });
    mesh.box(motorR * 0.5, tbH * 0.5, 0.004, {
      at: [motorX + motorLen * 0.12, tbY, motorR * 0.45 + 0.002],
    });

    // 커플링 — 축과 두 허브. 가드를 벗기면 이것이 드러난다.
    mesh.material('chrome');
    mesh.cylinder(motorR * 0.14, motorR * 0.14, backX - frameLen - motorEnd + 0.02, {
      at: [(motorEnd + backX - frameLen) / 2, shaftY, 0],
      rotation: alongX,
      segments: 10,
    });
    const hubGap = Math.max(0.006, couplingLen * 0.04);
    const hubLen = Math.max(0.02, Math.min(motorR * 0.35, couplingLen * 0.22));
    const hubCentre = motorEnd + (backX - frameLen - motorEnd) / 2;
    mesh.material('steel');
    for (const sign of [1, -1]) {
      mesh.cylinder(motorR * 0.34, motorR * 0.34, hubLen, {
        at: [hubCentre + (sign * (hubGap + hubLen)) / 2, shaftY, 0],
        rotation: alongX,
        segments: 14,
      });
    }
    // 케이블 글랜드.
    mesh.material('rubber');
    mesh.cylinder(motorR * 0.09, motorR * 0.09, motorR * 0.14, {
      at: [motorX + motorLen * 0.12, tbY - tbH * 0.1, -(motorR * 0.45 + motorR * 0.07)],
      rotation: {x: Math.PI / 2},
      segments: 8,
    });

    if (guard) {
      // 커플링 가드 — 위가 둥근 판금 덮개. 바닥판까지 내려와 축과 허브를 완전히 가린다.
      const gw = motorR * 0.75;
      const profile: [number, number][] = [
        [-gw, plateH],
        [gw, plateH],
      ];
      // 오른쪽 아래 → 둥근 지붕 → 왼쪽 아래로 반시계로 돈다(extrude 는 반시계 볼록 단면을 받는다).
      for (let i = 0; i <= 6; i++) {
        const a = (i / 6) * Math.PI;
        profile.push([Math.cos(a) * gw, shaftY + Math.sin(a) * gw]);
      }
      mesh.material('warning');
      mesh.extrude(profile, Math.max(0.06, (backX - frameLen - motorEnd) * 1.1), {
        at: [hubCentre, 0, 0],
        rotation: {y: Math.PI / 2},
      });
    }

    return mesh.finish();
  },
};

export default centrifugalPump;
