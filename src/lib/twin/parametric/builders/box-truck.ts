import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {PATROL_PARAMS, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 박스 트럭(윙바디 실루엣).
 *
 * 진행 방향 +X — 캡이 앞, 적재함이 뒤, 후문이 −X 끝이다. 이 에셋의 쓸모는
 * 도크 접안 검토라, 뒷문 개도를 파라미터로 연다. 문이 열리면 셔터가 위로
 * 말려 올라가 개구부가 드러나고, 그 개구부 높이가 도크 레벨러 검토의 기준선이다.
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
    const cabLen = Math.min(2.2, length * 0.3);
    const cabTop = Math.min(height * 0.78, frameY + 1.8);
    const boxFront = hx - cabLen;
    const boxLen = length - cabLen;

    const mesh = new MeshBuilder();

    // 섀시 레일 — 적재함과 바퀴 사이의 빈틈을 채워 차체가 떠 보이지 않게 한다.
    mesh.material('frame');
    for (const z of [hz * 0.55, -hz * 0.55]) {
      mesh.box(length * 0.96, 0.16, 0.12, {at: [0, frameY - 0.08, z]});
    }

    // 캡 — 앞유리와 그릴을 따로 둔다. 한 덩어리 상자로 두면 앞뒤가 구별되지 않는다.
    mesh.material('accent');
    mesh.box(cabLen, cabTop - frameY, width * 0.98, {
      at: [hx - cabLen / 2, (frameY + cabTop) / 2, 0],
    });
    mesh.material('glass');
    mesh.box(0.06, (cabTop - frameY) * 0.42, width * 0.86, {
      at: [hx - 0.03, cabTop - (cabTop - frameY) * 0.26, 0],
    });
    for (const z of [hz * 0.96, -hz * 0.96]) {
      mesh.box(cabLen * 0.5, (cabTop - frameY) * 0.34, 0.05, {
        at: [hx - cabLen * 0.42, cabTop - (cabTop - frameY) * 0.3, z],
      });
    }
    mesh.material('metal');
    mesh.box(0.1, (cabTop - frameY) * 0.3, width * 0.8, {
      at: [hx + 0.03, frameY + (cabTop - frameY) * 0.28, 0],
    });
    // 범퍼.
    mesh.material('frame');
    mesh.box(0.14, 0.24, width * 0.94, {at: [hx + 0.07, frameY - 0.02, 0]});

    // 적재함 — 상판이 캡보다 높은 것이 박스 트럭의 실루엣이다. 리브가 바깥으로
    // 튀어나오므로 함체를 그만큼 안으로 들여, 전폭이 도로 규격을 넘지 않는다.
    const ribT = 0.025;
    const boxW = width - ribT * 2;
    mesh.material('accent');
    mesh.box(boxLen, height - frameY, boxW, {
      at: [boxFront - boxLen / 2, (frameY + height) / 2, 0],
    });
    // 측면 리브. 얇은 세로 띠가 있어야 알루미늄 패널로 읽힌다.
    mesh.material('metal');
    const ribs = Math.max(3, Math.round(boxLen / 1.1));
    for (let i = 0; i < ribs; i++) {
      const x = boxFront - 0.3 - (i * (boxLen - 0.6)) / (ribs - 1);
      for (const z of [boxW / 2 + ribT / 2, -(boxW / 2 + ribT / 2)]) {
        mesh.box(0.05, (height - frameY) * 0.9, ribT, {
          at: [x, (frameY + height) / 2, z],
        });
      }
    }

    // 후문 — 열리면 셔터가 말려 올라가고 개구부가 드러난다. 닫힌 상태를 기본으로
    // 두는 이유는 주행 중인 트럭이 씬의 기본값이기 때문이다.
    const rearX = -hx;
    const openH = (height - frameY) * 0.9;
    const curtainH = openH * (1 - doorOpen);
    mesh.material('metal');
    if (curtainH > 0.02) {
      mesh.box(0.05, curtainH, width * 0.92, {
        at: [rearX - 0.02, frameY + openH - curtainH / 2, 0],
      });
    }
    // 말린 배럴 — 열린 만큼 굵어진다. 개구부 헤더 **안쪽**에 둔다: 지붕 위로
    // 얹으면 전고가 개도에 따라 들쭉날쭉해져, 도크 셸터 높이 검토가 무너진다.
    if (doorOpen > 0.02) {
      const barrelR = 0.06 + 0.1 * doorOpen;
      mesh.cylinder(barrelR, barrelR, width * 0.9, {
        at: [rearX + barrelR * 1.2, frameY + openH - barrelR * 0.5, 0],
        rotation: {x: Math.PI / 2},
        segments: 12,
      });
    }
    // 문틀과 후미 표시.
    mesh.material('frame');
    for (const z of [hz - 0.05, -(hz - 0.05)]) {
      mesh.box(0.08, height - frameY, 0.1, {
        at: [rearX - 0.02, (frameY + height) / 2, z],
      });
    }
    // 후부 안전판. 셔터가 지나는 평면(rearX − 0.02)에서 확실히 물러난 자리에
    // 둔다 — 겹치면 문이 닫힐 때 두 면이 같은 높이에서 깜빡인다.
    mesh.material('warning');
    mesh.box(0.03, 0.18, width * 0.8, {at: [rearX - 0.09, frameY - 0.02, 0]});

    // 바퀴 — 앞 1축 + 뒤 2축(탠덤). 긴 차체일수록 뒤가 무겁다는 것이 보여야 한다.
    const axleZ = hz - 0.16;
    const axles = [hx - cabLen * 0.55, -hx + boxLen * 0.28, -hx + boxLen * 0.28 - 1.3];
    mesh.material('rubber');
    for (const x of axles) {
      for (const z of [axleZ, -axleZ]) {
        mesh.cylinder(wheelR, wheelR, 0.28, {
          at: [x, wheelR, z],
          rotation: {x: Math.PI / 2},
          segments: 16,
        });
      }
    }
    mesh.material('metal');
    for (const x of axles) {
      for (const z of [axleZ, -axleZ]) {
        mesh.cylinder(wheelR * 0.42, wheelR * 0.42, 0.3, {
          at: [x, wheelR, z],
          rotation: {x: Math.PI / 2},
          segments: 10,
        });
      }
    }

    return mesh.finish();
  },
};

export default boxTruck;
