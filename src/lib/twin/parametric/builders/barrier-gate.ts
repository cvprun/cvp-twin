import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

const RAD = Math.PI / 180;

/**
 * 차량 차단기 — 콘크리트 기초 위의 함체, 옆구리의 구동 허브에 물린 붐, 붐 끝을 받는 포크 받침.
 *
 * 붐이 서면 열린 것, 누우면 닫힌 것이다. 각도를 `joint` 로 선언하는 것이
 * 자연스러운 몇 안 되는 비로봇 설비다 — 실물 제어도 "올려/내려"이고, 뷰어의
 * 관절 채널이 그대로 그 뜻이 된다.
 *
 * 붐이 누웠을 때 바닥과 부딪히지 않도록 힌지를 붐 두께의 절반 위에 둔다. 함체는 힌지의
 * 왼쪽(−X)으로 비켜 서서, 붐이 서도 함체를 뚫지 않고 허브 옆으로 곧게 선다.
 */
const barrierGate: ParametricBuilder = {
  id: 'barrier-gate',
  nameKey: 'barrierGate',
  category: 'infrastructure',
  tags: ['barrier', 'gate', 'boom', 'access', 'traffic'],
  anim: [{name: 'angle', kind: 'joint'}],
  params: {
    boomLength: {
      kind: 'number',
      labelKey: 'boomLength',
      default: 3.5,
      min: 1.5,
      max: 6,
      step: 0.1,
      unit: 'm',
    },
    angle: {
      kind: 'number',
      labelKey: 'angle',
      default: 0,
      min: 0,
      max: 90,
      step: 5,
      unit: 'deg',
    },
  },
  build(params: ParamValues) {
    const boomLength = num(params.boomLength, 3.5);
    // 0 = 닫힘(수평), 90 = 열림(수직).
    const angle = Math.min(90, Math.max(0, num(params.angle, 0))) * RAD;

    const bodyW = 0.34;
    const bodyD = 0.28;
    const bodyH = 1;
    const boomT = 0.09;
    const boomD = boomT * 1.3;
    const hingeY = bodyH * 0.82;
    // 힌지(구동축)의 X. 붐 뿌리가 여기 있고 각도가 바뀌어도 이 점은 움직이지 않는다.
    const pivotX = bodyW * 0.4;
    // 함체는 힌지 왼쪽으로 비켜 선다 — 오른쪽 면과 허브 사이에 축 브래킷이 들어갈 자리가 남는다.
    const caseRight = 0.09;
    const caseW = 0.3;
    const caseX = caseRight - caseW / 2;
    const caseTop = 0.06 + bodyH * 0.94;

    const mesh = new MeshBuilder();

    // 콘크리트 기초와 앵커 볼트.
    mesh.material('concrete');
    mesh.box(bodyW * 1.4, 0.06, bodyD * 1.5, {at: [0, 0.03, 0]});
    mesh.material('metal');
    for (const s of [-1, 1]) {
      mesh.box(0.026, 0.014, 0.026, {at: [caseX + s * 0.165, 0.067, s * 0.165]});
    }

    // 함체 — 모서리를 굴린 도장 판금과 그보다 조금 넓은 뚜껑. 뚜껑이 처마처럼 나와야 함체가 한 덩어리
    // 상자가 아니라 "덮개를 얹은 캐비닛" 으로 읽힌다.
    mesh.material('housing');
    mesh.bevelBox(caseW, caseTop - 0.06, bodyD, {
      at: [caseX, 0.06 + (caseTop - 0.06) / 2, 0],
      bevel: 0.018,
    });
    mesh.bevelBox(caseW + 0.024, 0.04, bodyD + 0.024, {
      at: [caseX, caseTop + 0.02, 0],
      bevel: 0.01,
      material: 'steel',
    });
    // 반사 띠 — 함체 윗단을 두르는 붉은 띠. 붐의 줄무늬와 같은 색이라 둘이 한 설비로 묶인다.
    mesh.box(caseW + 0.003, 0.05, bodyD + 0.003, {
      at: [caseX, caseTop - 0.08, 0],
      material: 'signal',
    });
    // 점검 도어(앞면)와 잠금 · 통풍 슬롯.
    const doorZ = bodyD / 2 + 0.005;
    mesh.box(caseW * 0.74, bodyH * 0.56, 0.01, {
      at: [caseX, 0.06 + bodyH * 0.38, doorZ],
    });
    mesh.box(0.022, 0.022, 0.012, {
      at: [caseX + caseW * 0.27, 0.06 + bodyH * 0.5, doorZ + 0.008],
      material: 'chrome',
    });
    mesh.material('steel');
    for (const dy of [0, 0.035]) {
      mesh.box(caseW * 0.5, 0.012, 0.012, {
        at: [caseX, 0.06 + bodyH * 0.6 + dy, doorZ + 0.006],
      });
    }

    // 경광등 — 뚜껑 위. 붐이 움직이기 전에 깜빡이는 등이다.
    mesh.lathe(
      [
        [0.05, caseTop + 0.04],
        [0.05, caseTop + 0.06],
        [0.044, caseTop + 0.105],
        [0.026, caseTop + 0.13],
        [0, bodyH + 0.14],
      ],
      {at: [caseX, 0, 0], segments: 12, crease: 50, material: 'warning'}
    );

    // 구동 허브 — 함체 옆면에서 나온 축 브래킷과 그 끝의 원통. 붐은 이 축을 돈다.
    mesh.box(pivotX - caseRight + 0.02, 0.14, 0.16, {
      at: [(caseRight + pivotX) / 2 - 0.01, hingeY, 0],
      material: 'steel',
    });
    mesh.cylinder(0.072, 0.072, boomD + 0.07, {
      at: [pivotX, hingeY, 0],
      rotation: {x: Math.PI / 2},
      segments: 16,
      material: 'steel',
    });

    // 붐 — 힌지에서 +X 로 뻗고 angle 만큼 들린다. 회전 중심이 붐 뿌리에 오도록
    // 중점을 각도에 따라 옮긴다. 붐을 따라 놓는 모든 부품은 이 `along` 으로 자리를 얻는다.
    const along = (t: number, drop = 0): [number, number, number] => [
      pivotX + Math.cos(angle) * t + Math.sin(angle) * drop,
      hingeY + Math.sin(angle) * t - Math.cos(angle) * drop,
      0,
    ];
    const tilt = {z: angle};
    mesh.box(boomLength, boomT, boomD, {
      at: along(boomLength / 2),
      rotation: tilt,
      material: 'housing',
    });
    // 붐 클램프 — 붐 뿌리를 허브에 무는 판.
    mesh.box(0.26, boomT + 0.03, boomD + 0.03, {
      at: along(0.1),
      rotation: tilt,
      material: 'steel',
    });

    // 붐 줄무늬 — 빨강·흰색 교대. 차단기를 알아보는 표식이고, 각도가 바뀌어도
    // 줄무늬가 붐을 따라가야 한 몸으로 보인다. 클램프와 끝 마개 사이에만 칠한다.
    mesh.material('signal');
    const stripes = Math.max(3, Math.round(boomLength / 0.5));
    for (let i = 1; i < stripes; i += 2) {
      const t = (i + 0.5) / stripes;
      mesh.box(boomLength / stripes, boomT + 0.006, boomD + 0.006, {
        at: along(boomLength * t),
        rotation: tilt,
      });
    }

    // 붐 아래 고무 범퍼와 끝 마개 — 차에 닿는 면은 무른 고무다.
    mesh.material('rubber');
    mesh.box(boomLength - 0.3, 0.024, boomD * 0.6, {
      at: along(0.2 + (boomLength - 0.3) / 2, boomT / 2 + 0.012),
      rotation: tilt,
    });
    mesh.box(0.04, boomT + 0.012, boomD + 0.012, {
      at: along(boomLength - 0.02),
      rotation: tilt,
    });

    // 스커트(하부 격자) — 닫혔을 때 사람이 밑으로 지나가지 못하게 막는다.
    // 붐과 함께 돌아야 하므로 같은 각도를 주고, 붐에 수직인 방향(로컬 −Y)으로 내려 단다.
    mesh.material('metal');
    const drops = Math.max(3, Math.round(boomLength / 1.1));
    const skirtFrom = boomLength * 0.18;
    const skirtTo = boomLength * 0.82;
    for (let i = 0; i < drops; i++) {
      const t = skirtFrom + ((skirtTo - skirtFrom) * i) / (drops - 1);
      mesh.box(0.022, 0.4, 0.022, {at: along(t, boomT / 2 + 0.2), rotation: tilt});
    }
    mesh.box(skirtTo - skirtFrom + 0.022, 0.022, 0.022, {
      at: along((skirtFrom + skirtTo) / 2, boomT / 2 + 0.39),
      rotation: tilt,
    });

    // 붐 끝 포크 받침 — 닫혔을 때 붐 끝이 얹히는 자리. 붐과 달리 바닥에 고정이다.
    const restX = pivotX + boomLength * 0.98;
    const restTop = hingeY - boomT / 2 - 0.024;
    mesh.material('steel');
    mesh.box(0.12, 0.012, 0.12, {at: [restX, 0.006, 0]});
    mesh.box(0.05, restTop - 0.012, 0.05, {
      at: [restX, 0.012 + (restTop - 0.012) / 2, 0],
      material: 'housing',
    });
    for (const s of [-1, 1]) {
      mesh.box(0.06, restTop * 0.12 + 0.1, 0.014, {
        at: [restX, restTop * 0.88 + 0.05, s * (boomD / 2 + 0.018)],
      });
    }
    mesh.box(0.08, 0.012, boomD + 0.05, {
      at: [restX, restTop - 0.006, 0],
      material: 'rubber',
    });

    return mesh.finish();
  },
};

export default barrierGate;
