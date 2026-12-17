import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 지붕·캐노피 — 이미 세워 둔 벽·기둥 위에 얹는 덮개.
 *
 * `factory-hall` 이 한 동을 통째로 세운다면 이쪽은 조각이다. 하역장 캐노피, 야외
 * 작업대 위 차양, 손으로 세운 벽 위에 지붕만 필요한 경우가 있고, 그때 공장동
 * 한 동을 놓아 벽을 다 지우게 하는 것은 길이 아니다.
 *
 * 실내 보정(`interior.ambient`)을 조금 낸다 — 덮개 아래는 태양이 가려 어두워지므로,
 * 지붕을 놓았는데 그 밑이 검어지면 놓지 않느니만 못하다.
 */
export const ROOF_CANOPY_ID = 'roof-canopy';

const DECK = 0.06;
const BEAM = 0.16;
const COLUMN = 0.18;
/** 덮개 하나가 반구광에 얹는 세기. 공장동 등기구보다 작다 — 옆이 트여 있다. */
const CANOPY_AMBIENT = 0.12;

const roofCanopy: ParametricBuilder = {
  id: ROOF_CANOPY_ID,
  nameKey: 'roofCanopy',
  category: 'infrastructure',
  tags: ['roof', 'canopy', 'shelter', 'dock', 'building'],
  params: {
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 8,
      min: 2,
      max: 40,
      step: 0.5,
      unit: 'm',
    },
    depth: {
      kind: 'number',
      labelKey: 'depth',
      default: 6,
      min: 2,
      max: 40,
      step: 0.5,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 4.5,
      min: 2.2,
      max: 14,
      step: 0.1,
      unit: 'm',
    },
    pitch: {
      kind: 'number',
      labelKey: 'pitch',
      default: 8,
      min: 0,
      max: 30,
      step: 1,
      unit: 'deg',
    },
    columns: {kind: 'boolean', labelKey: 'columns', default: true},
  },

  build(params: ParamValues) {
    const width = num(params.width, 8);
    const depth = num(params.depth, 6);
    const height = num(params.height, 4.5);
    const pitch = (num(params.pitch, 8) * Math.PI) / 180;
    const columns = bool(params.columns, true);

    const b = new MeshBuilder();
    const hw = width / 2;
    const hd = depth / 2;
    const [sin, cos] = [Math.sin(pitch), Math.cos(pitch)];

    // 지붕판. 물매를 주면 한쪽(+Z)이 내려앉으므로, 낮아진 쪽이 처마 높이 아래로 파고들지 않게 판 중심을 물매만큼
    // 올린다. 그 아래 골조는 모두 이 판의 기울기를 따른다 — 판만 기울고 보가 수평이면 높은 쪽이 허공에 뜬다.
    // 판은 수평으로 깊이만큼 덮으므로 낮은 끝(z = 깊이/2)은 중심보다 tan(물매) × 깊이/2 낮다. 그만큼 올려야 깊고
    // 가파른 지붕의 낮은 쪽이 바닥을 뚫지 않는다.
    const lift = (Math.tan(pitch) * depth) / 2;
    const roofLength = depth / cos;
    const center: [number, number] = [0, height + BEAM / 2 + DECK / 2 + lift];
    // 판 법선(+Y 를 X 축으로 pitch 만큼 돌린 것)과 판을 따라 내려가는 방향(+Z 쪽).
    const normal: [number, number] = [cos, sin];
    const down: [number, number] = [-sin, cos];
    /** 판 좌표(법선 방향 n · 판을 따라 s)를 월드 (y, z) 로. */
    const onRoof = (n: number, s: number): [number, number] => [
      center[1] + normal[0] * n + down[0] * s,
      normal[1] * n + down[1] * s,
    ];

    b.material('metal');
    b.box(width, DECK, roofLength, {at: [0, center[1], 0], rotation: {x: pitch}});
    // 골판 리브 — 물매 방향으로 흐르는 솟은 줄.
    const ribs = Math.min(24, Math.max(4, Math.round(width / 0.9)));
    b.material('frame');
    for (let k = 0; k < ribs; k++) {
      const x = -hw + (width * (k + 0.5)) / ribs;
      const [y, z] = onRoof(DECK / 2 + 0.015, 0);
      b.box(0.05, 0.03, roofLength - 0.02, {at: [x, y, z], rotation: {x: pitch}});
    }
    // 처마 끝 물받이 — 낮은 쪽(+Z) 끝. 물매가 없으면 양쪽이 같은 높이라 앞쪽에만 둔다.
    {
      const [y, z] = onRoof(-DECK / 2 - 0.06, roofLength / 2 - 0.08);
      b.material('steel').box(width, 0.12, 0.14, {at: [0, y, z]});
    }

    // 중도리 — 판 바로 아래 X 방향. 판이 보 위에 얹힌 것이 읽히는 켜다.
    const purlin = 0.06;
    const purlins = Math.max(2, Math.min(16, Math.round(depth / 1.5) + 1));
    b.material('steel');
    for (let i = 0; i < purlins; i++) {
      const s = -roofLength / 2 + 0.1 + ((roofLength - 0.2) * i) / (purlins - 1);
      const [y, z] = onRoof(-DECK / 2 - purlin / 2, s);
      b.box(width - 0.04, purlin, 0.06, {at: [0, y, z], rotation: {x: pitch}});
    }

    // 서까래(주 보) 둘 — 기둥 줄을 따라 물매대로 기운다.
    const rafterN = -DECK / 2 - purlin - BEAM / 2;
    const columnX = hw - COLUMN;
    b.material('frame');
    for (const x of [-columnX, columnX]) {
      const [y, z] = onRoof(rafterN, 0);
      b.box(BEAM, BEAM, roofLength, {at: [x, y, z], rotation: {x: pitch}});
    }

    if (columns) {
      /** 서까래 밑면이 z 에서 갖는 높이. */
      const rafterBottom = (z: number) => {
        const [y0, z0] = onRoof(rafterN - BEAM / 2, 0);
        return y0 - Math.tan(pitch) * (z - z0);
      };
      const columnZ = hd - COLUMN;
      for (const z of [-columnZ, columnZ]) {
        const top = rafterBottom(z);
        b.material('frame');
        for (const x of [-columnX, columnX]) {
          b.box(COLUMN, top, COLUMN, {at: [x, top / 2, z]});
          b.box(COLUMN * 2, 0.02, COLUMN * 2, {at: [x, 0.01, z], material: 'steel'});
        }
        // 기둥 머리를 잇는 띠보 — 기둥 넷이 한 틀로 서게 한다.
        b.material('steel');
        b.box(columnX * 2 - COLUMN, BEAM * 0.8, BEAM * 0.6, {
          at: [0, top - BEAM * 0.4, z],
        });
        // 무릎 가새 — 기둥에서 띠보로.
        const brace = Math.min(0.9, top * 0.25);
        for (const sx of [-1, 1]) {
          const x = sx * (columnX - COLUMN / 2);
          b.beam([x, top - brace, z], [x - sx * brace, top - BEAM * 0.8, z], 0.05);
        }
      }
      // 기둥 하부 경고 도색 — 하역장 캐노피 기둥은 트럭과 지게차가 스친다.
      b.material('warning');
      for (const z of [-columnZ, columnZ]) {
        for (const x of [-columnX, columnX]) {
          b.box(COLUMN + 0.008, Math.min(0.9, height * 0.2), COLUMN + 0.008, {
            at: [x, 0.05 + Math.min(0.9, height * 0.2) / 2, z],
          });
        }
      }
    }

    return b.environment({interior: {ambient: CANOPY_AMBIENT}}).finish();
  },
};

export default roofCanopy;
