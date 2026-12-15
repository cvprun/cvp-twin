/**
 * E2E 준비물을 만든다(`./node e2e-tests/files/make.mjs`). 결과 파일을 커밋한다. 값은 정해진 식이라 다시 돌려도
 * 같은 파일이 나온다.
 *
 * - line.twin.json: 컨베이어 · 회전 테이블 · 디스플레이 패널과 값 채널 둘 · 각본 하나의 씬
 * - sky.twin.json: 하늘 · 바닥 · 컨베이어 하나의 씬(해가 그림자를 드리운다)
 * - crate.glb: 텍스처(PNG)를 입힌 1 m 상자
 * - plan.dxf: 6 m × 4 m 방(두 줄 벽 넷 · 문 하나)
 * - board.png: 320 × 180 그림(화면 그림)
 * - notes.txt: 모르는 파일(데모가 건너뛴다)
 */
import {Buffer} from 'node:buffer';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {deflateSync} from 'node:zlib';

const DIR = import.meta.dirname;
const write = (name, data) => writeFileSync(join(DIR, name), data);

// ── PNG ────────────────────────────────────────────────

const CRC_TABLE = Array.from({length: 256}, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
/** RGB 8 비트 PNG. `pixel(x, y)` 가 [r, g, b] 를 준다. */
function png(width, height, pixel) {
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixel(x, y);
      rows[row + 1 + x * 3] = r;
      rows[row + 2 + x * 3] = g;
      rows[row + 3 + x * 3] = b;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, {level: 9})),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

write(
  'board.png',
  png(320, 180, (x, y) => [
    30 + Math.floor((x * 200) / 320),
    80,
    (Math.floor(x / 40) + Math.floor(y / 40)) % 2 ? 160 : 60,
  ])
);

// ── GLB ────────────────────────────────────────────────

const texture = png(16, 16, (x, y) =>
  (Math.floor(x / 4) + Math.floor(y / 4)) % 2 ? [220, 120, 40] : [40, 40, 40]
);
const FACES = [
  [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  [
    [-1, 0, 0],
    [0, 0, 1],
    [0, 1, 0],
  ],
  [
    [0, 1, 0],
    [0, 0, 1],
    [1, 0, 0],
  ],
  [
    [0, -1, 0],
    [1, 0, 0],
    [0, 0, 1],
  ],
  [
    [0, 0, 1],
    [1, 0, 0],
    [0, 1, 0],
  ],
  [
    [0, 0, -1],
    [0, 1, 0],
    [1, 0, 0],
  ],
];
const positions = [];
const normals = [];
const uvs = [];
const indices = [];
for (const [n, u, v] of FACES) {
  const base = positions.length / 3;
  for (const [su, sv] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    for (let i = 0; i < 3; i++) positions.push(0.5 * (n[i] + su * u[i] + sv * v[i]));
    normals.push(...n);
    uvs.push((su + 1) / 2, (sv + 1) / 2);
  }
  indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
}
const pad4 = (buffer, fill = 0) =>
  Buffer.concat([buffer, Buffer.alloc((4 - (buffer.length % 4)) % 4, fill)]);
const views = [
  Buffer.from(new Float32Array(positions).buffer),
  Buffer.from(new Float32Array(normals).buffer),
  Buffer.from(new Float32Array(uvs).buffer),
  Buffer.from(new Uint16Array(indices).buffer),
  texture,
];
let offset = 0;
const bufferViews = views.map(view => {
  const entry = {buffer: 0, byteOffset: offset, byteLength: view.length};
  offset += pad4(view).length;
  return entry;
});
const bin = Buffer.concat(views.map(view => pad4(view)));
const gltf = {
  asset: {version: '2.0', generator: 'cvp-twin e2e'},
  scene: 0,
  scenes: [{nodes: [0]}],
  nodes: [{mesh: 0, name: 'crate'}],
  meshes: [
    {
      primitives: [
        {attributes: {POSITION: 0, NORMAL: 1, TEXCOORD_0: 2}, indices: 3, material: 0},
      ],
    },
  ],
  materials: [
    {pbrMetallicRoughness: {baseColorTexture: {index: 0}, metallicFactor: 0}},
  ],
  textures: [{source: 0}],
  images: [{bufferView: 4, mimeType: 'image/png'}],
  accessors: [
    {
      bufferView: 0,
      componentType: 5126,
      count: positions.length / 3,
      type: 'VEC3',
      min: [-0.5, -0.5, -0.5],
      max: [0.5, 0.5, 0.5],
    },
    {bufferView: 1, componentType: 5126, count: normals.length / 3, type: 'VEC3'},
    {bufferView: 2, componentType: 5126, count: uvs.length / 2, type: 'VEC2'},
    {bufferView: 3, componentType: 5123, count: indices.length, type: 'SCALAR'},
  ],
  bufferViews,
  buffers: [{byteLength: bin.length}],
};
const json = pad4(Buffer.from(JSON.stringify(gltf)), 0x20);
const glbHeader = Buffer.alloc(12);
glbHeader.writeUInt32LE(0x46546c67, 0);
glbHeader.writeUInt32LE(2, 4);
glbHeader.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
const chunkHeader = (length, type) => {
  const out = Buffer.alloc(8);
  out.writeUInt32LE(length, 0);
  out.writeUInt32LE(type, 4);
  return out;
};
write(
  'crate.glb',
  Buffer.concat([
    glbHeader,
    chunkHeader(json.length, 0x4e4f534a),
    json,
    chunkHeader(bin.length, 0x004e4942),
    bin,
  ])
);

// ── DXF ────────────────────────────────────────────────

const pairs = items => items.flatMap(([code, value]) => [String(code), String(value)]);
const line = ([x1, y1], [x2, y2]) =>
  pairs([
    [0, 'LINE'],
    [8, 'A-WALL'],
    [10, x1],
    [20, y1],
    [11, x2],
    [21, y2],
  ]);
const W = 6000;
const D = 4000;
const T = 200;
write(
  'plan.dxf',
  `${[
    ...pairs([
      [0, 'SECTION'],
      [2, 'HEADER'],
      [9, '$INSUNITS'],
      [70, 4],
      [0, 'ENDSEC'],
      [0, 'SECTION'],
      [2, 'TABLES'],
      [0, 'TABLE'],
      [2, 'LAYER'],
      [0, 'LAYER'],
      [2, 'A-WALL'],
      [62, 1],
      [70, 0],
      [0, 'LAYER'],
      [2, 'A-DOOR'],
      [62, 3],
      [70, 0],
      [0, 'ENDTAB'],
      [0, 'ENDSEC'],
      [0, 'SECTION'],
      [2, 'ENTITIES'],
    ]),
    ...line([0, 0], [W, 0]),
    ...line([T, T], [W - T, T]),
    ...line([W, 0], [W, D]),
    ...line([W - T, T], [W - T, D - T]),
    ...line([W, D], [0, D]),
    ...line([W - T, D - T], [T, D - T]),
    ...line([0, D], [0, 0]),
    ...line([T, D - T], [T, T]),
    ...pairs([
      [0, 'ARC'],
      [8, 'A-DOOR'],
      [10, 2000],
      [20, 0],
      [40, 900],
      [50, 0],
      [51, 90],
      [0, 'ENDSEC'],
      [0, 'EOF'],
    ]),
  ].join('\n')}\n`
);

// ── 씬 파일 ────────────────────────────────────────────

const node = (id, name, builderId, position) => ({
  id,
  name,
  position,
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  color: '#9ca3af',
  visible: true,
  locked: false,
  source: {kind: 'parametric', builderId, params: {}},
});
write(
  'line.twin.json',
  `${JSON.stringify(
    {
      format: 'cvp-twin',
      version: 1,
      name: 'E2E line',
      document: {
        version: 2,
        units: 'meter',
        nodes: [
          node('belt-1', 'Belt 1', 'conveyor-belt', [0, 0, 0]),
          node('table-1', 'Table 1', 'turntable', [4, 0, 0]),
          node('panel-1', 'Panel 1', 'display-panel', [0, 0, -3]),
        ],
      },
      bindings: [
        {
          nodeId: 'belt-1',
          slot: 'speed',
          kind: 'value',
          key: 'belt-1.speed',
          target: {initial: 1, input: {kind: 'number', min: 0, max: 3, step: 0.1}},
          rules: {unit: 'm/s', precision: 1, warnAbove: 2, alarmAbove: 2.6},
        },
        {
          nodeId: 'table-1',
          slot: 'angle',
          kind: 'value',
          key: 'table-1.angle',
          target: {initial: 0, input: {kind: 'number', min: 0, max: 360, step: 1}},
          rules: {unit: '°'},
        },
      ],
      channels: {'belt-1.speed': 1.2},
      scenarios: [
        {
          name: 'Speed up',
          description: '',
          spec: {
            version: 1,
            durationMs: 20_000,
            seed: 3,
            initial: {'belt-1::speed': 0.5},
            events: [
              {
                kind: 'ramp',
                t: 0,
                key: 'belt-1::speed',
                from: 0.5,
                to: 2.9,
                durationMs: 15_000,
              },
            ],
          },
        },
      ],
    },
    null,
    2
  )}\n`
);

// 하늘 노드의 해가 그림자를 드리운다(`shadows` 의 기본값은 참). 그림자 맵을 그리는 경로를 지난다.
write(
  'sky.twin.json',
  `${JSON.stringify(
    {
      format: 'cvp-twin',
      version: 1,
      name: 'E2E sky',
      document: {
        version: 2,
        units: 'meter',
        nodes: [
          node('sky-1', 'Sky', 'sky-dome', [0, 0, 0]),
          node('ground-1', 'Ground', 'ground-plane', [0, 0, 0]),
          node('belt-1', 'Belt 1', 'conveyor-belt', [0, 0, 0]),
        ],
      },
      bindings: [],
      channels: {},
      scenarios: [],
    },
    null,
    2
  )}\n`
);

write('notes.txt', 'not a twin file\n');
