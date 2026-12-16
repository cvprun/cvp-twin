/**
 * GLB 임포트 — 검사와 올릴 입력 만들기. 올리기는 host 포트(`models.useImportModel`)가 한다.
 *
 * **원본을 바꾸지 않는다.** 압축·최적화를 브라우저에서 하려면 gltf-transform 과
 * meshoptimizer 를 번들에 들여야 하고, 그러면 사용자가 CAD 에서 내보낸 파일과
 * 서버에 있는 파일이 달라진다. 대신 받아들일 수 없는 파일을 **올리기 전에**
 * 가려내고, 무거운 파일은 사용자가 CAD 나 `gltf-transform` 으로 줄이도록 안내한다.
 *
 * 검사를 브라우저가 하는 이유는 하나뿐이다 — 워커에는 WebGL 도 파서도 없다.
 * 그래서 "받아 보니 안 그려지는 파일" 을 서버에 남기지 않으려면 여기가 유일한
 * 자리다.
 */
import {resolveTwinLimits, type TwinLimits} from '@/lib/twin/limits';
import type {TwinModelBBox} from '@/types/twin';

/**
 * 삼각형 수의 상한. 브라우저가 그릴 수 있는가의 판정이라 라이브러리가 든다. 파일 크기의 상한은 받는 쪽이 정하므로
 * 여기에 없다(`TwinLimits.modelMaxBytes`).
 */
export const MODEL_LIMITS = {
  /** 넘으면 경고만 — 씬에 한 장만 놓는다면 감당할 수 있다. */
  warnTriangles: 500_000,
  /** 넘으면 거부 — 이 정도면 씬 하나가 이 파일 때문에 열리지 않는다. */
  maxTriangles: 3_000_000,
} as const;

/** 가져올 수 없는 이유. 화면이 i18n 키(`import.reject.*`)로 옮긴다. */
export type GlbRejectReason =
  /** 확장자가 .glb 가 아니다(사이드카 .gltf + .bin 은 파일이 여럿이다). */
  | 'notGlb'
  /** 매직이 `glTF` 가 아니거나 버전이 2 가 아니다. */
  | 'notBinaryGltf'
  /** 파일이 한도(`modelMaxBytes`, 기본 200 MiB)를 넘는다. */
  | 'tooLarge'
  /** Draco 압축 — 디코더 WASM 을 배포하지 않으므로 뷰어가 못 읽는다. */
  | 'draco'
  /** KTX2/Basis 텍스처 — 같은 이유. */
  | 'ktx2'
  /** 삼각형이 너무 많다. */
  | 'tooManyTriangles'
  /** 파싱 자체가 실패했다. */
  | 'parseFailed';

/** 가져올 수는 있지만 알려 줄 것. */
export type GlbWarning =
  /** 삼각형이 많다 — 씬에 여러 장 놓으면 느려진다. */
  | 'heavy'
  /** 치수가 수백 m 를 넘는다 — mm 단위로 저장된 파일일 가능성이 높다. */
  | 'unitSuspect'
  /** 애니메이션 클립이 들어 있다 — 트윈은 아직 그것을 돌리지 않는다. */
  | 'animationsIgnored';

export interface GlbInspection {
  ok: boolean;
  reasons: GlbRejectReason[];
  warnings: GlbWarning[];
  bbox: TwinModelBBox;
  triangles: number;
  byteSize: number;
  /** 미리보기 렌더에 그대로 쓴다. 거부된 파일에는 없다. */
  scene?: unknown;
}

/** GLB 헤더는 12바이트다 — magic(4) + version(4) + length(4). */
const GLB_HEADER_BYTES = 12;
const GLB_MAGIC = 0x46546c67; // 'glTF' little-endian

/** 단위 의심 임계. 공장동 하나가 500 m 를 넘는 일은 드물다. */
const UNIT_SUSPECT_METERS = 500;

/** 배율 선택지. mm·cm·inch 로 저장된 CAD 산출물을 m 로 되돌린다. */
export const UNIT_SCALES = [1, 0.001, 0.01, 0.0254] as const;
export type UnitScale = (typeof UNIT_SCALES)[number];

function readJsonChunk(buffer: ArrayBuffer): Record<string, unknown> | null {
  if (buffer.byteLength < GLB_HEADER_BYTES + 8) {
    return null;
  }
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== GLB_MAGIC || view.getUint32(4, true) !== 2) {
    return null;
  }
  const chunkLength = view.getUint32(GLB_HEADER_BYTES, true);
  const start = GLB_HEADER_BYTES + 8;
  const end = Math.min(start + chunkLength, buffer.byteLength);
  try {
    const text = new TextDecoder().decode(new Uint8Array(buffer, start, end - start));
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter(item => typeof item === 'string') : [];
}

function rejected(
  reasons: GlbRejectReason[],
  warnings: GlbWarning[],
  byteSize: number
): GlbInspection {
  return {ok: false, reasons, warnings, bbox: {}, triangles: 0, byteSize};
}

/**
 * 파일을 열어 보고 받아들일 수 있는지 판정한다.
 *
 * JSON 청크를 먼저 읽어 **필수 확장**을 본다. Draco·KTX2 는 `extensionsUsed` 에만
 * 있으면 폴백 버퍼가 함께 실려 있어 로더가 읽지만, `extensionsRequired` 에 있으면
 * 디코더 없이는 아무것도 나오지 않는다 — 올려 두면 "가져왔는데 안 보이는 모델" 이
 * 된다.
 *
 * `limits` 는 파일 크기의 상한이다. host 가 포트의 `limits` 로 준 값을 넘긴다. 없으면 기본값(200 MiB)이다.
 */
export async function inspectGlb(
  file: File,
  limits?: Pick<Partial<TwinLimits>, 'modelMaxBytes'>
): Promise<GlbInspection> {
  const {modelMaxBytes} = resolveTwinLimits(limits);
  const reasons: GlbRejectReason[] = [];
  const warnings: GlbWarning[] = [];

  if (!/\.glb$/i.test(file.name)) {
    reasons.push('notGlb');
  }
  if (file.size > modelMaxBytes) {
    reasons.push('tooLarge');
  }
  // 여기서 끊는다 — 한도를 넘는 파일을 통째로 메모리에 올려 볼 이유가 없다.
  if (reasons.length > 0) {
    return rejected(reasons, warnings, file.size);
  }

  const buffer = await file.arrayBuffer();
  const json = readJsonChunk(buffer);
  if (!json) {
    return rejected(['notBinaryGltf'], warnings, file.size);
  }

  const required = stringArray(json.extensionsRequired);
  if (required.includes('KHR_draco_mesh_compression')) {
    reasons.push('draco');
  }
  if (required.includes('KHR_texture_basisu')) {
    reasons.push('ktx2');
  }
  if (reasons.length > 0) {
    return rejected(reasons, warnings, file.size);
  }

  if (Array.isArray(json.animations) && json.animations.length > 0) {
    warnings.push('animationsIgnored');
  }

  const THREE = await import('three');
  const {GLTFLoader} = await import('three/addons/loaders/GLTFLoader.js');
  const loader = new GLTFLoader();

  // 카탈로그 로더와 같은 정책 — meshopt 만 붙인다. Draco 는 위에서 거부했다.
  if (stringArray(json.extensionsUsed).includes('EXT_meshopt_compression')) {
    const {MeshoptDecoder} =
      await import('three/addons/libs/meshopt_decoder.module.js');
    loader.setMeshoptDecoder(MeshoptDecoder);
  }

  let scene: import('three').Object3D;
  try {
    const gltf = await loader.parseAsync(buffer, '');
    scene = gltf.scene;
  } catch {
    return rejected(['parseFailed'], warnings, file.size);
  }

  let triangles = 0;
  scene.traverse(child => {
    const mesh = child as import('three').Mesh;
    if (!mesh.isMesh || !mesh.geometry) {
      return;
    }
    const geometry = mesh.geometry;
    const count = geometry.index
      ? geometry.index.count
      : (geometry.getAttribute('position')?.count ?? 0);
    triangles += Math.floor(count / 3);
  });

  if (triangles > MODEL_LIMITS.maxTriangles) {
    return rejected(['tooManyTriangles'], warnings, file.size);
  }
  if (triangles > MODEL_LIMITS.warnTriangles) {
    warnings.push('heavy');
  }

  const box = new THREE.Box3().setFromObject(scene);
  const size = box.getSize(new THREE.Vector3());
  const bbox: TwinModelBBox = box.isEmpty()
    ? {}
    : {w: round(size.x), h: round(size.y), d: round(size.z), minY: round(box.min.y)};

  if (Math.max(size.x, size.y, size.z) > UNIT_SUSPECT_METERS) {
    warnings.push('unitSuspect');
  }

  return {ok: true, reasons, warnings, bbox, triangles, byteSize: file.size, scene};
}

function round(value: number): number {
  return Number.isFinite(value) ? Math.round(value * 1000) / 1000 : 0;
}

/** 제어문자. 키에 들어가면 URL 과 S3 키가 함께 망가진다. */
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/g;

/**
 * 파일명을 키 한 조각으로 정제한다.
 *
 * 결과는 `[^/]{1,200}\.glb` 꼴이다(경로 구분자가 없고 200자 안이며 `.glb` 로 끝난다). 놓은 노드의 `key` 가 되는
 * 이름이라 host 의 저장소가 이 꼴만 받아도 통과한다.
 */
export function sanitizeModelFileName(raw: string): string {
  let name = raw.normalize('NFC').replace(CONTROL_CHARS, '');
  name = name.replace(/[/\\]/g, '_');
  name = name.replace(/^\.+/, '').trim();
  name = name.replace(/\.glb$/i, '');
  if (!name) {
    name = 'model';
  }
  // `.glb` 네 글자를 남길 자리를 빼고 자른다.
  return `${name.slice(0, 196)}.glb`;
}

/** 파일명에서 확장자를 뗀 표시 이름. */
export function defaultModelName(fileName: string): string {
  return fileName.replace(/\.glb$/i, '').trim() || 'model';
}

/** 올리기의 진행(바이트). */
export interface TwinModelUploadProgress {
  loaded: number;
  total: number;
}

/** host 가 올릴 것: 파일과 이름 · 삼각형 수 · 발자국(twin.cvp.run 의 모델 올리기 본문과 같다). */
export interface TwinModelImport {
  file: File;
  /** 라이브러리에 보일 이름. */
  name: string;
  triangleCount: number;
  bbox: TwinModelBBox;
}

/**
 * 검사를 통과한 파일로 올릴 입력을 만든다. 이름을 비우면 파일명(확장자 제거)이다. twin.cvp.run 의
 * `importTwinModel` 에서 올리기(멀티파트)를 떼어 host 포트로 넘겼다.
 */
export function modelImportOf(
  file: File,
  inspection: GlbInspection,
  name?: string
): TwinModelImport {
  return {
    file,
    name: name?.trim() || defaultModelName(file.name),
    triangleCount: inspection.triangles,
    bbox: inspection.bbox,
  };
}
