/**
 * 내장 에셋의 모습 표지(`look`)를 계산한다. 시험 도구다(타입 빌드와 묶음에 들지 않는다).
 *
 * 구워 둔 썸네일이 지금의 빌더 · 재질 · 썸네일 설정으로 구운 것인지를 그림만 보고는 알 수 없다. 표지는 그림을 정하는
 * 재료의 지문이다. host 는 구울 때 표지를 그림과 함께 적어 두고, 나중에 지금의 표지와 다르면 다시 굽는다.
 *
 * 표지를 내려면 빌더를 실행해야 한다. 그래서 여기서 계산해 생성 파일(`catalog-rows.ts`)에 적어 두고, 실행할 때는
 * `builtinAssetLook(slug)` 이 적어 둔 값을 읽는다. 생성 파일이 지금의 계산과 같은지는 `catalog.test.ts` 가 본다.
 */
import {createHash} from 'node:crypto';

import {defaultParams} from '@/lib/twin/parametric/default-params';
import {materialOrder} from '@/lib/twin/parametric/geometry';
import {
  MATERIAL_COLORS,
  MATERIAL_EMISSIVE,
  MATERIAL_OPACITY,
  MATERIAL_SURFACE,
} from '@/lib/twin/parametric/materials';
import type {
  MaterialKey,
  MeshData,
  ParametricBuilder,
} from '@/lib/twin/parametric/types';
import {THUMBNAIL_STYLE} from '@/lib/twin/thumbnail-style';

/** 표지의 길이(16진 글자). SHA-256 의 앞 64 비트다. 113개가 우연히 겹칠 일이 없고 주소에 싣기에 짧다. */
export const LOOK_LENGTH = 16;

/** 위치는 0.1 mm, 법선은 1/1000 까지 본다. 그보다 작은 차이는 그림을 바꾸지 않고, 계산 순서만 바꿔도 생긴다. */
const POSITION_SCALE = 1e4;
const NORMAL_SCALE = 1e3;

/** 재질 키 하나가 그림에 주는 값(`geometry.ts` 의 `parametricMaterial` 이 읽는 것과 같다). */
export function materialLook(key: MaterialKey) {
  return {
    color: MATERIAL_COLORS[key],
    surface: MATERIAL_SURFACE[key],
    emissive: MATERIAL_EMISSIVE[key] ?? null,
    opacity: MATERIAL_OPACITY[key] ?? null,
  };
}

/** 표지의 재료를 바꿔 볼 때 쓴다(시험). 주지 않으면 지금의 재질 표와 썸네일 설정이다. */
export interface LookSources {
  materialOf?: (key: MaterialKey) => unknown;
  style?: unknown;
}

function quantized(values: Float32Array, scale: number): number[] {
  // `-0` 은 JSON 에서 `0` 으로 적히므로 부호가 다른 0 이 표지를 가르지 않는다.
  return Array.from(values, value => Math.round(value * scale));
}

/** 키를 정렬한 JSON. 객체에 키를 적은 순서가 달라도 같은 글자다. */
function stableJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableJson).join(',')}]`;
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entry]) => entry !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries
      .map(([key, entry]) => `${JSON.stringify(key)}:${stableJson(entry)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

/** 메시 하나의 표지. 재료는 메시(정점 · 법선 · 재질 구간 · 화면 · 환경) · 쓰인 재질의 값 · 썸네일 설정이다. */
export function lookOfMesh(mesh: MeshData, sources: LookSources = {}): string {
  const materialOf = sources.materialOf ?? materialLook;
  const materials: Record<string, unknown> = {};
  for (const key of materialOrder(mesh)) {
    materials[key] = materialOf(key);
  }
  const recipe = {
    mesh: {
      positions: quantized(mesh.positions, POSITION_SCALE),
      normals: quantized(mesh.normals, NORMAL_SCALE),
      groups: mesh.groups,
      screens: mesh.screens ?? null,
      environment: mesh.environment ?? null,
    },
    materials,
    style: sources.style ?? THUMBNAIL_STYLE,
  };
  return createHash('sha256')
    .update(stableJson(recipe))
    .digest('hex')
    .slice(0, LOOK_LENGTH);
}

/** 빌더 하나의 표지. 카탈로그의 카드와 같이 기본 매개변수로 지은 메시로 낸다. */
export function lookOf(builder: ParametricBuilder, sources?: LookSources): string {
  return lookOfMesh(builder.build(defaultParams(builder)), sources);
}
