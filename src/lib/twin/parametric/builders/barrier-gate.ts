import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

const RAD = Math.PI / 180;

/**
 * 차량 차단기.
 *
 * 붐이 서면 열린 것, 누우면 닫힌 것이다. 각도를 `joint` 로 선언하는 것이
 * 자연스러운 몇 안 되는 비로봇 설비다 — 실물 제어도 "올려/내려"이고, 뷰어의
 * 관절 채널이 그대로 그 뜻이 된다.
 *
 * 붐이 누웠을 때 바닥과 부딪히지 않도록 힌지를 붐 두께의 절반 위에 둔다.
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
    const hingeY = bodyH * 0.82;

    const mesh = new MeshBuilder();

    // 본체 함체와 기초.
    mesh.material('frame');
    mesh.box(bodyW * 1.4, 0.06, bodyD * 1.5, {at: [0, 0.03, 0]});
    mesh.material('accent');
    mesh.box(bodyW, bodyH, bodyD, {at: [0, 0.06 + bodyH / 2, 0]});
    // 점검 도어와 표시등.
    mesh.material('metal');
    mesh.box(bodyW * 0.8, bodyH * 0.6, 0.02, {
      at: [0, 0.06 + bodyH * 0.45, bodyD / 2 + 0.01],
    });
    mesh.material('warning');
    mesh.cylinder(0.045, 0.045, 0.08, {
      at: [0, 0.06 + bodyH + 0.04, 0],
      segments: 10,
    });

    // 붐 — 힌지에서 +X 로 뻗고 angle 만큼 들린다. 회전 중심이 붐 뿌리에 오도록
    // 중점을 각도에 따라 옮긴다.
    const cx = Math.cos(angle) * (boomLength / 2);
    const cy = hingeY + Math.sin(angle) * (boomLength / 2);
    mesh.material('accent');
    mesh.box(boomLength, boomT, boomT * 1.3, {
      at: [bodyW * 0.4 + cx, cy, 0],
      rotation: {z: angle},
    });

    // 붐 줄무늬 — 빨강·흰색 교대. 차단기를 알아보는 표식이고, 각도가 바뀌어도
    // 줄무늬가 붐을 따라가야 한 몸으로 보인다.
    mesh.material('warning');
    const stripes = Math.max(3, Math.round(boomLength / 0.5));
    for (let i = 0; i < stripes; i += 2) {
      const t = (i + 0.5) / stripes;
      mesh.box(boomLength / stripes, boomT + 0.012, boomT * 1.3 + 0.012, {
        at: [
          bodyW * 0.4 + Math.cos(angle) * boomLength * t,
          hingeY + Math.sin(angle) * boomLength * t,
          0,
        ],
        rotation: {z: angle},
      });
    }

    // 스커트(하부 격자) — 닫혔을 때 사람이 밑으로 지나가지 못하게 막는다.
    // 붐과 함께 돌아야 하므로 같은 각도를 준다.
    mesh.material('metal');
    for (let i = 1; i <= 3; i++) {
      const t = i / 4;
      const px = bodyW * 0.4 + Math.cos(angle) * boomLength * t;
      const py = hingeY + Math.sin(angle) * boomLength * t;
      // 붐에 수직인 방향(로컬 −Y)으로 내려 단다.
      const dropX = Math.sin(angle) * 0.22;
      const dropY = -Math.cos(angle) * 0.22;
      mesh.box(0.03, 0.44, 0.03, {
        at: [px + dropX / 2, py + dropY / 2, 0],
        rotation: {z: angle},
      });
    }

    // 붐 끝 받침 — 닫혔을 때 붐 끝이 얹히는 자리.
    mesh.material('frame');
    mesh.box(0.12, 0.1, 0.16, {
      at: [bodyW * 0.4 + boomLength * 0.98, 0.05, 0],
    });

    return mesh.finish();
  },
};

export default barrierGate;
