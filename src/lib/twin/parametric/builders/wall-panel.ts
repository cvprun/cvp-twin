import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 공장 외벽 한 장. 리본창과 출입구를 옵션으로 낸다. 콘크리트 걸레벽 위에 도장 샌드위치 패널이 서고, 골판 리브 ·
 * 지게차 범퍼 띠 · 처마의 브랜드색 띠 · 파라펫 캡이 붙는다.
 *
 * 개구부를 구멍으로 파지 않고 창대·인방·문설주 상자로 둘러 만든다. 벽을 가로 띠로
 * 쌓아 두면 창 높이가 바뀌어도 띠의 경계 y 만 움직이면 되고, 개구부 주변 부재가
 * 그대로 따라와 어떤 파라미터 조합에서도 벽이 찢어지지 않는다.
 */
const wallPanel: ParametricBuilder = {
  id: 'wall-panel',
  nameKey: 'wallPanel',
  category: 'infrastructure',
  tags: ['wall', 'shell', 'partition', 'building'],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 6,
      min: 0.5,
      max: 30,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 4,
      min: 1,
      max: 12,
      step: 0.1,
      unit: 'm',
    },
    thickness: {
      kind: 'number',
      labelKey: 'thickness',
      default: 0.2,
      min: 0.05,
      max: 0.6,
      step: 0.01,
      unit: 'm',
    },
    window: {kind: 'boolean', labelKey: 'window', default: true},
    door: {kind: 'boolean', labelKey: 'door', default: false},
  },
  build(params: ParamValues) {
    const length = num(params.length, 6);
    const height = num(params.height, 4);
    const thickness = num(params.thickness, 0.2);
    const wantWindow = bool(params.window, true);
    const wantDoor = bool(params.door, false);

    const mesh = new MeshBuilder();
    const halfLength = length / 2;

    // 개구부 치수를 벽 크기에 가둔다. 문이 벽보다 커지면 옆에 남는 벽 조각의 폭이
    // 음수가 되고, 그러면 상자가 뒤집혀 안쪽이 보인다.
    const doorWidth = Math.min(1.1, length * 0.45);
    const doorTop = Math.min(2.1, height - 0.3);
    const door = wantDoor && doorWidth > 0.3 && doorTop > 0.5;

    const pier = Math.min(0.45, length * 0.14);
    // 창대는 문 상인방보다 반드시 위다. 둘이 겹치면 하나의 띠에 개구부 두 개를
    // 뚫어야 해서 띠 분할 규칙이 무너진다.
    const sillY = Math.max(height * 0.45, door ? doorTop + 0.25 : 0);
    const headY = height - Math.max(0.3, height * 0.1);
    const windowSpan = length - pier * 2;
    const window = wantWindow && headY - sillY > 0.2 && windowSpan > 0.4;

    const solidSpans: [number, number][] = [[-halfLength, halfLength]];
    const doorSpans: [number, number][] = door
      ? [
          [-halfLength, -doorWidth / 2],
          [doorWidth / 2, halfLength],
        ]
      : solidSpans;

    const band = (y0: number, y1: number, spans: readonly [number, number][]) => {
      if (y1 - y0 < 0.005) {
        return;
      }
      for (const [x0, x1] of spans) {
        if (x1 - x0 < 0.005) {
          continue;
        }
        mesh.box(x1 - x0, y1 - y0, thickness, {
          at: [(x0 + x1) / 2, (y0 + y1) / 2, 0],
        });
      }
    };

    // 벽체. 밝은 회색으로 도장한 샌드위치 패널이다(공장동 셸과 같은 칠).
    mesh.material('housing');
    // 벽 띠는 파라펫 캡 밑에서 멈춘다. 캡 윗면과 벽 윗면이 같은 높이면 두 면이 깊이값을 다툰다.
    const capY = height - 0.12;
    const solidTop = window ? sillY : capY;
    if (door) {
      band(0, doorTop, doorSpans);
      band(doorTop, solidTop, solidSpans);
    } else {
      band(0, solidTop, solidSpans);
    }
    if (window) {
      band(sillY, headY, [
        [-halfLength, -halfLength + pier],
        [halfLength - pier, halfLength],
      ]);
      band(headY, capY, solidSpans);
    }

    if (window) {
      mesh.material('glass');
      mesh.box(windowSpan, headY - sillY, thickness * 0.4, {
        at: [0, (sillY + headY) / 2, 0],
      });

      // 창틀 — 창대 · 인방 · 양옆 문설주를 벽면보다 두껍게 내민다. 실제로도 물끊기 때문에 돌출하지만,
      // 여기서는 유리 끝단을 물어 같은 평면이 겹치는 것을 막는 역할이 크다.
      mesh.material('metal');
      mesh.box(windowSpan + 0.12, 0.08, thickness + 0.08, {at: [0, sillY - 0.03, 0]});
      mesh.box(windowSpan + 0.12, 0.1, thickness + 0.06, {at: [0, headY + 0.04, 0]});
      for (const sx of [-1, 1]) {
        mesh.box(0.06, headY - sillY, thickness + 0.04, {
          at: [sx * (windowSpan / 2 + 0.01), (sillY + headY) / 2, 0],
        });
      }

      // 멀리언과 가운데 가로살. 유리 한 장으로 두면 창이 얼마나 큰지 읽히지 않아 벽 전체의 축척이
      // 사라진다.
      const mullions = Math.min(10, Math.max(0, Math.round(windowSpan / 1.6) - 1));
      for (let i = 1; i <= mullions; i++) {
        const x = -windowSpan / 2 + (windowSpan * i) / (mullions + 1);
        mesh.box(0.06, headY - sillY, thickness + 0.02, {
          at: [x, (sillY + headY) / 2, 0],
        });
      }
      if (headY - sillY > 1.2) {
        mesh.box(windowSpan, 0.04, thickness + 0.02, {
          at: [0, sillY + (headY - sillY) * 0.62, 0],
        });
      }
    }

    // 걸레벽 — 바닥에 닿는 콘크리트 턱. 패널이 바닥 슬래브에 직접 박히지 않고 기초 위에 선다.
    const plinth = Math.min(0.3, height * 0.08);
    mesh.material('concrete');
    for (const [x0, x1] of door ? doorSpans : solidSpans) {
      if (x1 - x0 > 0.01) {
        mesh.box(x1 - x0, plinth, thickness + 0.04, {
          at: [(x0 + x1) / 2, plinth / 2, 0],
        });
      }
    }

    if (door) {
      mesh.material('steel');
      const jamb = 0.06;
      for (const sx of [-1, 1]) {
        mesh.box(jamb, doorTop, thickness + 0.04, {
          at: [sx * (doorWidth / 2 + jamb / 2), doorTop / 2, 0],
        });
      }
      mesh.box(doorWidth + jamb * 2, jamb, thickness + 0.04, {
        at: [0, doorTop + jamb / 2, 0],
      });
      mesh.material('metal');
      mesh.box(doorWidth + 0.1, 0.012, thickness + 0.06, {at: [0, 0.006, 0]});
      // 문짝 — 벽 두께 가운데에 닫혀 있는 강철문. 비워 두면 출입구가 아니라 뚫린 구멍으로 읽힌다.
      const leafH = doorTop - 0.02;
      mesh.material('accent');
      mesh.box(doorWidth - 0.02, leafH - 0.012, 0.05, {
        at: [0, 0.012 + (leafH - 0.012) / 2, 0],
      });
      // 손잡이 — 양면. 문이 어느 쪽으로 열리는지 읽히게 바깥쪽 끝에 둔다.
      mesh.material('chrome');
      for (const sz of [1, -1]) {
        mesh.box(0.14, 0.025, 0.03, {
          at: [doorWidth / 2 - 0.16, Math.min(1.05, leafH * 0.5), sz * 0.04],
        });
      }
    }

    // 지게차 범퍼 도색. 벽 하단에 두르는 것이 현장 관례라 벽만 있어도 통로처럼 읽힌다.
    mesh.material('warning');
    for (const [x0, x1] of door ? doorSpans : solidSpans) {
      if (x1 - x0 > 0.01) {
        mesh.box(x1 - x0, 0.12, thickness + 0.05, {
          at: [(x0 + x1) / 2, Math.max(0.07, plinth * 0.6), 0],
        });
      }
    }

    // 외장 리브 — 골판의 솟은 줄. 같은 칠이라 빛의 결로만 읽힌다. 길이에 비례하되 개수를 묶어 둔다 — 30 m
    // 벽에서 리브만으로 정점이 벽체보다 많아지면 안 된다.
    mesh.material('housing');
    const ribBottom = plinth + 0.02;
    const ribTop = window ? sillY - 0.08 : height - 0.36;
    const ribCount = Math.min(24, Math.max(2, Math.round(length / 0.9)));
    if (ribTop - ribBottom > 0.15) {
      for (let i = 1; i < ribCount; i++) {
        const x = -halfLength + (length * i) / ribCount;
        if (door && Math.abs(x) < doorWidth / 2 + 0.14) {
          continue;
        }
        for (const z of [thickness / 2 + 0.012, -thickness / 2 - 0.012]) {
          mesh.box(0.06, ribTop - ribBottom, 0.024, {
            at: [x, (ribBottom + ribTop) / 2, z],
          });
        }
      }
    }

    // 처마 띠 — 파라펫 캡 밑을 두르는 브랜드색 띠. 공장동 셸과 같은 자리 · 같은 색이다.
    const fascia = Math.min(0.24, (height - headY) * 0.6);
    if (fascia > 0.05) {
      mesh.material('accent');
      mesh.box(length, fascia, thickness + 0.012, {
        at: [0, height - 0.12 - fascia / 2, 0],
      });
    }

    // 파라펫 캡.
    mesh.material('metal');
    mesh.box(length + 0.06, 0.12, thickness + 0.08, {at: [0, height - 0.06, 0]});

    return mesh.finish();
  },
};

export default wallPanel;
