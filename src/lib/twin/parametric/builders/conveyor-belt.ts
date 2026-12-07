import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

/** 다리 스탠드 상한. 최소 간격(0.5)에 최대 길이(40)면 81 개라 정점이 스탠드에 다 간다. */
const MAX_STANDS = 30;

/**
 * 높이 조절 발 — 고무 패드와 그 위의 나사 스터드. 다리 기둥이 스터드 위에 앉는다.
 * 바닥 판 한 장보다 정점이 들지만, 컨베이어가 "공장 바닥에 레벨을 맞춰 선 기계"로
 * 읽히는 것은 이 발 때문이다.
 */
function feet(
  mesh: MeshBuilder,
  spots: readonly [number, number][],
  top: number
): void {
  // 재질마다 한 번에 그린다 — 발마다 재질을 오가면 그룹(드로우 콜)이 발 수만큼 는다.
  mesh.material('rubber');
  for (const [x, z] of spots) {
    mesh.cylinder(0.05, 0.05, 0.02, {at: [x, 0.01, z], segments: 6});
  }
  if (top > 0.025) {
    mesh.material('chrome');
    for (const [x, z] of spots) {
      mesh.cylinder(0.012, 0.012, top - 0.02, {
        at: [x, (top + 0.02) / 2, z],
        segments: 6,
        caps: false,
      });
    }
  }
}

/**
 * 직선 벨트 컨베이어.
 *
 * 길이 방향은 +X, 폭은 Z, 바닥은 y = 0 이다. 이 규약을 모든 빌더가 공유해서,
 * 에디터가 회전만으로 설비를 라인에 이어 붙일 수 있다. 벨트 윗면(height + 0.02)과
 * 양 끝(±length/2)이 이음 기준이라 모습을 바꿔도 이 값은 움직이지 않는다.
 *
 * 모습은 알루미늄 압출 측판 사이로 벨트가 지나가고 양 끝 드럼에서 되감기는 꼴이다.
 * 배출 쪽(+X) 아래에 감속기 달린 구동 모터가 매달리고, 다리는 높이 조절 발 위에 선다.
 */
const conveyorBelt: ParametricBuilder = {
  id: 'conveyor-belt',
  nameKey: 'conveyorBelt',
  category: 'conveyor',
  tags: ['conveyor', 'belt', 'transport'],
  anim: [{name: 'speed', kind: 'beltScroll'}],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 6,
      min: 0.5,
      max: 40,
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
    legSpacing: {
      kind: 'number',
      labelKey: 'legSpacing',
      default: 2,
      min: 0.5,
      max: 8,
      step: 0.1,
      unit: 'm',
    },
    guardRails: {kind: 'boolean', labelKey: 'guardRails', default: true},
  },
  build(params: ParamValues) {
    const length = num(params.length, 6);
    const width = num(params.width, 0.6);
    const height = num(params.height, 0.8);
    const spacing = num(params.legSpacing, 2);
    const rails = bool(params.guardRails, true);

    const mesh = new MeshBuilder();
    const hx = length / 2;
    const beltTop = height;
    // 측판은 벨트 가장자리 바로 바깥에 선다. 윗면은 벨트보다 15mm 낮아 짐이 측판에
    // 걸리지 않고, 아랫면이 다리 · 구동부가 붙는 기준선이다.
    const sideIn = width / 2 + 0.004;
    const sideT = 0.05;
    const sideZ = sideIn + sideT / 2;
    const sideOut = sideIn + sideT;
    const sideTop = beltTop + 0.005;
    const sideBottom = beltTop - 0.16;
    const drumR = 0.06;
    const drumY = beltTop + 0.02 - drumR;

    // 벨트 면. 이 면이 흐르는 것이 컨베이어의 전부라 별도 재질로 둔다 —
    // 뷰어가 speed 바인딩을 걸 표면을 재질로 찾는다. 양 끝 드럼을 감싸는 부분과
    // 아래로 돌아오는 리턴 벨트도 같은 재질이라 한 띠로 읽힌다.
    mesh.material('belt').box(length, 0.04, width, {at: [0, beltTop, 0]});
    mesh.box(length, 0.012, width * 0.98, {at: [0, drumY - drumR + 0.006, 0]});
    for (const x of [-hx, hx]) {
      mesh.cylinder(drumR, drumR, width, {
        at: [x, drumY, 0],
        rotation: {x: Math.PI / 2},
        segments: 12,
      });
    }

    // 측판 — 알루미늄 압출 프로파일. 모서리를 깎아 빛이 한 줄 맺히게 하고, 바깥면에
    // T 홈 한 줄을 그어 압출재로 읽히게 한다. 길이는 벨트와 같게 끊는다 — 라인으로 맞대어
    // 놓았을 때 이웃의 측판과 겹치면 같은 평면에서 깜빡인다. 드럼만 끝 너머로 내민다.
    mesh.material('metal');
    for (const zs of [1, -1]) {
      mesh.bevelBox(length, sideTop - sideBottom, sideT, {
        at: [0, (sideTop + sideBottom) / 2, zs * sideZ],
        bevel: 0.008,
      });
    }
    mesh.material('steel');
    for (const zs of [1, -1]) {
      mesh.box(length - 0.02, 0.01, 0.004, {
        at: [0, sideBottom + 0.05, zs * (sideOut + 0.001)],
      });
    }

    // 드럼 축과 플랜지 베어링. 축은 측판을 뚫고 나와 바깥면 베어링에 물린다.
    const drive = length >= 1.4 && sideBottom >= 0.4;
    mesh.material('chrome');
    for (const x of [-hx, hx]) {
      mesh.cylinder(0.018, 0.018, sideOut * 2 + 0.04, {
        at: [x, drumY, 0],
        rotation: {x: Math.PI / 2},
        segments: 8,
      });
    }
    mesh.material('steel');
    for (const x of [-hx, hx]) {
      for (const zs of [1, -1]) {
        // 구동 쪽 끝의 뒷면 베어링은 체인 커버가 덮는다.
        if (drive && x > 0 && zs < 0) {
          continue;
        }
        mesh.box(0.09, 0.09, 0.008, {at: [x, drumY, zs * (sideOut + 0.004)]});
      }
    }

    // 다리 스탠드. 간격으로 개수를 정하되 양 끝은 반드시 세운다 — 간격만 보고 배치하면
    // 긴 컨베이어의 끝이 허공에 뜬 것처럼 보인다.
    const standCount = Math.min(
      MAX_STANDS,
      Math.max(2, Math.round(length / Math.max(spacing, 0.5)) + 1)
    );
    const footTop = Math.min(0.06, sideBottom * 0.5);
    const postH = sideBottom - footTop;
    const standXs: number[] = [];
    for (let i = 0; i < standCount; i++) {
      const x = -hx + (length * i) / (standCount - 1);
      // 끝 다리는 프레임 안쪽으로 조금 들인다.
      standXs.push(x + (i === 0 ? 0.06 : i === standCount - 1 ? -0.06 : 0));
    }
    mesh.material('frame');
    for (const x of standXs) {
      for (const zs of [1, -1]) {
        if (postH > 0.01) {
          mesh.box(0.05, postH, 0.05, {at: [x, footTop + postH / 2, zs * sideZ]});
        }
      }
      // 가로대. 두 기둥을 묶어야 한 스탠드로 읽힌다.
      if (postH > 0.25) {
        mesh.box(0.04, 0.04, sideZ * 2 - 0.05, {at: [x, footTop + postH * 0.25, 0]});
      }
    }
    feet(
      mesh,
      standXs.flatMap(x => [
        [x, sideZ],
        [x, -sideZ],
      ]),
      footTop
    );

    // 구동부 — 배출 쪽(+X) 측판 아래에 매달린 감속기와 모터. 모터 축은 벨트 폭 방향(Z)
    // 이라 옆으로 튀어나오지 않고, 감속기 출력은 체인 커버를 통해 드럼 축으로 올라간다.
    // 짧거나 낮은 컨베이어는 들어갈 자리가 없어 생략한다.
    if (drive) {
      const x0 = hx - 0.32;
      const boxY = sideBottom - 0.097;
      // 감속기 바깥면을 체인 커버 안쪽 면에 붙인다.
      const gearZ = -sideOut + 0.064;
      mesh.material('steel');
      mesh.box(0.2, 0.012, sideZ * 2 + 0.05, {at: [x0, sideBottom - 0.006, 0]});
      mesh.bevelBox(0.17, 0.17, 0.13, {
        at: [x0, boxY, gearZ],
        bevel: 0.012,
        material: 'housing',
      });
      // 모터 — 감속기 앞에서 +Z 로 뻗는 원통. 끝에 냉각 팬 커버가 붙는다.
      const motorLen = Math.min(0.34, Math.max(0.12, width * 0.6));
      const motorR = 0.065;
      mesh.material('housing');
      mesh.lathe(
        [
          [0.07, 0],
          [motorR, 0.01],
          [motorR, motorLen * 0.82],
          [motorR - 0.006, motorLen * 0.84],
        ],
        {at: [x0, boxY, gearZ + 0.065], rotation: {x: Math.PI / 2}, segments: 12}
      );
      mesh.lathe(
        [
          [motorR - 0.004, motorLen * 0.84],
          [motorR - 0.004, motorLen],
          [motorR * 0.5, motorLen + 0.012],
          [0, motorLen + 0.012],
        ],
        {
          at: [x0, boxY, gearZ + 0.065],
          rotation: {x: Math.PI / 2},
          segments: 12,
          material: 'steel',
        }
      );
      // 단자함 — 모터 위의 작은 상자. 이게 있어야 원통이 모터로 읽힌다.
      mesh.box(0.07, 0.03, 0.07, {
        at: [x0, boxY + motorR + 0.012, gearZ + 0.065 + motorLen * 0.4],
        material: 'housing',
      });
      // 체인 커버 — 감속기 출력에서 드럼 축까지 측판 바깥을 따라 올라가는 장원형 판.
      // 단면은 반시계로 돈다 — 드럼 쪽 반원을 먼저, 감속기 쪽 반원을 이어서.
      const guard: [number, number][] = [];
      const dir = Math.atan2(drumY - boxY, hx - x0);
      for (const [cx, cy, start] of [
        [hx, drumY, dir - Math.PI / 2],
        [x0, boxY, dir + Math.PI / 2],
      ] as const) {
        for (let k = 0; k <= 6; k++) {
          const a = start + (Math.PI * k) / 6;
          guard.push([cx + Math.cos(a) * 0.05, cy + Math.sin(a) * 0.05]);
        }
      }
      mesh.extrude(guard, 0.024, {
        at: [0, 0, -(sideOut + 0.013)],
        material: 'housing',
      });
    }

    // 사이드 가이드 — 스탠드마다 측판 위에 선 크롬 봉이 노란 가이드 레일을 잡는다.
    if (rails) {
      const railY = beltTop + 0.14;
      const railZ = width / 2 + 0.05;
      mesh.material('chrome');
      for (const x of standXs) {
        for (const zs of [1, -1]) {
          mesh.box(0.014, railY - sideTop - 0.02, 0.014, {
            at: [x, (railY + sideTop - 0.02) / 2, zs * railZ],
          });
        }
      }
      mesh.material('warning');
      for (const zs of [1, -1]) {
        mesh.box(length, 0.05, 0.03, {at: [0, railY, zs * (railZ + 0.002)]});
      }
    }

    return mesh.finish();
  },
};

export default conveyorBelt;
