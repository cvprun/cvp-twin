/**
 * 프리미티브 레지스트리 — 종류별 기본값·라벨·지오메트리 빌더의 single source of truth.
 *
 * three 는 빌더 함수의 인자로 주입받으므로 이 모듈 자체는 three 를 import 하지 않는다
 * (번들 lazy-load 유지 + 테스트 용이성). 새 프리미티브는 {@link PRIMITIVE_DEFS} 에
 * 항목 하나만 추가하면 툴 팔레트·생성·렌더가 자동 반영된다.
 */
import type {
  PrimitiveKind,
  PrimitiveParams,
  SceneNode,
  Vec3,
} from '@/lib/modeler/types';

import type * as THREE from 'three';

interface PrimitiveDef {
  /** i18n 키 일부(`panels.modeler.primitive.${labelKey}`). */
  labelKey: string;
  /** 기본 치수. */
  defaultParams: PrimitiveParams;
  /** 기본 색(#rrggbb). */
  defaultColor: string;
  /** three.BufferGeometry 빌더. THREE 모듈을 주입받는다. */
  build: (THREE_: typeof THREE, params: PrimitiveParams) => THREE.BufferGeometry;
}

const num = (value: number | undefined, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;

/** 종류별 정의. */
export const PRIMITIVE_DEFS: Record<PrimitiveKind, PrimitiveDef> = {
  box: {
    labelKey: 'box',
    defaultParams: {width: 1, height: 1, depth: 1},
    defaultColor: '#6366f1',
    build: (T, p) =>
      new T.BoxGeometry(num(p.width, 1), num(p.height, 1), num(p.depth, 1)),
  },
  plane: {
    labelKey: 'plane',
    defaultParams: {width: 4, depth: 4},
    defaultColor: '#94a3b8',
    build: (T, p) => {
      // XZ 평면(바닥)으로 눕힌다. PlaneGeometry 는 XY 평면이므로 -90° 회전.
      const geom = new T.PlaneGeometry(num(p.width, 4), num(p.depth, 4));
      geom.rotateX(-Math.PI / 2);
      return geom;
    },
  },
  cylinder: {
    labelKey: 'cylinder',
    defaultParams: {radius: 0.5, height: 1, radialSegments: 32},
    defaultColor: '#0ea5e9',
    build: (T, p) =>
      new T.CylinderGeometry(
        num(p.radius, 0.5),
        num(p.radius, 0.5),
        num(p.height, 1),
        Math.round(num(p.radialSegments, 32))
      ),
  },
  sphere: {
    labelKey: 'sphere',
    defaultParams: {radius: 0.5, widthSegments: 32},
    defaultColor: '#22c55e',
    build: (T, p) =>
      new T.SphereGeometry(
        num(p.radius, 0.5),
        Math.round(num(p.widthSegments, 32)),
        Math.round(num(p.widthSegments, 32) / 2)
      ),
  },
  cone: {
    labelKey: 'cone',
    defaultParams: {radius: 0.5, height: 1, radialSegments: 32},
    defaultColor: '#f59e0b',
    build: (T, p) =>
      new T.ConeGeometry(
        num(p.radius, 0.5),
        num(p.height, 1),
        Math.round(num(p.radialSegments, 32))
      ),
  },
};

/** 주어진 종류·파라미터로 지오메트리를 만든다. */
export function buildGeometry(
  THREE_: typeof THREE,
  kind: PrimitiveKind,
  params: PrimitiveParams
): THREE.BufferGeometry {
  return PRIMITIVE_DEFS[kind].build(THREE_, params);
}

/** 충돌 가능성이 낮은 노드 ID 생성. */
export function newNodeId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `node_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `node_${Math.random().toString(36).slice(2, 10)}`;
}

const ORIGIN: Vec3 = [0, 0, 0];
const UNIT: Vec3 = [1, 1, 1];

/** 종류 기본값으로 새 노드를 만든다. overrides 로 일부 속성을 덮어쓸 수 있다. */
export function createNode(
  kind: PrimitiveKind,
  overrides: Partial<SceneNode> = {}
): SceneNode {
  const def = PRIMITIVE_DEFS[kind];
  return {
    id: newNodeId(),
    name: kind,
    kind,
    position: ORIGIN,
    rotation: ORIGIN,
    scale: UNIT,
    color: def.defaultColor,
    params: {...def.defaultParams},
    visible: true,
    locked: false,
    ...overrides,
  };
}
