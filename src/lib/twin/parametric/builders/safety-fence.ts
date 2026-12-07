import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 기계 방호 펜스(메시 가드) 한 구간 — 노란 각관 기둥과 발판, 각관 틀에 용접 철망을 끼운 패널.
 *
 * 철망을 실제 눈금(20 × 100 mm)으로 짜면 칸 하나에 선이 수백 개라 정점 예산이 이 에셋 하나로 끝난다.
 * 펜스는 셀 둘레로 수십 구간 이어 놓이는 물건이라 더 아껴야 한다. 그래서 선을 성기게(세로 10 cm ·
 * 가로 25 cm) 두고, 단면도 상자 대신 삼각 기둥(정점 24개)으로 그린다 — 필요한 것은 "건너편이 비쳐 보이는
 * 철망" 이라는 인상이지 눈금의 개수가 아니다. 판 한 장으로 막으면 철망이 아니라 칸막이 벽으로 읽힌다.
 */
const safetyFence: ParametricBuilder = {
  id: 'safety-fence',
  nameKey: 'safetyFence',
  category: 'infrastructure',
  tags: ['fence', 'safety', 'guard', 'cell'],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 4,
      min: 0.5,
      max: 30,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 2,
      min: 0.5,
      max: 3,
      step: 0.1,
      unit: 'm',
    },
    postSpacing: {
      kind: 'number',
      labelKey: 'postSpacing',
      default: 2,
      min: 0.5,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    gate: {kind: 'boolean', labelKey: 'gate', default: false},
  },
  build(params: ParamValues) {
    const length = num(params.length, 4);
    const height = num(params.height, 2);
    const spacing = num(params.postSpacing, 2);
    const gate = bool(params.gate, false);

    const mesh = new MeshBuilder();
    const post = 0.06;
    const plate = 0.14;
    const tube = 0.025;
    // 패널을 바닥에 붙이지 않는 이유는 청소·배선 때문이다. 실제로 다 띄워 놓는다.
    const panelBottom = 0.12;
    const panelTop = height - 0.07;

    // 길이 30 m 에 간격 0.5 m 면 칸이 60개가 되어 정점이 폭발한다. 칸 수를 먼저
    // 묶고 폭을 다시 나누면 상한을 지키면서 파라미터를 통째로 무시하지도 않는다.
    const bays = Math.min(16, Math.max(1, Math.round(length / Math.max(spacing, 0.5))));
    const bayWidth = length / bays;
    const gateBay = gate ? bays - 1 : -1;

    // 철망 선 하나. 삼각 단면을 압출해 상자보다 정점을 ⅓ 아낀다.
    const wire = 0.007;
    const wireProfile: [number, number][] = [
      [-wire / 2, -wire / 2],
      [wire / 2, -wire / 2],
      [0, wire / 2],
    ];
    const verticalWire = (x: number, y0: number, y1: number, z: number) =>
      mesh.extrude(wireProfile, y1 - y0, {
        at: [x, (y0 + y1) / 2, z],
        rotation: {x: Math.PI / 2},
      });
    const horizontalWire = (x0: number, x1: number, y: number, z: number) =>
      mesh.extrude(wireProfile, x1 - x0, {
        at: [(x0 + x1) / 2, y, z],
        rotation: {y: Math.PI / 2},
      });

    /**
     * 각관 틀과 철망. 세로선과 가로선을 앞뒤 두 겹으로 갈라 놓는다 — 용접 철망이 실제로 그렇게 겹쳐 있고,
     * 같은 평면에 두면 교차점이 z-fighting 으로 지글거린다. 칸이 넓으면 가운데에 가로 보강대를 하나 더 둔다.
     */
    const panel = (cx: number, w: number, y0: number, y1: number, z: number) => {
      const h = y1 - y0;
      if (w <= tube * 3 || h <= tube * 3) {
        return;
      }
      const cy = (y0 + y1) / 2;
      mesh.material('steel');
      for (const y of [y0 + tube / 2, y1 - tube / 2]) {
        mesh.box(w, tube, tube, {at: [cx, y, z]});
      }
      for (const x of [cx - w / 2 + tube / 2, cx + w / 2 - tube / 2]) {
        mesh.box(tube, h - tube * 2, tube, {at: [x, cy, z]});
      }
      const stiffener = h > 1.2;
      if (stiffener) {
        mesh.box(w - tube * 2, 0.02, 0.018, {at: [cx, cy, z]});
      }

      const left = cx - w / 2 + tube;
      const right = cx + w / 2 - tube;
      const bottom = y0 + tube;
      const top = y1 - tube;
      const verticals = Math.min(28, Math.max(2, Math.round((right - left) / 0.1) - 1));
      for (let i = 1; i <= verticals; i++) {
        verticalWire(
          left + ((right - left) * i) / (verticals + 1),
          bottom,
          top,
          z + 0.004
        );
      }
      const horizontals = Math.min(
        10,
        Math.max(1, Math.round((top - bottom) / 0.25) - 1)
      );
      for (let i = 1; i <= horizontals; i++) {
        const y = bottom + ((top - bottom) * i) / (horizontals + 1);
        if (stiffener && Math.abs(y - cy) < 0.04) {
          continue;
        }
        horizontalWire(left, right, y, z - 0.004);
      }
    };

    // 기둥. 이웃한 두 칸이 한 기둥을 공유하므로 bays + 1 개다. 발판은 앵커 두 개로 바닥에 박는다 —
    // 발판이 없으면 펜스가 바닥에 꽂힌 말뚝처럼 보인다.
    for (let i = 0; i <= bays; i++) {
      const x = -length / 2 + i * bayWidth;
      mesh.material('metal');
      mesh.box(plate, 0.012, plate, {at: [x, 0.006, 0]});
      for (const s of [-1, 1]) {
        mesh.box(0.022, 0.014, 0.022, {
          at: [x + s * 0.045, 0.019, -s * 0.045],
          rotation: {y: Math.PI / 4},
        });
      }
      mesh.material('warning');
      mesh.box(post, height - 0.02, post, {at: [x, 0.012 + (height - 0.02) / 2, 0]});
      mesh.box(post + 0.006, 0.008, post + 0.006, {
        at: [x, height - 0.004, 0],
        material: 'rubber',
      });
      // 패널 틀을 기둥에 무는 클램프. 이게 있어야 세워 둔 판이 아니라 조립식 가드로 읽힌다.
      mesh.material('metal');
      for (const y of [panelBottom + 0.12, panelTop - 0.12]) {
        mesh.box(post + 0.05, 0.05, post + 0.012, {at: [x, y, 0]});
      }
    }

    for (let bay = 0; bay < bays; bay++) {
      const cx = -length / 2 + bay * bayWidth + bayWidth / 2;
      // 기둥 면과 패널 틀 사이에 5 mm 틈을 둔다. 맞닿게 두면 두 덩어리가 한 판으로 뭉개진다.
      const inner = bayWidth - post - 0.01;

      if (bay !== gateBay) {
        panel(cx, inner, panelBottom, panelTop, 0);
        continue;
      }

      // 게이트는 문틀보다 앞으로 나온 별개의 문짝으로 그린다. 같은 평면에 두면
      // 실루엣만 보고 어느 칸이 열리는 칸인지 알 수 없다.
      const leafZ = 0.05;
      const leafW = inner - 0.03;
      const handleY = panelBottom + (panelTop - panelBottom) * 0.45;
      panel(cx, leafW, panelBottom, panelTop, leafZ);

      // 경첩 — 기둥에서 문짝까지 건너간다.
      const hingeX = cx - bayWidth / 2 + post / 2 + 0.012;
      for (const y of [panelBottom + 0.18, panelTop - 0.18]) {
        mesh.box(0.05, 0.03, leafZ, {
          at: [hingeX + 0.012, y, leafZ / 2],
          material: 'metal',
        });
        mesh.cylinder(0.014, 0.014, 0.1, {
          at: [hingeX, y, leafZ],
          segments: 8,
          material: 'chrome',
        });
      }

      // 손잡이와 인터록 스위치. 안전 게이트는 인터록이 붙어 있어야 "열면 셀이
      // 정지하는 문"으로 읽힌다.
      const handleX = cx + leafW / 2 - 0.05;
      mesh.material('metal');
      for (const y of [handleY - 0.1, handleY + 0.1]) {
        mesh.box(0.025, 0.025, 0.065, {at: [handleX, y, leafZ + 0.045]});
      }
      mesh.box(0.032, 0.26, 0.032, {
        at: [handleX, handleY, leafZ + 0.075],
        material: 'rubber',
      });
      const lockX = cx + bayWidth / 2;
      const lockY = Math.min(panelTop - 0.12, handleY + 0.3);
      mesh.box(0.055, 0.14, 0.045, {
        at: [lockX, lockY, post / 2 + 0.024],
        material: 'housing',
      });
      mesh.box(0.008, 0.012, 0.012, {
        at: [lockX, lockY + 0.045, post / 2 + 0.0505],
        material: 'led',
      });
      mesh.box(0.05, 0.03, 0.04, {
        at: [lockX - 0.04, lockY - 0.03, leafZ + 0.012],
        material: 'metal',
      });
    }

    return mesh.finish();
  },
};

export default safetyFence;
