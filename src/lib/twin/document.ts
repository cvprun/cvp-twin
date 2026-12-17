/**
 * 트윈 씬 문서 (교환 포맷 v2).
 *
 * v1 은 모델러 앱의 포맷(`lib/modeler/serialize.ts`)이고 노드가 프리미티브뿐이다.
 * 트윈은 여기에 **카탈로그 에셋(GLB)** 과 **파라메트릭 빌더** 두 종류를 더한다.
 *
 * `PrimitiveKind` 유니온을 넓히지 않고 `source` 판별자를 씌운 이유: 그 유니온은
 * 모델러 앱의 툴 팔레트가 그대로 순회하는 목록이라, 거기에 'asset' 을 더하면
 * 모델러에 "에셋" 도구가 생기고 그 앱은 카탈로그를 모른다. 두 앱이 같은 스키마를
 * 공유하되 각자 아는 것만 다루도록, 트윈이 모델러 노드를 감싸는 쪽을 택했다.
 *
 * 파싱은 전부 방어적이다 — 문서는 JSONB 한 칸에 통째로 저장되고, 손으로 편집되거나
 * 옛 버전에서 넘어온다. 알 수 없는 노드는 조용히 버린다: 손상된 노드 하나 때문에
 * 씬 전체가 안 열리면 되돌릴 방법이 없다.
 */
import {PRIMITIVE_DEFS, newNodeId} from '@/lib/modeler/primitives';
import type {PrimitiveKind, PrimitiveParams, Vec3} from '@/lib/modeler/types';
import type {ParamValues} from '@/lib/twin/parametric/types';

/** 노드가 무엇으로 그려지는가. */
export type TwinNodeSource =
  | {kind: 'primitive'; primitive: PrimitiveKind; params: PrimitiveParams}
  | {kind: 'asset'; slug: string}
  | {kind: 'parametric'; builderId: string; params: ParamValues}
  /**
   * 프로젝트가 올린 GLB(`twin_models`). id 와 키를 **둘 다** 싣는다 — 뷰어는
   * 문서만으로 첫 프레임을 그려야 해서 목록 왕복 없이 `key` 로 바로 받아 오고,
   * `modelId` 는 라이브러리 연동(이름 표시·삭제 시 사용처 집계)에 쓴다. 행이
   * 지워져도 노드는 자리 표시로 남는다.
   */
  | {kind: 'model'; modelId: string; key: string};

export interface TwinNode {
  id: string;
  name: string;
  /** 위치(meter). */
  position: Vec3;
  /** 회전(오일러, degree). 저장·UI 는 degree, 렌더 시 radian 으로 변환한다. */
  rotation: Vec3;
  scale: Vec3;
  /** 표면 색(#rrggbb). 에셋·파라메트릭은 재질이 따로 있어 틴트로만 쓰인다. */
  color: string;
  visible: boolean;
  locked: boolean;
  source: TwinNodeSource;
}

export interface TwinDocument {
  version: 2;
  units: 'meter';
  nodes: TwinNode[];
}

export const EMPTY_TWIN_DOCUMENT: TwinDocument = {
  version: 2,
  units: 'meter',
  nodes: [],
};

const ORIGIN: Vec3 = [0, 0, 0];
const UNIT: Vec3 = [1, 1, 1];

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

function toVec3(value: unknown, fallback: Vec3): Vec3 {
  if (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every(n => typeof n === 'number' && Number.isFinite(n))
  ) {
    return [value[0], value[1], value[2]] as Vec3;
  }
  return fallback;
}

// 종류는 저장된 글자다. `in` 은 `constructor` 같은 물려받은 키도 참으로 본다.
function isPrimitiveKind(value: unknown): value is PrimitiveKind {
  return typeof value === 'string' && Object.hasOwn(PRIMITIVE_DEFS, value);
}

function parseSource(raw: Record<string, unknown>): TwinNodeSource | null {
  const source = raw.source;

  if (isObject(source)) {
    if (source.kind === 'asset' && typeof source.slug === 'string' && source.slug) {
      return {kind: 'asset', slug: source.slug};
    }
    if (
      source.kind === 'model' &&
      typeof source.modelId === 'string' &&
      source.modelId &&
      typeof source.key === 'string' &&
      source.key
    ) {
      return {kind: 'model', modelId: source.modelId, key: source.key};
    }
    if (
      source.kind === 'parametric' &&
      typeof source.builderId === 'string' &&
      source.builderId
    ) {
      return {
        kind: 'parametric',
        builderId: source.builderId,
        // 값의 정합성은 빌더의 resolveParams 가 본다. 여기서 거르면 파라미터
        // 하나가 낯설다는 이유로 배치된 설비가 통째로 사라진다.
        params: isObject(source.params) ? (source.params as ParamValues) : {},
      };
    }
    if (source.kind === 'primitive' && isPrimitiveKind(source.primitive)) {
      return {
        kind: 'primitive',
        primitive: source.primitive,
        params: isObject(source.params)
          ? {...PRIMITIVE_DEFS[source.primitive].defaultParams, ...source.params}
          : {...PRIMITIVE_DEFS[source.primitive].defaultParams},
      };
    }
    return null;
  }

  // v1 폴백 — 모델러가 저장한 문서는 노드에 kind 가 바로 붙어 있다.
  if (isPrimitiveKind(raw.kind)) {
    return {
      kind: 'primitive',
      primitive: raw.kind,
      params: isObject(raw.params)
        ? {...PRIMITIVE_DEFS[raw.kind].defaultParams, ...raw.params}
        : {...PRIMITIVE_DEFS[raw.kind].defaultParams},
    };
  }

  return null;
}

function defaultColor(source: TwinNodeSource): string {
  return source.kind === 'primitive'
    ? PRIMITIVE_DEFS[source.primitive].defaultColor
    : '#94a3b8';
}

function defaultName(source: TwinNodeSource): string {
  switch (source.kind) {
    case 'primitive':
      return source.primitive;
    case 'asset':
      return source.slug;
    case 'parametric':
      return source.builderId;
    case 'model':
      // 키의 파일명. 라이브러리 행이 지워져도 이름이 남아야 트리에서 무엇이었는지 안다.
      return (
        source.key
          .split('/')
          .pop()
          ?.replace(/\.glb$/i, '') || source.key
      );
  }
}

function parseNode(raw: unknown): TwinNode | null {
  if (!isObject(raw)) {
    return null;
  }
  const source = parseSource(raw);
  if (!source) {
    return null;
  }
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : newNodeId(),
    name: typeof raw.name === 'string' && raw.name ? raw.name : defaultName(source),
    position: toVec3(raw.position, ORIGIN),
    rotation: toVec3(raw.rotation, ORIGIN),
    scale: toVec3(raw.scale, UNIT),
    color: typeof raw.color === 'string' ? raw.color : defaultColor(source),
    visible: typeof raw.visible === 'boolean' ? raw.visible : true,
    locked: typeof raw.locked === 'boolean' ? raw.locked : false,
    source,
  };
}

/**
 * 문서(또는 그 JSON 문자열)에서 노드를 복원한다. v1 문서도 읽는다.
 * 형식이 전혀 맞지 않으면 빈 배열 — throw 하지 않는다.
 */
export function parseTwinDocument(input: string | unknown): TwinNode[] {
  let data: unknown = input;
  if (typeof input === 'string') {
    try {
      data = JSON.parse(input);
    } catch {
      return [];
    }
  }
  if (!isObject(data) || !Array.isArray(data.nodes)) {
    return [];
  }
  // 손으로 고치거나 이어 붙인 문서에 같은 id 가 둘 올 수 있다. 캔버스는 id 마다 그룹 하나를 두고 세션은 id 로 고르고
  // 지우므로, 먼저 온 노드가 id 를 지키고 뒤의 것은 새 id 를 받는다.
  const seen = new Set<string>();
  const nodes: TwinNode[] = [];
  for (const raw of data.nodes) {
    const node = parseNode(raw);
    if (!node) {
      continue;
    }
    if (seen.has(node.id)) {
      node.id = newNodeId();
    }
    seen.add(node.id);
    nodes.push(node);
  }
  return nodes;
}

/** 노드 배열을 저장 가능한 문서로 만든다. */
export function serializeTwinDocument(nodes: readonly TwinNode[]): TwinDocument {
  return {version: 2, units: 'meter', nodes: nodes.map(node => ({...node}))};
}

/** 새 노드. 배치 도구가 카탈로그 항목을 떨어뜨릴 때 쓴다. */
export function createTwinNode(
  source: TwinNodeSource,
  overrides: Partial<TwinNode> = {}
): TwinNode {
  return {
    id: newNodeId(),
    name: defaultName(source),
    position: ORIGIN,
    rotation: ORIGIN,
    scale: UNIT,
    color: defaultColor(source),
    visible: true,
    locked: false,
    source,
    ...overrides,
  };
}

/** 문서가 참조하는 카탈로그 slug 들. 에셋을 미리 받아 둘 때 쓴다. */
export function referencedAssetSlugs(nodes: readonly TwinNode[]): string[] {
  return [
    ...new Set(
      nodes
        .filter(node => node.source.kind === 'asset')
        .map(node => (node.source as {slug: string}).slug)
    ),
  ];
}
