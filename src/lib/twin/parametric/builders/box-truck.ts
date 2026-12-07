import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

import {PATROL_PARAMS, num} from '@/lib/twin/parametric/builders/shared';

type Point = readonly [number, number];

/** 볼록 단면을 반시계 순서로 돌려 준다. `extrude` 는 반시계 단면만 바르게 감는다. */
function ccw(points: readonly Point[]): Point[] {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[(i + 1) % points.length];
    area += x0 * y1 - x1 * y0;
  }
  return area >= 0 ? [...points] : [...points].reverse();
}

/**
 * Z 축 바퀴 하나 — 어깨를 굴린 고무 타이어(회전체)와 그 안으로 들어간 접시꼴 림.
 * 원기둥 하나로 두면 타이어 단면이 판처럼 각져 장난감 바퀴로 읽힌다.
 */
function wheel(
  mesh: MeshBuilder,
  at: Vec3,
  radius: number,
  width: number,
  segments: number
): void {
  const hw = width / 2;
  const shoulder = Math.min(radius * 0.16, hw * 0.6);
  const rim = radius * 0.6;
  const dish = hw * 0.3;
  const rotation = {x: Math.PI / 2};
  mesh.lathe(
    [
      [rim, -hw],
      [radius - shoulder, -hw],
      [radius, -hw + shoulder],
      [radius, hw - shoulder],
      [radius - shoulder, hw],
      [rim, hw],
    ],
    {at, rotation, segments, crease: 50, material: 'rubber'}
  );
  mesh.lathe(
    [
      [0, -hw + dish * 0.3],
      [rim * 0.4, -hw + dish * 0.3],
      [rim, -hw + dish],
      [rim, hw - dish],
      [rim * 0.4, hw - dish * 0.3],
      [0, hw - dish * 0.3],
    ],
    {at, rotation, segments: Math.max(8, segments - 6), crease: 30, material: 'metal'}
  );
}

/**
 * 박스 트럭(윙바디 실루엣).
 *
 * 진행 방향 +X — 캡이 앞, 적재함이 뒤, 후문이 −X 끝이다. 이 에셋의 쓸모는
 * 도크 접안 검토라, 뒷문 개도를 파라미터로 연다. 문이 열리면 셔터가 위로
 * 말려 올라가 개구부가 드러나고, 그 개구부 높이가 도크 레벨러 검토의 기준선이다.
 *
 * 캡은 앞유리가 뒤로 누운 캡오버 실루엣(아랫단 몸체 + 유리창이 있는 윗단)이고 그릴 ·
 * 헤드라이트 · 범퍼 · 바퀴 아치를 갖는다. 적재함 바닥은 뒷바퀴 위로 올라가 있다 —
 * 바퀴가 함체를 파고들면 트럭이 아니라 바퀴 달린 상자로 읽힌다.
 */
const boxTruck: ParametricBuilder = {
  id: 'box-truck',
  nameKey: 'boxTruck',
  category: 'vehicle',
  tags: ['truck', 'lorry', 'delivery', 'dock', 'logistics'],
  anim: [{name: 'position', kind: 'travel'}],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 7.5,
      min: 4.5,
      max: 13,
      step: 0.5,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 3.4,
      min: 2.4,
      max: 4.2,
      step: 0.1,
      unit: 'm',
    },
    doorOpen: {
      kind: 'number',
      labelKey: 'doorOpen',
      default: 0,
      min: 0,
      max: 1,
      step: 0.01,
    },
    // 바인딩이 없을 때 스스로 오간다. 값이 오면 물러난다.
    ...PATROL_PARAMS,
  },
  build(params: ParamValues) {
    const length = num(params.length, 7.5);
    const height = num(params.height, 3.4);
    const doorOpen = Math.min(1, Math.max(0, num(params.doorOpen, 0)));

    // 폭은 도로 규격상 2.5 m 언저리로 고정이다 — 길이를 늘려도 넓어지지 않는다.
    const width = 2.5;
    const hx = length / 2;
    const hz = width / 2;

    const wheelR = Math.min(0.5, height * 0.16);
    const frameY = wheelR * 1.35;
    // 적재함 바닥은 뒷바퀴 위로 띄운다.
    const floorY = wheelR * 2 + 0.08;
    const cabLen = Math.min(2.2, length * 0.3);
    const cabTop = Math.min(height * 0.78, frameY + 1.8);
    const boxFront = hx - cabLen;
    const boxLen = length - cabLen;

    const axleZ = hz - 0.16;
    const frontAxle = hx - cabLen * 0.55;
    const rearAxles = [-hx + boxLen * 0.28, -hx + boxLen * 0.28 - 1.3];

    const mesh = new MeshBuilder();

    // ── 섀시 ──────────────────────────────────────────────
    // 사다리꼴 프레임 — 레일 둘과 가로대. 적재함 · 캡 밑의 빈틈을 채워 차체가 떠
    // 보이지 않게 한다.
    mesh.material('steel');
    for (const z of [hz * 0.55, -hz * 0.55]) {
      mesh.box(length * 0.96, 0.2, 0.12, {at: [0, frameY - 0.06, z]});
    }
    const crossings = Math.max(3, Math.round(length / 2));
    for (let i = 0; i < crossings; i++) {
      const x = -hx * 0.9 + (i * hx * 1.8) / (crossings - 1);
      mesh.box(0.1, 0.12, hz * 1.1, {at: [x, frameY - 0.06, 0]});
    }
    // 적재함 받침 — 프레임 위에서 함체 바닥까지 올라가는 세로 보.
    for (const z of [hz * 0.55, -hz * 0.55]) {
      mesh.box(boxLen - 0.2, floorY - frameY + 0.04, 0.1, {
        at: [boxFront - boxLen / 2, (frameY + floorY) / 2 + 0.02, z],
      });
    }
    // 연료 탱크(오른쪽)와 배터리 상자(왼쪽) — 앞축과 뒤축 사이에 매달린다.
    const tankX = (frontAxle + rearAxles[0]) / 2;
    const tankLen = Math.min(
      1.1,
      Math.max(0.4, frontAxle - rearAxles[0] - 2 * wheelR - 0.4)
    );
    mesh.box(tankLen * 0.7, 0.4, 0.5, {at: [tankX, frameY - 0.25, -hz + 0.55]});
    mesh.material('metal');
    mesh.cylinder(0.24, 0.24, tankLen, {
      at: [tankX, frameY - 0.22, hz - 0.5],
      rotation: {z: Math.PI / 2},
      segments: 14,
    });

    // ── 캡 ────────────────────────────────────────────────
    const cabRear = boxFront + 0.12;
    const cabW = width * 0.98;
    const cabBottom = frameY - 0.1;
    const beltY = frameY + (cabTop - frameY) * 0.42;
    const slope = Math.min(0.3, (cabTop - beltY) * 0.25);
    // 앞유리 선 — 허리선 앞끝에서 지붕 앞끝까지 뒤로 눕는다.
    const shieldA: Point = [hx - 0.04, beltY];
    const shieldB: Point = [hx - 0.04 - slope, cabTop - 0.1];
    const shieldAt = (y: number) =>
      shieldA[0] +
      ((shieldB[0] - shieldA[0]) * (y - shieldA[1])) / (shieldB[1] - shieldA[1]);

    mesh.material('accent');
    mesh.bevelBox(hx - cabRear, beltY - cabBottom, cabW, {
      at: [(hx + cabRear) / 2, (beltY + cabBottom) / 2, 0],
      bevel: 0.06,
    });
    mesh.extrude(
      ccw([
        [cabRear, beltY - 0.01],
        [shieldA[0], beltY - 0.01],
        shieldB,
        [shieldB[0] - 0.1, cabTop],
        [cabRear, cabTop],
      ]),
      cabW - 0.04
    );

    // 바퀴 아치 — 캡 옆판에 앞바퀴 위 반원의 검은 휠하우스와 고무 립.
    mesh.material('rubber');
    for (const sign of [1, -1]) {
      mesh.arcBand(0, wheelR + 0.05, 0.004, 180, {
        at: [frontAxle, wheelR, sign * (cabW / 2 + 0.002)],
        rotation: {x: -Math.PI / 2},
        segments: 9,
      });
      mesh.arcBand(wheelR + 0.05, wheelR + 0.1, 0.05, 180, {
        at: [frontAxle, wheelR, sign * (cabW / 2 - 0.02)],
        rotation: {x: -Math.PI / 2},
        segments: 9,
      });
    }
    // 뒷바퀴 흙받이 — 적재함 바닥 밑에 매달린 반원 덮개.
    for (const x of rearAxles) {
      for (const sign of [1, -1]) {
        mesh.arcBand(wheelR + 0.05, wheelR + 0.08, 0.32, 180, {
          at: [x, wheelR, sign * axleZ],
          rotation: {x: -Math.PI / 2},
          segments: 7,
        });
      }
    }
    // 미러 — 앞기둥 바로 옆. 도로 폭 규격 안에 머문다.
    for (const sign of [1, -1]) {
      mesh.box(0.06, 0.36, 0.05, {
        at: [shieldAt(beltY + 0.4) - 0.06, beltY + 0.4, sign * (cabW / 2 + 0.0)],
      });
    }

    // 앞유리 · 옆창. 유리판은 차체 면에서 띄워 같은 평면에 겹치지 않게 한다.
    const rise = shieldB[1] - shieldA[1];
    const run = shieldA[0] - shieldB[0];
    const normalLen = Math.hypot(rise, run);
    const [nx, ny] = [rise / normalLen, run / normalLen];
    const along = (t: number, lift: number): Point => [
      shieldA[0] + (shieldB[0] - shieldA[0]) * t + nx * lift,
      shieldA[1] + rise * t + ny * lift,
    ];
    mesh.material('glass');
    mesh.extrude(
      ccw([along(0.1, 0.003), along(0.9, 0.003), along(0.9, 0.015), along(0.1, 0.015)]),
      cabW * 0.86
    );
    const sideLow = beltY + 0.1;
    const sideHigh = cabTop - 0.2;
    for (const sign of [1, -1]) {
      mesh.extrude(
        ccw([
          [cabRear + 0.3, sideLow],
          [shieldAt(sideLow) - 0.1, sideLow],
          [shieldAt(sideHigh) - 0.1, sideHigh],
          [cabRear + 0.3, sideHigh],
        ]),
        0.012,
        {at: [0, 0, sign * ((cabW - 0.04) / 2 + 0.004)]}
      );
    }

    // 그릴 · 헤드라이트 · 범퍼.
    const grilleH = (beltY - frameY) * 0.55;
    const grilleY = frameY + (beltY - frameY) * 0.45;
    mesh.material('steel');
    mesh.box(0.03, grilleH, cabW * 0.56, {at: [hx + 0.015, grilleY, 0]});
    mesh.bevelBox(0.14, 0.26, width * 0.94, {
      at: [hx + 0.07, frameY - 0.02, 0],
      bevel: 0.03,
    });
    // 발판 — 문 아래 두 단.
    for (const sign of [1, -1]) {
      mesh.box(0.4, 0.04, 0.16, {
        at: [frontAxle - wheelR - 0.35, frameY - 0.1, sign * (hz - 0.2)],
      });
    }
    mesh.material('metal');
    for (let i = 0; i < 4; i++) {
      mesh.box(0.02, 0.03, cabW * 0.54, {
        at: [hx + 0.035, grilleY - grilleH * 0.36 + (i * grilleH * 0.72) / 3, 0],
      });
    }
    // 문 손잡이.
    for (const sign of [1, -1]) {
      mesh.box(0.16, 0.03, 0.02, {
        at: [cabRear + 0.35, beltY - 0.12, sign * (cabW / 2 + 0.01)],
      });
    }
    mesh.material('lamp');
    for (const sign of [1, -1]) {
      mesh.box(0.02, grilleH * 0.38, cabW * 0.14, {
        at: [hx + 0.01, grilleY - grilleH * 0.1, sign * cabW * 0.38],
      });
    }

    // ── 적재함 ────────────────────────────────────────────
    // 상판이 캡보다 높은 것이 박스 트럭의 실루엣이다. 리브와 위아래 레일이 바깥으로
    // 튀어나오므로 함체를 그만큼 안으로 들여, 전폭이 도로 규격을 넘지 않는다.
    const ribT = 0.025;
    const boxW = width - ribT * 2;
    const boxH = height - floorY;
    mesh.material('housing');
    mesh.bevelBox(boxLen, boxH, boxW, {
      at: [boxFront - boxLen / 2, (floorY + height) / 2, 0],
      bevel: 0.03,
    });
    // 측면 리브 · 위아래 레일 · 앞 모서리 기둥. 얇은 띠가 있어야 알루미늄 패널로 읽힌다.
    mesh.material('metal');
    const ribs = Math.max(3, Math.round(boxLen / 1.1));
    for (let i = 0; i < ribs; i++) {
      const x = boxFront - 0.3 - (i * (boxLen - 0.6)) / (ribs - 1);
      for (const z of [boxW / 2 + ribT / 2, -(boxW / 2 + ribT / 2)]) {
        mesh.box(0.05, boxH * 0.86, ribT, {at: [x, (floorY + height) / 2, z]});
      }
    }
    for (const z of [boxW / 2 + ribT / 2, -(boxW / 2 + ribT / 2)]) {
      mesh.box(boxLen - 0.1, 0.12, ribT, {
        at: [boxFront - boxLen / 2, height - 0.06, z],
      });
      mesh.box(boxLen - 0.1, 0.16, ribT, {
        at: [boxFront - boxLen / 2, floorY + 0.08, z],
      });
      mesh.box(0.08, boxH, ribT, {at: [boxFront - 0.04, (floorY + height) / 2, z]});
    }
    // 바닥 실 — 함체 밑 테두리.
    mesh.material('steel');
    mesh.box(boxLen, 0.1, boxW - 0.04, {at: [boxFront - boxLen / 2, floorY - 0.05, 0]});
    // 옆 보호대 — 앞축과 뒤축 사이를 막는 가로 레일 둘.
    const guardFrom = frontAxle - wheelR - 0.25;
    const guardTo = rearAxles[0] + wheelR + 0.25;
    if (guardFrom - guardTo > 0.3) {
      for (const sign of [1, -1]) {
        for (const y of [floorY - 0.25, floorY - 0.55]) {
          mesh.box(guardFrom - guardTo, 0.06, 0.04, {
            at: [(guardFrom + guardTo) / 2, y, sign * (hz - 0.06)],
          });
        }
      }
    }

    // ── 후문 ──────────────────────────────────────────────
    // 열리면 셔터가 말려 올라가고 개구부가 드러난다. 닫힌 상태를 기본으로 두는
    // 이유는 주행 중인 트럭이 씬의 기본값이기 때문이다.
    const rearX = -hx;
    const openH = boxH * 0.9;
    const curtainH = openH * (1 - doorOpen);
    const curtainBottom = floorY + openH - curtainH;
    mesh.material('metal');
    if (curtainH > 0.02) {
      mesh.box(0.05, curtainH, width * 0.92, {
        at: [rearX - 0.02, floorY + openH - curtainH / 2, 0],
      });
      // 셔터 슬랫 이음매 — 커튼 바깥면에서 띄운 가로줄. 커튼이 걷힌 만큼만 남는다.
      mesh.material('steel');
      for (let y = floorY + 0.3; y < floorY + openH - 0.05; y += 0.3) {
        if (y > curtainBottom + 0.03) {
          mesh.box(0.006, 0.015, width * 0.9, {at: [rearX - 0.048, y, 0]});
        }
      }
      mesh.material('metal');
    }
    // 걷힌 자리 — 함체 뒷면에 붙인 어두운 판이 열린 화물칸 안쪽으로 읽힌다.
    if (curtainBottom - floorY > 0.02) {
      mesh.box(0.004, curtainBottom - floorY, width * 0.9, {
        at: [rearX - 0.003, (floorY + curtainBottom) / 2, 0],
        material: 'rubber',
      });
    }
    // 말린 배럴 — 열린 만큼 굵어진다. 개구부 헤더 **안쪽**에 둔다: 지붕 위로
    // 얹으면 전고가 개도에 따라 들쭉날쭉해져, 도크 셸터 높이 검토가 무너진다.
    if (doorOpen > 0.02) {
      const barrelR = 0.06 + 0.1 * doorOpen;
      mesh.cylinder(barrelR, barrelR, width * 0.9, {
        at: [rearX + barrelR * 1.2, floorY + openH - barrelR * 0.5, 0],
        rotation: {x: Math.PI / 2},
        segments: 12,
      });
    }
    // 문틀 · 헤더 · 문턱.
    mesh.material('steel');
    for (const z of [hz - 0.05, -(hz - 0.05)]) {
      mesh.box(0.08, boxH, 0.1, {at: [rearX - 0.02, (floorY + height) / 2, z]});
    }
    mesh.box(0.08, boxH - openH, width - 0.2, {
      at: [rearX - 0.02, (floorY + openH + height) / 2, 0],
    });
    mesh.box(0.1, 0.08, width - 0.2, {at: [rearX - 0.03, floorY - 0.04, 0]});
    // 후부 안전판(언더런 가드). 셔터가 지나는 평면(rearX − 0.02)에서 확실히 물러난
    // 자리에 둔다 — 겹치면 문이 닫힐 때 두 면이 같은 높이에서 깜빡인다.
    const guardY = Math.min(frameY - 0.02, 0.55);
    mesh.box(0.03, 0.16, width * 0.8, {at: [rearX - 0.09, guardY, 0]});
    for (const z of [hz * 0.55, -hz * 0.55]) {
      mesh.beam([rearX - 0.08, guardY, z], [rearX + 0.25, frameY - 0.06, z], 0.06);
    }
    // 후미등 — 가드 양 끝 위.
    mesh.material('signal');
    for (const z of [width * 0.34, -width * 0.34]) {
      mesh.box(0.02, 0.08, 0.2, {at: [rearX - 0.095, guardY + 0.13, z]});
    }

    // ── 바퀴 ──────────────────────────────────────────────
    // 앞 1축 + 뒤 2축(탠덤). 긴 차체일수록 뒤가 무겁다는 것이 보여야 한다.
    for (const x of [frontAxle, ...rearAxles]) {
      for (const z of [axleZ, -axleZ]) {
        wheel(mesh, [x, wheelR, z], wheelR, 0.28, 14);
      }
    }

    return mesh.finish();
  },
};

export default boxTruck;
