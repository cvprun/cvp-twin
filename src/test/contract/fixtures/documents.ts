/**
 * 저장된 씬 문서의 견본. host 의 저장소에 들어 있는 문서(JSON)의 꼴을 손으로 적었다. 구현의 직렬화로
 * 만들지 않는다. 만든 것으로 만든 것을 시험하면 형식이 바뀌어도 통과한다.
 */

/** source 종류(프리미티브 다섯 · 카탈로그 에셋 · 파라메트릭 · 올린 모델)를 모두 담은 v2 문서. */
export const EVERY_SOURCE_DOCUMENT: unknown = {
  version: 2,
  units: 'meter',
  nodes: [
    {
      id: 'node_box00001',
      name: '기둥',
      position: [1, 1.5, -2],
      rotation: [0, 90, 0],
      scale: [1, 3, 1],
      color: '#6366f1',
      visible: true,
      locked: false,
      source: {
        kind: 'primitive',
        primitive: 'box',
        params: {width: 1, height: 1, depth: 1},
      },
    },
    {
      id: 'node_plane001',
      name: '바닥',
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      color: '#94a3b8',
      visible: true,
      locked: true,
      source: {kind: 'primitive', primitive: 'plane', params: {width: 20, depth: 12}},
    },
    {
      id: 'node_cyl00001',
      name: 'cylinder',
      position: [3, 0.5, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      color: '#0ea5e9',
      visible: true,
      locked: false,
      source: {
        kind: 'primitive',
        primitive: 'cylinder',
        params: {radius: 0.5, height: 1, radialSegments: 32},
      },
    },
    {
      id: 'node_sph00001',
      name: 'sphere',
      position: [4, 0.5, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      color: '#22c55e',
      visible: false,
      locked: false,
      source: {
        kind: 'primitive',
        primitive: 'sphere',
        params: {radius: 0.5, widthSegments: 32},
      },
    },
    {
      id: 'node_cone0001',
      name: 'cone',
      position: [5, 0.5, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      color: '#f59e0b',
      visible: true,
      locked: false,
      source: {
        kind: 'primitive',
        primitive: 'cone',
        params: {radius: 0.5, height: 1, radialSegments: 32},
      },
    },
    {
      id: 'node_asset001',
      name: 'Forklift',
      position: [-3, 0, 2.5],
      rotation: [0, -45, 0],
      scale: [1, 1, 1],
      color: '#94a3b8',
      visible: true,
      locked: false,
      source: {kind: 'asset', slug: 'forklift'},
    },
    {
      id: 'node_asset002',
      name: 'Forklift 2',
      position: [-5, 0, 2.5],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      color: '#94a3b8',
      visible: true,
      locked: false,
      source: {kind: 'asset', slug: 'forklift'},
    },
    {
      id: 'node_asset003',
      name: 'Pallet',
      position: [-5, 0, 4],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      color: '#94a3b8',
      visible: true,
      locked: false,
      source: {kind: 'asset', slug: 'pallet-eur'},
    },
    {
      id: 'node_conv0001',
      name: 'conveyorBelt',
      position: [0, 0, 3],
      rotation: [0, 180, 0],
      scale: [1, 1, 1],
      color: '#94a3b8',
      visible: true,
      locked: false,
      source: {
        kind: 'parametric',
        builderId: 'conveyor-belt',
        params: {length: 6, width: 0.8, height: 0.9},
      },
    },
    {
      id: 'node_model001',
      name: '감속기',
      position: [2, 0.12, -4],
      rotation: [0, 0, 0],
      scale: [0.001, 0.001, 0.001],
      color: '#94a3b8',
      visible: true,
      locked: false,
      source: {
        kind: 'model',
        modelId: '7b0e3a52-4f6c-4d1e-9a3b-2c5d8e9f0a11',
        key: 'gearbox.glb',
      },
    },
  ],
};

/** 선택 필드를 모두 뺀 노드. id · 이름 · 변형 · 색 · 표시 · 잠금이 기본값으로 채워진다. */
export const BARE_NODES_DOCUMENT: unknown = {
  version: 2,
  nodes: [
    {source: {kind: 'primitive', primitive: 'cone'}},
    {source: {kind: 'asset', slug: 'pallet-eur'}},
    {source: {kind: 'parametric', builderId: 'sky-dome'}},
    {source: {kind: 'model', modelId: 'm-1', key: 'models/p-1/Gear Box.GLB'}},
    {source: {kind: 'model', modelId: 'm-2', key: '.glb'}},
  ],
};

/** 모르는 필드가 섞인 문서. 문서 · 노드 · source 의 모르는 필드는 읽을 때 버린다. */
export const UNKNOWN_FIELDS_DOCUMENT: unknown = {
  version: 2,
  units: 'meter',
  theme: 'dark',
  nodes: [
    {
      id: 'node_keep0001',
      name: '보존',
      position: [1, 2, 3],
      rotation: [10, 20, 30],
      scale: [2, 2, 2],
      color: '#ff0000',
      visible: false,
      locked: true,
      binding: {station: 'S-1'},
      source: {kind: 'asset', slug: 'forklift', lod: 2},
    },
    {
      id: 'node_keep0002',
      name: '파라미터',
      source: {
        kind: 'parametric',
        builderId: 'no-such-builder',
        params: {length: 'long', nested: {a: 1}},
      },
    },
    {
      id: 'node_keep0003',
      name: '프리미티브',
      source: {kind: 'primitive', primitive: 'box', params: {width: 3, bevel: 0.1}},
    },
  ],
};

/** 모델러가 저장한 v1 문서. 노드에 `kind` 가 바로 붙어 있다. */
export const MODELER_V1_DOCUMENT: unknown = {
  version: 1,
  units: 'meter',
  nodes: [
    {
      id: 'node_v1box001',
      name: 'box',
      kind: 'box',
      position: [0, 0.5, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      color: '#6366f1',
      params: {width: 2},
      visible: true,
      locked: false,
    },
    {id: 'node_v1sph001', kind: 'sphere'},
  ],
};

/** 잘못된 노드와 잘못된 필드가 섞인 문서. 읽을 수 없는 노드는 버리고 잘못된 필드는 기본값으로 바꾼다. */
export const DAMAGED_DOCUMENT: unknown = {
  version: 2,
  units: 'meter',
  nodes: [
    null,
    3,
    'node',
    [],
    {},
    {id: 'node_bad00001', source: null},
    {id: 'node_bad00002', source: {kind: 'asset', slug: ''}},
    {id: 'node_bad00003', source: {kind: 'asset'}},
    {id: 'node_bad00004', source: {kind: 'model', modelId: 'm-1', key: ''}},
    {id: 'node_bad00005', source: {kind: 'model', modelId: '', key: 'a.glb'}},
    {id: 'node_bad00006', source: {kind: 'parametric', builderId: ''}},
    {id: 'node_bad00007', source: {kind: 'primitive', primitive: 'torus'}},
    {id: 'node_bad00008', source: {kind: 'hologram'}},
    {id: 'node_bad00009', kind: 'torus'},
    {
      id: 'node_fix00001',
      name: '',
      position: [1, 2],
      rotation: ['a', 0, 0],
      scale: [1, 1, null],
      color: 5,
      visible: 'yes',
      locked: 1,
      source: {kind: 'asset', slug: 'pallet-eur'},
    },
    {
      id: '',
      name: 7,
      source: {kind: 'parametric', builderId: 'conveyor-belt', params: [1, 2]},
    },
  ],
};

/** 문서가 아닌 입력. 던지지 않고 빈 노드 목록을 낸다. */
export const NOT_DOCUMENTS: ReadonlyArray<readonly [string, unknown]> = [
  ['빈 글자', ''],
  ['잘린 JSON', '{"version":2,"nodes":['],
  ['JSON null', 'null'],
  ['JSON 배열', '[]'],
  ['nodes 가 객체인 JSON', '{"version":2,"nodes":{}}'],
  ['null', null],
  ['undefined', undefined],
  ['숫자', 42],
  ['배열', []],
  ['nodes 가 글자인 객체', {version: 2, nodes: 'x'}],
  ['nodes 가 없는 객체', {version: 2}],
];
