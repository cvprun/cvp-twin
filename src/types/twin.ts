/**
 * 디지털 트윈 도메인 타입. 표는 `migrations/0005_twin.sql`, 입력 검사는 `src/shared/schemas/twin.ts` 다.
 * app.cvp.run 의 `types/twin.ts` · `types/twin-asset.ts` 에서 옮기되 바인딩 종류를 서버가 보관하는 값 채널과 화면
 * 이미지 둘로 바꿨다(docs/plans/twin-values-api-roadmap.md §4.3).
 */
import type {
  TwinBindingInput,
  TwinScreenImageTarget,
  TwinValueTarget,
} from '@/schemas/twin';

import type {UserSummary} from '@/types/users';

export type {
  TwinBindingInput,
  TwinScreenImageTarget,
  TwinValueTarget,
} from '@/schemas/twin';

// ── 바인딩 ────────────────────────────────────────────

/**
 * 노드 한 채널의 값이 어디서 오는가. 표의 CHECK 와 같다(migrations/0014_twin_values.sql).
 *
 * - `value`: 서버(값 저장소 DO)가 보관하는 값 채널. 사람(뷰어의 값 패널) · 장치(REST · CLI)가 별칭 키로 쓴다.
 *   아무도 쓰지 않았으면 `target.initial` 이다.
 * - `screen_image`: 값이 아니라 화면에 거는 이미지(`twin_screen_images`).
 */
export const TWIN_BINDING_KINDS = ['value', 'screen_image'] as const;
export type TwinBindingKind = (typeof TWIN_BINDING_KINDS)[number];

/** 값 채널의 입력 형태(뷰어의 값 패널 · 편집기). 없으면 처음 값의 자료형으로 정한다. */
export const TWIN_VALUE_INPUTS = ['number', 'toggle', 'text', 'select'] as const;
export type TwinValueInputKind = (typeof TWIN_VALUE_INPUTS)[number];

/** 바인딩 한 줄의 target. 종류와 짝을 이룬다. */
export type TwinBindingTarget = TwinValueTarget | TwinScreenImageTarget;

/** 값 → 표시의 사상(임계값 · 게이지 · 단위 · 자릿수 · 상태 이름). 형식은 화면의 `lib/twin/binding.ts` 가 해석한다. */
export type TwinBindingRules = Record<string, unknown>;

/** 저장된 바인딩. 종류와 target 이 짝을 이룬다. */
export type TwinBinding = TwinBindingInput & {id: string};

/** 씬 하나의 바인딩 상한. 교체 요청이 넘으면 413 `too_many_bindings` 다. */
export const TWIN_BINDINGS_MAX = 2000;
export const TWIN_NODE_ID_MAX = 64;
export const TWIN_SLOT_MAX = 64;
/** 표의 CHECK 와 같은 JSON 크기 상한(바이트가 아니라 글자 수). */
export const TWIN_TARGET_MAX = 4096;
export const TWIN_RULES_MAX = 16384;

// ── 값 채널 ───────────────────────────────────────────

/** 채널 하나의 값. 글자는 256자까지다. */
export type TwinChannelValue = number | boolean | string;
/** 채널의 자료형. 처음 값의 자료형이고, 쓰기는 이 자료형만 받는다(D10). */
export type TwinChannelType = 'number' | 'boolean' | 'string';

/** 별칭 키의 길이 상한. `<nodeId>.<slot>`(64 + 1 + 64)을 거의 담는다. */
export const TWIN_CHANNEL_KEY_MAX = 128;
/**
 * 별칭 키의 형식: 소문자 · 숫자 · `.` `_` `-`, 영숫자로 시작한다. 주소(`…/values/:key`)에 그대로 실린다. 표의
 * CHECK(GLOB)와 같아야 한다(src/worker/db/schema.test.ts 가 대조한다).
 */
export const TWIN_CHANNEL_KEY_PATTERN = /^[a-z0-9][a-z0-9._-]*$/;
/** 글자 값의 길이 상한. 표시용이라 짧다. */
export const TWIN_VALUE_TEXT_MAX = 256;
/** 끊김 기준(`staleAfterSec`)의 상한. 하루다. */
export const TWIN_STALE_AFTER_MAX_SEC = 86_400;
/** `PATCH …/values` 본문의 바이트 상한. */
export const TWIN_VALUES_BODY_MAX_BYTES = 1_048_576;
/** 쓰기 속도 제한: 씬 하나가 이 창(ms)에 받는 쓰기 수. 넘으면 429 다. */
export const TWIN_VALUES_WRITE_WINDOW_MS = 10_000;
export const TWIN_VALUES_WRITE_MAX_PER_WINDOW = 100;

/** `GET …/values` 의 채널 하나. `at` 이 null 이면 아무도 쓰지 않아 처음 값이다. */
export interface TwinValueReading {
  value: TwinChannelValue;
  /** 서버가 받은 시각(ISO 8601). */
  at: string | null;
}

/** `GET …/values`. `full` 이 false 면 `since` 뒤로 바뀐 채널만 실렸다. */
export interface TwinValuesSnapshot {
  /** 다음 변경분 읽기의 기준점(`<epoch>.<rev>`). */
  cursor: string;
  full: boolean;
  /** 서버 시각. 화면이 시계 차이를 보정한다. */
  now: string;
  values: Record<string, TwinValueReading>;
}

/** `GET …/values/:key`. */
export interface TwinValueEntry extends TwinValueReading {
  key: string;
}

export const TWIN_VALUE_REJECT_REASONS = ['unknown_key', 'type_mismatch'] as const;
export type TwinValueRejectReason = (typeof TWIN_VALUE_REJECT_REASONS)[number];

/** `PATCH …/values`. 모르는 키 · 자료형이 다른 값은 그 키만 거절하고 나머지는 반영한다(D9). */
export interface TwinValuesWriteResult {
  cursor: string;
  applied: number;
  rejected: {key: string; reason: TwinValueRejectReason}[];
}

// ── 씬 ────────────────────────────────────────────────

export const TWIN_SCENE_NAME_MAX = 200;
export const TWIN_SCENE_DESCRIPTION_MAX = 2000;
/** 씬 문서(JSON 직렬화)의 바이트 상한. 넘으면 413 `document_too_large` 다. */
export const TWIN_DOCUMENT_MAX_BYTES = 4 * 1024 * 1024;
/** 씬 썸네일(WebP · PNG)의 바이트 상한. */
export const TWIN_THUMBNAIL_MAX_BYTES = 512 * 1024;

/**
 * 씬 그래프 문서. 노드 형식은 화면의 `lib/twin/document.ts` 가 정의한다(교환 포맷 v2). 서버는 객체인지 ·
 * `nodes` 가 배열인지 · 크기만 본다.
 */
export interface TwinDocument {
  version: number;
  units?: 'meter';
  nodes: readonly unknown[];
}

/** 새 씬의 문서. */
export const EMPTY_TWIN_DOCUMENT: TwinDocument = {
  version: 2,
  units: 'meter',
  nodes: [],
};

/** 목록 정렬. `updated` = 최근 수정, `name` = 이름, `nodes` = 오브젝트 수(app.cvp.run 목록과 같다). */
export const TWIN_SCENE_SORTS = ['updated', 'name', 'nodes'] as const;
export type TwinSceneSort = (typeof TWIN_SCENE_SORTS)[number];

/** 목록 한 쪽의 크기. 서버가 쪽을 나눈다. */
export const TWIN_SCENE_PAGE_SIZE_DEFAULT = 25;
export const TWIN_SCENE_PAGE_SIZE_MAX = 100;

/** `GET /api/projects/:ref/twin/scenes` 의 한 줄. 문서 본문 대신 규모만 싣는다. */
export interface TwinScene {
  id: string;
  project_id: string;
  name: string;
  /** 주소 슬러그. 없으면 UUID 로만 연다. 링크는 `slug ?? id` 다. */
  slug: string | null;
  description: string;
  /** 문서 저장의 버전. 저장 요청의 `expectedVersion` 으로 되돌려 보낸다. */
  version: number;
  doc_bytes: number;
  node_count: number;
  binding_count: number;
  /** 썸네일이 있으면 그 갱신 표지(캐시 무효 `?v=`). 없으면 null 이다. */
  thumbnail_version: string | null;
  /** 만든 사람. 계정이 지워졌으면 null 이다. */
  created_by: UserSummary | null;
  created_at: string;
  updated_at: string;
}

/** `GET /api/projects/:ref/twin/scenes`. */
export interface TwinScenePage {
  items: TwinScene[];
  total: number;
}

/** `GET /api/projects/:ref/twin/scenes/:sceneRef`. 문서와 바인딩이 한 왕복에 온다 — 둘이 있어야 첫 프레임이 선다. */
export interface TwinSceneDetail extends TwinScene {
  document: TwinDocument;
  bindings: TwinBinding[];
}

/** `PUT …/scenes/:id/document` 의 성공 응답. */
export interface TwinDocumentSaved {
  version: number;
  updated_at: string;
  node_count: number;
}

// ── 각본 ──────────────────────────────────────────────

/** 각본 본문. 형식은 `twinScenarioSpecSchema`(화면은 `lib/twin/simulation.ts`)다. */
export type TwinScenarioSpecJson = Record<string, unknown>;

/** 각본 spec(JSON)의 글자 수 상한. */
export const TWIN_SCENARIO_SPEC_MAX = 256 * 1024;
/** 씬 하나의 각본 수 상한(원본 `create_twin_scenario`). */
export const TWIN_SCENARIOS_PER_SCENE_MAX = 200;

export interface TwinScenario {
  id: string;
  scene_id: string;
  project_id: string;
  name: string;
  description: string;
  spec: TwinScenarioSpecJson;
  created_by: UserSummary | null;
  created_at: string;
  updated_at: string;
}

// ── 기록 ──────────────────────────────────────────────

/** 세그먼트 하나(JSONL)의 바이트 상한. */
export const TWIN_SEGMENT_MAX_BYTES = 4 * 1024 * 1024;
/** 기록 하나의 세그먼트 수 상한(원본 `finalize_twin_recording`). */
export const TWIN_SEGMENTS_MAX = 100_000;
/** 기록 보존 기간. 일일 cron 이 이보다 오래된 기록을 지운다. */
export const TWIN_RECORDING_RETENTION_DAYS = 30;

/** 값 세그먼트는 R2 에 있고 여기엔 색인만 있다. */
export interface TwinRecording {
  id: string;
  scene_id: string;
  project_id: string;
  name: string;
  started_at: string;
  /** 진행 중이면 null 이다. 타임라인이 길이를 아는 근거다. */
  ended_at: string | null;
  segment_count: number;
  byte_size: number;
  sample_count: number;
  created_by: UserSummary | null;
  created_at: string;
  updated_at: string;
}

// ── 프로젝트 모델 ─────────────────────────────────────

/** 모델(GLB) 한 장의 바이트 상한. */
export const TWIN_MODEL_MAX_BYTES = 200 * 1024 * 1024;

/**
 * 모델의 발자국(meter). `minY` 는 가장 낮은 점이다 — 외부 CAD 는 원점을 방 한가운데에 두기도 해서, 바닥에
 * 앉히려면 내려받기 전에 알아야 한다.
 */
export interface TwinModelBBox {
  w?: number;
  h?: number;
  d?: number;
  minY?: number;
}

export interface TwinModel {
  id: string;
  project_id: string;
  name: string;
  /** 파일 이름(키의 마지막 조각). 내려받기는 `GET …/models/:id/content` 다. */
  file_name: string;
  byte_size: number;
  triangle_count: number;
  bbox: TwinModelBBox;
  created_by: UserSummary | null;
  created_at: string;
  updated_at: string;
}

/** 모델을 지우려는데 그 모델을 놓은 씬이 있다. `?force=1` 이면 그대로 지운다. */
export const TWIN_MODEL_IN_USE = 'model_in_use';

// ── 화면 이미지 ───────────────────────────────────────

/** 화면 이미지 형식. 표의 CHECK 와 같다. */
export const TWIN_SCREEN_IMAGE_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;
export type TwinScreenImageType = (typeof TWIN_SCREEN_IMAGE_TYPES)[number];
export const TWIN_SCREEN_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
/** 가로 · 세로 픽셀 상한. */
export const TWIN_SCREEN_IMAGE_MAX_SIDE = 16384;

/** `DELETE …/screen-images/:id` 의 응답. 지운 이미지를 가리키던 씬 수다(그 화면은 꺼진 채가 된다). */
export interface TwinScreenImageDeleted {
  referencing_scenes: number;
}

export interface TwinScreenImage {
  id: string;
  project_id: string;
  name: string;
  content_type: TwinScreenImageType;
  byte_size: number;
  width: number;
  height: number;
  created_by: UserSummary | null;
  created_at: string;
}

// ── 에셋 카탈로그(전역) ───────────────────────────────

/** 에셋 브라우저의 분류. 표의 CHECK 와 같다. */
export const TWIN_ASSET_CATEGORIES = [
  'machine',
  'robot',
  'conveyor',
  'storage',
  'vehicle',
  'infrastructure',
  'sensor',
  'prop',
  'person',
  'environment',
] as const;
export type TwinAssetCategory = (typeof TWIN_ASSET_CATEGORIES)[number];

/** `cc0` 는 외부 퍼블릭 도메인 저작물, `generated` 는 이 저장소의 코드가 만든 지오메트리다. */
export const TWIN_ASSET_LICENSES = ['cc0', 'generated'] as const;
export type TwinAssetLicense = (typeof TWIN_ASSET_LICENSES)[number];

/** 배치 전에 알아야 하는 발자국(meter). */
export interface TwinAssetBBox {
  w?: number;
  h?: number;
  d?: number;
}

/** 애니메이션의 용도 표. 바인딩 값을 어느 클립에 걸지 정한다. */
export interface TwinAssetAnimSlot {
  name: string;
  clip: string;
}

/** `GET /api/twin/assets` 의 한 줄. 씬 문서는 slug 로 에셋을 가리킨다. */
export interface TwinAsset {
  slug: string;
  name: string;
  category: TwinAssetCategory;
  tags: string[];
  author: string;
  source_url: string;
  license: TwinAssetLicense;
  is_parametric: boolean;
  builder_id: string | null;
  params_schema: Record<string, unknown>;
  /** GLB 가 있으면 true(내려받기는 `/api/twin/assets/:slug/model.glb`). 키는 내려보내지 않는다. */
  has_model: boolean;
  /** 썸네일이 있으면 그 갱신 표지(캐시 무효 `?v=`). 없으면 null 이다. */
  thumbnail_version: string | null;
  bbox: TwinAssetBBox;
  anim_slots: TwinAssetAnimSlot[];
  updated_at: string;
}

// ── 관리자: 카탈로그 썸네일 ───────────────────────────

/** `ok` = 객체가 있다, `missing` = 키가 없다(굽기), `dangling` = 키는 있는데 객체가 없다(다시 굽기). */
export type TwinThumbnailState = 'ok' | 'missing' | 'dangling';

/** `GET /api/admin/twin-assets/thumbnails/status`. 고아는 어느 행도 가리키지 않는 썸네일 객체의 키다. */
export interface TwinAssetThumbnailStatus {
  assets: Array<{
    slug: string;
    name: string;
    category: TwinAssetCategory;
    isParametric: boolean;
    thumbnailVersion: string | null;
    state: TwinThumbnailState;
  }>;
  orphans: string[];
  counts: {
    total: number;
    ok: number;
    missing: number;
    dangling: number;
    orphans: number;
  };
}

/** `PUT /api/admin/twin-assets/:slug/thumbnail`. */
export interface TwinAssetThumbnailSet {
  slug: string;
  thumbnail_version: string | null;
}
