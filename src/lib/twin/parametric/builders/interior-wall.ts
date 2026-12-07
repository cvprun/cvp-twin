import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num, pick} from '@/lib/twin/parametric/builders/shared';

const OPENINGS = ['none', 'door', 'doubleDoor', 'window', 'passage'] as const;
const FINISHES = ['painted', 'glass', 'panel'] as const;

/**
 * 실내 칸막이 한 구간. 도면의 벽 하나가 이 노드 하나다.
 *
 * `wall-panel`(공장 외벽)과 나눈 이유는 셋이다. 외벽은 리브·파라펫·지게차 범퍼가
 * 붙은 샌드위치 패널이고, 창을 리본창으로 길게 두른다 — 사무실 칸막이에 그것들이
 * 붙으면 실내가 창고처럼 보인다. 그리고 **개구부의 위치를 지정할 수 있어야** 한다:
 * 도면에서 문은 벽 가운데가 아니라 정해진 자리에 있고, 그 자리가 동선을 만든다.
 *
 * 개구부를 구멍으로 파지 않는 것은 `wall-panel` 과 같다 — 벽을 가로 띠로 쌓고
 * 개구부 좌우에 벽 조각을 남기면, 어떤 파라미터 조합에서도 벽이 찢어지지 않는다.
 *
 * 원점은 **중점·바닥**이고 길이는 로컬 +X 다. DXF 임포터와 그리기 도구가 벽 중심선의
 * 중점을 노드 위치로, 방위각을 `rotation.y` 로 그대로 쓴다.
 */
const interiorWall: ParametricBuilder = {
  id: 'interior-wall',
  nameKey: 'interiorWall',
  category: 'infrastructure',
  tags: ['wall', 'partition', 'interior', 'room', 'door', 'window'],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 4,
      min: 0.1,
      max: 60,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 3,
      min: 2,
      max: 12,
      step: 0.1,
      unit: 'm',
    },
    thickness: {
      kind: 'number',
      labelKey: 'thickness',
      default: 0.15,
      min: 0.05,
      max: 0.6,
      step: 0.01,
      unit: 'm',
    },
    opening: {kind: 'enum', labelKey: 'opening', default: 'none', options: OPENINGS},
    openingOffset: {
      kind: 'number',
      labelKey: 'openingOffset',
      default: 1.5,
      min: 0,
      max: 60,
      step: 0.05,
      unit: 'm',
    },
    openingWidth: {
      kind: 'number',
      labelKey: 'openingWidth',
      default: 0.9,
      min: 0.5,
      max: 6,
      step: 0.05,
      unit: 'm',
    },
    openingHeight: {
      kind: 'number',
      labelKey: 'openingHeight',
      default: 2.1,
      min: 0.5,
      max: 6,
      step: 0.05,
      unit: 'm',
    },
    sillHeight: {
      kind: 'number',
      labelKey: 'sillHeight',
      default: 0.9,
      min: 0,
      max: 3,
      step: 0.05,
      unit: 'm',
    },
    finish: {kind: 'enum', labelKey: 'finish', default: 'painted', options: FINISHES},
  },
  build(params: ParamValues) {
    const length = num(params.length, 4);
    const height = num(params.height, 3);
    const thickness = num(params.thickness, 0.15);
    const opening = pick(params.opening, OPENINGS, 'none');
    const finish = pick(params.finish, FINISHES, 'painted');

    const mesh = new MeshBuilder();
    const half = length / 2;

    // 개구부 치수를 벽 안에 가둔다. 벽보다 큰 문이 들어오면 옆에 남는 벽 조각의
    // 폭이 음수가 되고, 그러면 상자가 뒤집혀 안쪽이 보인다.
    const wantWidth = num(params.openingWidth, opening === 'doubleDoor' ? 1.8 : 0.9);
    const openWidth = Math.min(wantWidth, Math.max(0, length - 0.1));
    const wantHeight = num(params.openingHeight, opening === 'window' ? 1.2 : 2.1);
    const openHeight = Math.min(wantHeight, Math.max(0, height - 0.1));

    // 개구부가 벽 밖으로 밀려나지 않게 중심을 좌우 여유 안으로 되돌린다. 사용자가
    // 슬라이더를 끝까지 밀어도 벽이 성립해야 한다.
    const margin = openWidth / 2 + 0.05;
    const center = Math.min(
      Math.max(num(params.openingOffset, 1.5), margin),
      Math.max(margin, length - margin)
    );
    // 원점이 중점이므로 도면 좌표(왼쪽 끝 기준)를 로컬 x 로 옮긴다.
    const openX = center - half;

    const has = opening !== 'none' && openWidth > 0.2 && openHeight > 0.2;
    const isWindow = opening === 'window';
    // 창대는 인방보다 아래여야 한다. 위로 넘어가면 띠 분할 규칙이 무너진다.
    const sill = isWindow
      ? Math.min(num(params.sillHeight, 0.9), Math.max(0, height - openHeight - 0.05))
      : 0;
    const head = sill + openHeight;

    // 도장 마감은 밝은 회색 칠(경량 칸막이), 패널 마감은 짙은 슬레이트 판이다.
    const wallMaterial = finish === 'panel' ? 'frame' : 'housing';

    /** `spans` 구간에만 y0..y1 띠를 세운다. */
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

    const full: [number, number][] = [[-half, half]];
    const sides: [number, number][] = has
      ? [
          [-half, openX - openWidth / 2],
          [openX + openWidth / 2, half],
        ]
      : full;

    // 유리 마감은 상부를 통유리로 바꾼다(회의실 파티션). 개구부가 있으면 그 위쪽만 유리다. 벽 띠를 유리 아래에서
    // 멈춰야 유리가 벽 속에 묻히지 않는다.
    const glassBottom = Math.max(has ? head + 0.1 : 0.9, 0.9);
    const glassTop = height - 0.05;
    const glazed = finish === 'glass' && glassTop - glassBottom > 0.25;
    // 맨 위 3 cm 는 마감대가 덮는다. 벽 윗면과 마감대 윗면이 같은 높이면 깊이값을 다툰다.
    const solidTop = glazed ? glassBottom : height - 0.03;

    mesh.material(wallMaterial);
    if (!has) {
      band(0, solidTop, full);
    } else if (isWindow) {
      band(0, sill, full); // 창대 아래는 벽이 이어진다
      band(sill, head, sides);
      band(head, solidTop, full);
    } else {
      band(0, head, sides); // 문·통로는 바닥까지 뚫린다
      band(head, solidTop, full);
    }

    if (has && isWindow) {
      mesh.material('glass');
      mesh.box(openWidth, openHeight, thickness * 0.4, {
        at: [openX, (sill + head) / 2, 0],
      });

      // 창틀 — 창대 · 인방 · 양옆 문설주를 벽면보다 두껍게 내민다. 유리 끝단을 물어 같은 평면이 겹치는
      // 것(z-fighting)을 막는 역할이 크다.
      mesh.material('metal');
      mesh.box(openWidth + 0.1, 0.06, thickness + 0.06, {at: [openX, sill - 0.03, 0]});
      mesh.box(openWidth + 0.1, 0.06, thickness + 0.04, {at: [openX, head + 0.03, 0]});
      for (const side of [-1, 1]) {
        mesh.box(0.05, openHeight, thickness + 0.04, {
          at: [openX + side * (openWidth / 2 + 0.015), (sill + head) / 2, 0],
        });
      }

      // 멀리언. 유리 한 장으로 두면 창이 얼마나 큰지 읽히지 않아 축척이 사라진다.
      const mullions = Math.min(6, Math.max(0, Math.round(openWidth / 1.2) - 1));
      for (let i = 1; i <= mullions; i++) {
        const x = openX - openWidth / 2 + (openWidth * i) / (mullions + 1);
        mesh.box(0.04, openHeight, thickness + 0.02, {
          at: [x, (sill + head) / 2, 0],
        });
      }
    }

    if (has && (opening === 'door' || opening === 'doubleDoor')) {
      // 문설주·인방. 'passage' 는 프레임 없이 뚫린 통로다.
      mesh.material('frame');
      const jamb = 0.05;
      for (const side of [-1, 1]) {
        mesh.box(jamb, head, thickness + 0.03, {
          at: [openX + side * (openWidth / 2 + jamb / 2 - 0.01), head / 2, 0],
        });
      }
      mesh.box(openWidth + jamb * 2, jamb, thickness + 0.03, {
        at: [openX, head + jamb / 2, 0],
      });

      // 닫힌 문짝. 열림 애니메이션은 두지 않았다 — `lift`·`joint` 채널의 뜻이
      // 회전문에 맞지 않고, 문이 열리는 트윈은 아직 요구된 적이 없다.
      const leaves = opening === 'doubleDoor' ? 2 : 1;
      const leaf = (openWidth - 0.02 * (leaves + 1)) / leaves;
      const leafX = (i: number) =>
        openX - openWidth / 2 + 0.02 * (i + 1) + leaf * (i + 0.5);
      mesh.material('accent');
      for (let i = 0; i < leaves; i++) {
        mesh.box(leaf, head - 0.04, 0.04, {at: [leafX(i), (head - 0.04) / 2, 0]});
      }
      // 발판 보호판과 경첩 — 문짝 아랫단의 금속판이 실내 문을 사무실 문으로 읽게 한다.
      mesh.material('metal');
      for (let i = 0; i < leaves; i++) {
        mesh.box(leaf - 0.04, Math.min(0.2, head * 0.1), 0.046, {
          at: [leafX(i), 0.02 + Math.min(0.2, head * 0.1) / 2, 0],
        });
      }
      // 레버 손잡이 — 양면. 문이 어느 쪽으로 열리는지 읽히게 바깥쪽 끝에 둔다.
      mesh.material('chrome');
      for (let i = 0; i < leaves; i++) {
        const dir = leaves === 1 ? 1 : i === 0 ? 1 : -1;
        const edge =
          openX - openWidth / 2 + 0.02 * (i + 1) + leaf * (i + (dir > 0 ? 0.9 : 0.1));
        for (const sz of [1, -1]) {
          mesh.box(0.03, 0.08, 0.012, {
            at: [edge, Math.min(1.05, head * 0.5), sz * 0.026],
          });
          mesh.box(0.12, 0.022, 0.022, {
            at: [edge - dir * 0.05, Math.min(1.05, head * 0.5), sz * 0.04],
          });
        }
      }
    }

    // 걸레받이. 실내 벽을 실내로 읽히게 하는 가장 싼 신호다.
    mesh.material('frame');
    for (const [x0, x1] of has && !isWindow ? sides : full) {
      if (x1 - x0 > 0.01) {
        mesh.box(x1 - x0, 0.08, thickness + 0.02, {at: [(x0 + x1) / 2, 0.04, 0]});
      }
    }

    // 패널 마감의 세로 줄눈. 개구부 위는 건너뛴다.
    if (finish === 'panel') {
      mesh.material('metal');
      const joints = Math.min(24, Math.max(1, Math.round(length / 1.2)));
      for (let i = 1; i < joints; i++) {
        const x = -half + (length * i) / joints;
        if (has && Math.abs(x - openX) < openWidth / 2 + 0.06) {
          continue;
        }
        for (const z of [thickness / 2 + 0.006, -thickness / 2 - 0.006]) {
          mesh.box(0.02, height - 0.1, 0.012, {at: [x, height / 2, z]});
        }
      }
    }

    // 유리 마감의 알루미늄 틀 — 아래 · 위 가로대와 세로 멀리언이 유리를 나눈다.
    if (glazed) {
      mesh.material('glass');
      mesh.box(length - 0.1, glassTop - glassBottom, thickness * 0.35, {
        at: [0, (glassBottom + glassTop) / 2, 0],
      });
      mesh.material('metal');
      for (const y of [glassBottom, glassTop]) {
        mesh.box(length - 0.06, 0.05, thickness + 0.02, {at: [0, y, 0]});
      }
      const posts = Math.min(24, Math.max(0, Math.round(length / 1.2) - 1));
      for (let i = 1; i <= posts; i++) {
        const x = -half + (length * i) / (posts + 1);
        mesh.box(0.04, glassTop - glassBottom, thickness * 0.35 + 0.02, {
          at: [x, (glassBottom + glassTop) / 2, 0],
        });
      }
    }

    // 상부 마감대 — 칸막이 윗단을 덮는 얇은 캡. 벽이 잘린 판이 아니라 마감된 칸막이로 읽힌다.
    mesh.material('metal');
    mesh.box(length, 0.03, thickness + 0.01, {at: [0, height - 0.015, 0]});

    return mesh.finish();
  },
};

export default interiorWall;
