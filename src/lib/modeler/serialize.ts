/**
 * 씬 그래프 직렬화/역직렬화 — 프론트엔드 전용 영속화(JSON 내보내기·가져오기).
 *
 * 이 포맷이 모델러 앱과 추후 트윈 에디터의 **교환 스키마**다. 외부 입력을 신뢰하지 않고
 * 방어적으로 파싱한다(알 수 없는 키 무시, 누락/이상값은 기본값 보정).
 */
import {createNode, PRIMITIVE_DEFS} from '@/lib/modeler/primitives';
import type {
  ModelerDocument,
  PrimitiveKind,
  SceneNode,
  Vec3,
} from '@/lib/modeler/types';

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null;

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

function isPrimitiveKind(value: unknown): value is PrimitiveKind {
  return typeof value === 'string' && value in PRIMITIVE_DEFS;
}

/** 노드 배열을 교환 문서로 만든다. */
export function serializeDocument(nodes: readonly SceneNode[]): ModelerDocument {
  return {version: 1, units: 'meter', nodes: nodes.map(n => ({...n}))};
}

/** 문서를 보기 좋은 JSON 문자열로 직렬화. */
export function stringifyDocument(nodes: readonly SceneNode[]): string {
  return JSON.stringify(serializeDocument(nodes), null, 2);
}

/** 단일 노드를 방어적으로 정규화한다. kind 가 유효하지 않으면 null. */
function parseNode(raw: unknown): SceneNode | null {
  if (!isObject(raw) || !isPrimitiveKind(raw.kind)) return null;
  const base = createNode(raw.kind, {
    id: typeof raw.id === 'string' && raw.id ? raw.id : undefined,
    name: typeof raw.name === 'string' && raw.name ? raw.name : raw.kind,
  });
  return {
    ...base,
    position: toVec3(raw.position, base.position),
    rotation: toVec3(raw.rotation, base.rotation),
    scale: toVec3(raw.scale, base.scale),
    color: typeof raw.color === 'string' ? raw.color : base.color,
    params: isObject(raw.params) ? {...base.params, ...raw.params} : base.params,
    visible: typeof raw.visible === 'boolean' ? raw.visible : true,
    locked: typeof raw.locked === 'boolean' ? raw.locked : false,
    binding: isObject(raw.binding) ? (raw.binding as SceneNode['binding']) : undefined,
  };
}

/**
 * 교환 문서(또는 그 JSON 문자열)에서 노드 배열을 복원한다.
 * 형식이 전혀 맞지 않으면 빈 배열을 돌려준다(throw 하지 않음).
 */
export function parseDocument(input: string | unknown): SceneNode[] {
  let data: unknown = input;
  if (typeof input === 'string') {
    try {
      data = JSON.parse(input);
    } catch {
      return [];
    }
  }
  if (!isObject(data) || !Array.isArray(data.nodes)) return [];
  return data.nodes.map(parseNode).filter((n): n is SceneNode => n !== null);
}
