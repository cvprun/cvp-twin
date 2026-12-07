#!/usr/bin/env node
/**
 * 데모 견본(`public/samples/`)을 만든다. 출처와 라이선스는 `public/samples/LICENSES.md` 다.
 *
 * - `line/line.twin.json`: 작은 생산 라인. 파라메트릭 장비 · 값 채널 · 각본 하나
 * - `floorplan/floorplan.dxf`: 작은 작업장의 평면도(벽 · 문 · 기둥). `floorplan.twin.json` 은 이 도면을 데모의
 *   평면도 가져오기로 들여 저장한 뒤 내보낸 것이다(이 스크립트가 만들지 않는다)
 * - `models/models.twin.json`: `models/` 의 공개 GLB 를 놓은 씬. 모델 id 는 데모와 같이 파일 내용의
 *   SHA-256 앞 16 바이트다
 *
 * 쓰기: `./node scripts/twin-samples.mjs`
 */
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const SAMPLES = join(import.meta.dirname, '..', 'public', 'samples');

/** 문서 v2 의 노드 하나. 파라미터는 빌더의 기본값을 쓰므로 바꿀 것만 적는다. */
function node(
  id,
  name,
  source,
  position,
  {rotation = [0, 0, 0], scale = [1, 1, 1]} = {}
) {
  return {
    id,
    name,
    position,
    rotation,
    scale,
    color: '#9ca3af',
    visible: true,
    locked: false,
    source,
  };
}

const parametric = (builderId, params = {}) => ({
  kind: 'parametric',
  builderId,
  params,
});

/** 숫자 값 채널. `rules` 의 min · max 는 게이지(이동 거리 · 흐름 정규화)의 범위다. */
function numberBinding(nodeId, slot, key, initial, input, rules = {}) {
  return {
    nodeId,
    slot,
    kind: 'value',
    key,
    target: {initial, input: {kind: 'number', ...input}},
    rules,
  };
}

function twinFile(name, nodes, bindings, channels, scenarios) {
  return {
    format: 'cvp-twin',
    version: 1,
    name,
    document: {version: 2, units: 'meter', nodes},
    bindings,
    channels,
    scenarios,
  };
}

function write(path, value) {
  writeFileSync(join(SAMPLES, path), `${JSON.stringify(value, null, 2)}\n`);
  console.log(`wrote ${path}`);
}

// ── 작은 생산 라인 ─────────────────────────────────────

const LINE_NODES = [
  node('infeed', 'Infeed conveyor', parametric('conveyor-belt'), [-6, 0, 0]),
  node('turntable', 'Turntable', parametric('turntable'), [-2, 0, 0]),
  node('roller', 'Roller conveyor', parametric('conveyor-roller'), [0.4, 0, 0]),
  node('press', 'Press', parametric('press-machine'), [0.4, 0, -1.7]),
  node('outfeed', 'Outfeed conveyor', parametric('conveyor-belt'), [5, 0, 0]),
  node('palletizer', 'Palletizer', parametric('palletizer-arm'), [9.6, 0, 0]),
  node('lift', 'Lift table', parametric('scissor-lift'), [9.6, 0, 1.9]),
  node('tank', 'Coolant tank', parametric('storage-tank'), [-6, 0, -3.6]),
  node('cabinet', 'Control cabinet', parametric('control-cabinet'), [-2, 0, -3.2]),
  node('andon', 'Andon board', parametric('andon-board'), [4, 0, -3]),
  node('agv', 'AGV', parametric('agv-cart'), [-1, 0, 3]),
];

const LINE_BINDINGS = [
  numberBinding(
    'infeed',
    'speed',
    'infeed.speed',
    1.2,
    {min: 0, max: 3, step: 0.1},
    {unit: 'm/s', precision: 1, warnAbove: 2.2, alarmAbove: 2.7}
  ),
  numberBinding(
    'turntable',
    'angle',
    'turntable.angle',
    0,
    {min: 0, max: 360, step: 5},
    {unit: '°'}
  ),
  numberBinding(
    'roller',
    'rpm',
    'roller.rpm',
    40,
    {min: 0, max: 120, step: 5},
    {unit: 'rpm', warnAbove: 100}
  ),
  {
    nodeId: 'press',
    slot: 'running',
    kind: 'value',
    key: 'press.running',
    target: {initial: true, input: {kind: 'toggle'}},
    rules: {},
  },
  numberBinding(
    'outfeed',
    'speed',
    'outfeed.speed',
    1,
    {min: 0, max: 3, step: 0.1},
    {unit: 'm/s', precision: 1, warnAbove: 2.2, alarmAbove: 2.7}
  ),
  numberBinding(
    'palletizer',
    'j1',
    'palletizer.j1',
    0,
    {min: -180, max: 180, step: 5},
    {unit: '°'}
  ),
  numberBinding(
    'lift',
    'raise',
    'lift.raise',
    0.4,
    {min: 0, max: 1, step: 0.05},
    {precision: 2}
  ),
  numberBinding(
    'tank',
    'level',
    'tank.level',
    70,
    {min: 0, max: 100, step: 1},
    {unit: '%', warnBelow: 25, alarmBelow: 10}
  ),
  numberBinding(
    'agv',
    'position',
    'agv.position',
    0,
    {min: 0, max: 1, step: 0.01},
    {min: 0, max: 8, precision: 2}
  ),
];

/** 1분 각본: 라인이 빨라지고 탱크가 줄며, 테이블 · 팔레타이저 · 리프트 · AGV 가 돈다. 반복 재생에 맞게 처음으로 돌아온다. */
const SHIFT_START = {
  version: 1,
  durationMs: 60_000,
  seed: 11,
  initial: {
    'infeed::speed': 0.6,
    'outfeed::speed': 0.6,
    'roller::rpm': 20,
    'press::running': true,
    'tank::level': 80,
    'turntable::angle': 0,
    'palletizer::j1': -90,
    'lift::raise': 0.2,
    'agv::position': 0,
  },
  events: [
    {kind: 'ramp', t: 0, key: 'infeed::speed', from: 0.6, to: 2.6, durationMs: 30_000},
    {
      kind: 'ramp',
      t: 30_000,
      key: 'infeed::speed',
      from: 2.6,
      to: 0.6,
      durationMs: 30_000,
    },
    {
      kind: 'noise',
      t: 0,
      key: 'outfeed::speed',
      center: 1.4,
      amplitude: 0.5,
      periodMs: 8000,
    },
    {kind: 'ramp', t: 0, key: 'roller::rpm', from: 20, to: 105, durationMs: 40_000},
    {kind: 'ramp', t: 0, key: 'turntable::angle', from: 0, to: 360, durationMs: 60_000},
    {
      kind: 'noise',
      t: 0,
      key: 'palletizer::j1',
      center: 0,
      amplitude: 90,
      periodMs: 12_000,
    },
    {
      kind: 'noise',
      t: 0,
      key: 'lift::raise',
      center: 0.5,
      amplitude: 0.4,
      periodMs: 15_000,
    },
    {kind: 'ramp', t: 0, key: 'agv::position', from: 0, to: 1, durationMs: 30_000},
    {kind: 'ramp', t: 30_000, key: 'agv::position', from: 1, to: 0, durationMs: 30_000},
    {kind: 'ramp', t: 0, key: 'tank::level', from: 80, to: 8, durationMs: 55_000},
    {kind: 'set', t: 45_000, key: 'press::running', value: false},
  ],
};

write(
  'line/line.twin.json',
  twinFile(
    'Small production line',
    LINE_NODES,
    LINE_BINDINGS,
    {'infeed.speed': 1.2, 'tank.level': 70},
    [
      {
        name: 'Shift start',
        description: 'The line speeds up while the coolant tank drains.',
        spec: SHIFT_START,
      },
    ]
  )
);

// ── 평면도 ─────────────────────────────────────────────

/** 그룹 코드와 값의 줄을 잇는다(DXF 는 줄마다 코드 하나 · 값 하나다). */
const dxf = pairs => pairs.flatMap(([code, value]) => [String(code), String(value)]);
const line = (layer, [x1, y1], [x2, y2]) =>
  dxf([
    [0, 'LINE'],
    [8, layer],
    [10, x1],
    [20, y1],
    [11, x2],
    [21, y2],
  ]);
const polyline = (layer, points, closed) =>
  dxf([
    [0, 'LWPOLYLINE'],
    [8, layer],
    [90, points.length],
    [70, closed ? 1 : 0],
    ...points.flatMap(([x, y]) => [
      [10, x],
      [20, y],
    ]),
  ]);
const circle = (layer, [x, y], r) =>
  dxf([
    [0, 'CIRCLE'],
    [8, layer],
    [10, x],
    [20, y],
    [40, r],
  ]);
const arc = (layer, [x, y], r, start, end) =>
  dxf([
    [0, 'ARC'],
    [8, layer],
    [10, x],
    [20, y],
    [40, r],
    [50, start],
    [51, end],
  ]);
const layerRow = (name, color) =>
  dxf([
    [0, 'LAYER'],
    [2, name],
    [62, color],
    [70, 0],
  ]);

/**
 * 16 m × 10 m 작업장(밀리미터). 바깥 윤곽(슬래브), 바깥 벽(두께 200)과 사무실을 가르는 벽(두께 150)은 두 줄로
 * 그린다. 문 둘 · 창 하나 · 기둥 넷.
 */
const W = 16_000;
const D = 10_000;
const T = 150;
const OUTER = 200;
const OFFICE_X = 11_000;
const OFFICE_Y = 6_000;
const FLOORPLAN = [
  ...dxf([
    [0, 'SECTION'],
    [2, 'HEADER'],
    [9, '$INSUNITS'],
    [70, 4],
    [0, 'ENDSEC'],
    [0, 'SECTION'],
    [2, 'TABLES'],
    [0, 'TABLE'],
    [2, 'LAYER'],
  ]),
  ...layerRow('0', 7),
  ...layerRow('A-OUTLINE', 8),
  ...layerRow('A-WALL', 1),
  ...layerRow('A-DOOR', 3),
  ...layerRow('A-GLAZ', 4),
  ...layerRow('A-COLS', 5),
  ...dxf([
    [0, 'ENDTAB'],
    [0, 'ENDSEC'],
    [0, 'SECTION'],
    [2, 'ENTITIES'],
  ]),
  ...polyline(
    'A-OUTLINE',
    [
      [0, 0],
      [W, 0],
      [W, D],
      [0, D],
    ],
    true
  ),
  // 바깥 벽: 윤곽과 그 안쪽 200 의 두 줄.
  ...line('A-WALL', [0, 0], [W, 0]),
  ...line('A-WALL', [OUTER, OUTER], [W - OUTER, OUTER]),
  ...line('A-WALL', [W, 0], [W, D]),
  ...line('A-WALL', [W - OUTER, OUTER], [W - OUTER, D - OUTER]),
  ...line('A-WALL', [W, D], [0, D]),
  ...line('A-WALL', [W - OUTER, D - OUTER], [OUTER, D - OUTER]),
  ...line('A-WALL', [0, D], [0, 0]),
  ...line('A-WALL', [OUTER, D - OUTER], [OUTER, OUTER]),
  // 왼쪽 벽의 창(벽 두께 안의 두 줄).
  ...line('A-GLAZ', [60, 3_000], [60, 6_000]),
  ...line('A-GLAZ', [140, 3_000], [140, 6_000]),
  // 사무실의 세로 벽(바닥에서 문 아래까지 · 문 위에서 끝까지)과 가로 벽.
  ...line('A-WALL', [OFFICE_X - T / 2, OFFICE_Y], [OFFICE_X - T / 2, D]),
  ...line('A-WALL', [OFFICE_X + T / 2, OFFICE_Y], [OFFICE_X + T / 2, D]),
  ...line('A-WALL', [OFFICE_X, OFFICE_Y - T / 2], [W, OFFICE_Y - T / 2]),
  ...line('A-WALL', [OFFICE_X, OFFICE_Y + T / 2], [W, OFFICE_Y + T / 2]),
  ...arc('A-DOOR', [OFFICE_X, 8_000], 900, 0, 90),
  ...arc('A-DOOR', [6_000, 0], 1_200, 0, 90),
  ...circle('A-COLS', [4_000, 3_000], 250),
  ...circle('A-COLS', [8_000, 3_000], 250),
  ...circle('A-COLS', [4_000, 7_000], 250),
  ...circle('A-COLS', [8_000, 7_000], 250),
  ...dxf([
    [0, 'ENDSEC'],
    [0, 'EOF'],
  ]),
];
writeFileSync(join(SAMPLES, 'floorplan', 'floorplan.dxf'), `${FLOORPLAN.join('\n')}\n`);
console.log('wrote floorplan/floorplan.dxf');

// ── 공개 GLB ───────────────────────────────────────────

/** 데모의 모델 id(`demo/intake/model-id.ts`): 파일 내용의 SHA-256 앞 16 바이트. */
function modelId(path) {
  return createHash('sha256')
    .update(readFileSync(join(SAMPLES, path)))
    .digest('hex')
    .slice(0, 32);
}

const model = (path, key) => ({kind: 'model', modelId: modelId(path), key});

write(
  'models/models.twin.json',
  twinFile(
    'Public glTF models',
    [
      node('table', 'Turntable', parametric('turntable'), [0, 0, 0]),
      node(
        'box',
        'Box Animated',
        model('models/BoxAnimated.glb', 'BoxAnimated.glb'),
        [0, 0.9, 0],
        {scale: [0.4, 0.4, 0.4]}
      ),
      node('fox', 'Fox', model('models/Fox.glb', 'Fox.glb'), [2.2, 0, 0.6], {
        rotation: [0, -45, 0],
        scale: [0.01, 0.01, 0.01],
      }),
      node('zone', 'Floor zone', parametric('floor-zone'), [1, 0, 0]),
    ],
    [
      numberBinding(
        'table',
        'angle',
        'table.angle',
        0,
        {min: 0, max: 360, step: 5},
        {unit: '°'}
      ),
    ],
    {},
    [
      {
        name: 'Spin',
        description: 'The turntable turns once.',
        spec: {
          version: 1,
          durationMs: 20_000,
          seed: 1,
          initial: {'table::angle': 0},
          events: [
            {
              kind: 'ramp',
              t: 0,
              key: 'table::angle',
              from: 0,
              to: 360,
              durationMs: 20_000,
            },
          ],
        },
      },
    ]
  )
);
