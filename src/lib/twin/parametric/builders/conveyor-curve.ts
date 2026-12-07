import {between, MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

import {bool, num, pick} from '@/lib/twin/parametric/builders/shared';

const ANGLES = ['45', '90', '180'] as const;

/**
 * 곡선 벨트 컨베이어. 라인의 방향을 XZ 평면에서 꺾는다.
 *
 * 호는 +X 쪽에서 출발해 +Z 로 감긴다. 그런데 호를 그린 그대로 두면 원점이
 * 회전 중심(허브)에 놓여 설비가 한쪽으로 몰린다. 직선 컨베이어와 같은 규약
 * — 바닥 중앙이 원점 — 을 지켜야 에디터가 회전만으로 라인에 이어 붙이므로,
 * 호의 경계를 재서 그 중앙을 원점으로 끌어온 뒤에 부재를 쌓는다.
 *
 * 모습은 직선 벨트 컨베이어와 한 계열이다 — 알루미늄 측판 · 벨트 윗면 높이 · 높이 조절 발 ·
 * 노란 사이드 가이드가 같아 라인에 이어 놓으면 한 설비처럼 읽힌다. 양 끝 드럼은 원뿔이고,
 * 배출 쪽 끝 아래에 구동 모터가 매달린다.
 */
const conveyorCurve: ParametricBuilder = {
  id: 'conveyor-curve',
  nameKey: 'conveyorCurve',
  category: 'conveyor',
  tags: ['conveyor', 'belt', 'curve', 'transport'],
  anim: [{name: 'speed', kind: 'beltScroll'}],
  params: {
    radius: {
      kind: 'number',
      labelKey: 'radius',
      default: 1.5,
      min: 0.6,
      max: 8,
      step: 0.1,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 0.6,
      min: 0.2,
      max: 2.5,
      step: 0.05,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 0.8,
      min: 0.2,
      max: 2.5,
      step: 0.05,
      unit: 'm',
    },
    angle: {kind: 'enum', labelKey: 'angle', default: '90', options: ANGLES},
    guardRails: {kind: 'boolean', labelKey: 'guardRails', default: true},
  },
  build(params: ParamValues) {
    const radius = num(params.radius, 1.5);
    const width = num(params.width, 0.6);
    const height = num(params.height, 0.8);
    const arcDegrees = Number(pick(params.angle, ANGLES, '90'));
    const rails = bool(params.guardRails, true);

    // 폭이 반지름보다 넓으면 안쪽 반지름이 음수가 되어 띠가 뒤집힌다. 그 경우는
    // 안쪽을 허브 가까이 붙여 두고 폭을 양보한다 — 뒤집힌 면보다는 좁은 벨트가 낫다.
    const inner = Math.max(0.08, radius - width / 2);
    const outer = Math.max(inner + 0.1, radius + width / 2);
    const mid = (inner + outer) / 2;
    const sweep = (arcDegrees * Math.PI) / 180;
    // 도당 한 조각으로 나누면 180 도에서 정점이 배로 뛴다. 6 도 간격이면 이 크기의
    // 설비에서 각이 보이지 않는다.
    const segments = Math.max(6, Math.min(28, Math.round(arcDegrees / 6)));

    // 45 / 90 / 180 은 실루엣이 서로 달라 중심도 다르다. 호를 훑어 경계 상자를 재고
    // 그 중앙만큼 허브를 밀어 둔다.
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i <= 32; i++) {
      const a = (sweep * i) / 32;
      for (const r of [inner, outer]) {
        minX = Math.min(minX, Math.cos(a) * r);
        maxX = Math.max(maxX, Math.cos(a) * r);
        minZ = Math.min(minZ, Math.sin(a) * r);
        maxZ = Math.max(maxZ, Math.sin(a) * r);
      }
    }
    const cx = -(minX + maxX) / 2;
    const cz = -(minZ + maxZ) / 2;
    /** 호 위의 점(각 a, 반지름 r, 높이 y). */
    const at = (a: number, r: number, y: number): Vec3 => [
      cx + Math.cos(a) * r,
      y,
      cz + Math.sin(a) * r,
    ];

    const mesh = new MeshBuilder();
    const beltY = height;
    // 측판은 벨트 가장자리 바로 바깥에 선다 — 직선 벨트 컨베이어와 같은 단면이다.
    const sideT = 0.05;
    const sideTop = beltY + 0.005;
    const sideBottom = beltY - 0.16;
    const sideY = (sideTop + sideBottom) / 2;
    const outerIn = outer + 0.004;
    const outerOut = outerIn + sideT;
    const innerOut = Math.max(0.03, inner - 0.004);
    const innerIn = Math.max(0.01, innerOut - sideT);

    // 벨트 면. 뷰어가 speed 를 걸 표면이라 재질을 따로 둔다. 양 끝 드럼은 원뿔이다 —
    // 안쪽과 바깥쪽의 선속도가 다르므로 원통을 쓰면 벨트가 곧바로 한쪽으로 몰린다.
    // 드럼을 벨트 재질로 감싸 벨트가 끝에서 되감기는 모습이 된다.
    mesh.material('belt');
    mesh.arcBand(inner, outer, 0.04, arcDegrees, {at: [cx, beltY, cz], segments});
    const drumR = 0.05;
    const drumY = beltY + 0.02 - drumR;
    for (const a of [0, sweep]) {
      mesh.cylinder((drumR * outer) / mid, (drumR * inner) / mid, outer - inner, {
        at: at(a, mid, drumY),
        rotation: {x: Math.PI / 2, y: Math.PI / 2 - a},
        segments: 12,
      });
    }

    // 안팎 측판 — 알루미늄 압출 프로파일. 바깥 측판 바깥면에 T 홈 한 줄을 긋는다.
    mesh.material('metal');
    mesh.arcBand(outerIn, outerOut, sideTop - sideBottom, arcDegrees, {
      at: [cx, sideY, cz],
      segments,
    });
    mesh.arcBand(innerIn, innerOut, sideTop - sideBottom, arcDegrees, {
      at: [cx, sideY, cz],
      segments,
    });
    mesh.material('steel');
    mesh.arcBand(outerOut, outerOut + 0.004, 0.01, arcDegrees, {
      at: [cx, sideBottom + 0.05, cz],
      segments,
    });

    // 드럼 축과 플랜지 베어링. 축은 양 측판을 뚫고 나와 바깥면 베어링에 물린다.
    const drive = mid >= 0.9 && sideBottom >= 0.4;
    mesh.material('chrome');
    for (const a of [0, sweep]) {
      mesh.cylinderBetween(
        at(a, innerIn - 0.02, drumY),
        at(a, outerOut + 0.02, drumY),
        0.018,
        {
          segments: 8,
        }
      );
    }
    mesh.material('steel');
    for (const a of [0, sweep]) {
      for (const r of [outerOut + 0.004, innerIn - 0.004]) {
        // 구동 쪽 끝의 바깥 베어링은 체인 커버가 덮는다.
        if ((drive && a === sweep && r > mid) || r < 0.02) {
          continue;
        }
        mesh.box(0.008, 0.09, 0.09, {at: at(a, r, drumY), rotation: {y: -a}});
      }
    }

    // 스탠드 — 호의 양 끝. 180 도는 끝만 받치면 가운데가 처져서 실물도 중간 스탠드를
    // 하나 더 세운다. 기둥은 측판 바로 밑에 서고, 바닥에서는 반경 방향의 받침 보(sill)가
    // 안팎 기둥을 묶어 고무 패드 위에 앉는다. 끝 스탠드는 기둥 바깥면이 호 끝과 맞도록
    // 접선 방향으로 반 칸 들인다 — 이웃 설비의 다리와 부딪치지 않는다.
    const stations: [number, number][] =
      arcDegrees >= 120
        ? [
            [0, 0.025],
            [sweep / 2, 0],
            [sweep, -0.025],
          ]
        : [
            [0, 0.025],
            [sweep, -0.025],
          ];
    /** 호 위의 점에서 접선(각이 커지는 쪽)으로 t 만큼 민 점. */
    const atT = (a: number, r: number, y: number, t: number): Vec3 => {
      const p = at(a, r, y);
      return [p[0] - Math.sin(a) * t, y, p[2] + Math.cos(a) * t];
    };
    const postO = outerIn + sideT / 2;
    const postI = Math.max(0.03, innerOut - sideT / 2);
    const base = Math.min(0.06, sideBottom * 0.6);
    const postH = sideBottom - base;
    const sillIn = Math.max(0.01, postI - 0.08);
    const sillOut = postO + 0.08;
    mesh.material('frame');
    for (const [a, t] of stations) {
      if (postH > 0.01) {
        for (const r of [postO, postI]) {
          mesh.box(0.05, postH, 0.05, {
            at: atT(a, r, base + postH / 2, t),
            rotation: {y: -a},
          });
        }
      }
      if (postH > 0.25) {
        mesh.box(postO - postI - 0.05, 0.04, 0.04, {
          at: atT(a, (postO + postI) / 2, base + postH * 0.3, t),
          rotation: {y: -a},
        });
      }
    }
    mesh.material('steel');
    for (const [a, t] of stations) {
      mesh.box(sillOut - sillIn, base - 0.02, 0.08, {
        at: atT(a, (sillOut + sillIn) / 2, (base + 0.02) / 2, t),
        rotation: {y: -a},
      });
    }
    mesh.material('rubber');
    for (const [a, t] of stations) {
      for (const r of [sillOut - 0.04, sillIn + 0.04]) {
        mesh.cylinder(0.04, 0.04, 0.02, {at: atT(a, r, 0.01, t), segments: 6});
      }
    }

    // 구동부 — 배출 쪽 끝 아래에 매달린 감속기와 모터. 모터 축은 반경 방향이라 호 밖으로
    // 튀어나오지 않고, 감속기 출력은 바깥 측판을 따라 체인 커버로 드럼 축에 이어진다.
    if (drive) {
      const ad = sweep - 0.32 / outer;
      const boxY = sideBottom - 0.097;
      const gearR = outerOut + 0.001 - 0.065;
      mesh.material('steel');
      mesh.box(postO - postI + 0.05, 0.012, 0.2, {
        at: at(ad, (postO + postI) / 2, sideBottom - 0.006),
        rotation: {y: -ad},
      });
      mesh.material('housing');
      mesh.bevelBox(0.13, 0.17, 0.17, {
        at: at(ad, gearR, boxY),
        rotation: {y: -ad},
        bevel: 0.012,
      });
      const motorLen = Math.min(0.34, Math.max(0.12, (outer - inner) * 0.6));
      const motorR = 0.065;
      const axis = between(
        at(ad, gearR - 0.065, boxY),
        at(ad, gearR - 0.065 - motorLen, boxY)
      );
      if (axis) {
        const origin = at(ad, gearR - 0.065, boxY);
        mesh.lathe(
          [
            [0.07, 0],
            [motorR, 0.01],
            [motorR, motorLen * 0.82],
            [motorR - 0.006, motorLen * 0.84],
          ],
          {at: origin, rotation: axis.rotation, segments: 12}
        );
        mesh.lathe(
          [
            [motorR - 0.004, motorLen * 0.84],
            [motorR - 0.004, motorLen],
            [motorR * 0.5, motorLen + 0.012],
            [0, motorLen + 0.012],
          ],
          {at: origin, rotation: axis.rotation, segments: 12, material: 'steel'}
        );
      }
      // 체인 커버. 감속기 자리와 드럼 축 자리를 잇는 현(chord)을 국소 X 로 두고 단면을
      // 그린다. 접선으로 두면 드럼 쪽 끝이 측판에서 떠 보이고, 현으로 두면 가운데가 측판에
      // 몇 mm 들어갈 뿐이다.
      const guardR = outerOut + 0.013;
      const origin = at(ad, guardR, 0);
      const end = at(sweep, guardR, 0);
      const reach = Math.hypot(end[0] - origin[0], end[2] - origin[2]);
      const heading = Math.atan2(-(end[2] - origin[2]), end[0] - origin[0]);
      const dir = Math.atan2(drumY - boxY, reach);
      const guard: [number, number][] = [];
      for (const [gx, gy, start] of [
        [reach, drumY, dir - Math.PI / 2],
        [0, boxY, dir + Math.PI / 2],
      ] as const) {
        for (let k = 0; k <= 6; k++) {
          const a = start + (Math.PI * k) / 6;
          guard.push([gx + Math.cos(a) * 0.05, gy + Math.sin(a) * 0.05]);
        }
      }
      mesh.extrude(guard, 0.024, {at: origin, rotation: {y: heading}});
    }

    // 사이드 가이드 — 스탠드마다 측판 위에 선 크롬 봉이 노란 가이드 레일을 잡는다.
    if (rails) {
      const railY = beltY + 0.14;
      const railOuter = outer + 0.085;
      const railInner = Math.max(0.035, inner - 0.065);
      mesh.material('chrome');
      for (const [a, t] of stations) {
        for (const r of [railOuter, railInner]) {
          mesh.box(0.014, railY - sideTop - 0.02, 0.014, {
            at: atT(a, r, (railY + sideTop - 0.02) / 2, t * 2),
            rotation: {y: -a},
          });
        }
      }
      mesh.material('warning');
      mesh.arcBand(railOuter - 0.015, railOuter + 0.015, 0.05, arcDegrees, {
        at: [cx, railY, cz],
        segments,
      });
      mesh.arcBand(railInner - 0.015, railInner + 0.015, 0.05, arcDegrees, {
        at: [cx, railY, cz],
        segments,
      });
    }

    return mesh.finish();
  },
};

export default conveyorCurve;
