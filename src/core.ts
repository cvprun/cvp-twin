/**
 * `@cvprun/twin/core`: 씬 문서 · 바인딩 · 값 · 표시 계산 · 편집 판정 · 시뮬레이션 · 녹화 형식 · 파라메트릭 빌더와 내장
 * 카탈로그. React · three · DOM 을 쓰지 않아 Worker · CLI 에서도 가져온다(docs/guides/api.md ·
 * docs/guides/document-format.md).
 */

// 도메인 타입 · 한도 상수 · zod 스키마(문서 · 바인딩 · 채널 값 · 시나리오 · host 포트가 주고받는 행). REST 계약
// (목록의 쪽 · 정렬, 만들기 · 고치기 입력, 올리기 서명, 서버 한도)은 host 의 것이라 내지 않는다.
export * from '@/types/twin';
export * from '@/schemas/twin';
// 모델 이름의 길이 상한(모델 가져오기 창의 이름 칸). 씬 이름 상한과 같은 값이지만, host 가 모델 이름을 따로 검사하므로
// 이름을 붙여 낸다.
export {TWIN_MODEL_NAME_MAX} from '@/constants/twin';

// 올리기 한도(host 가 포트의 `limits` 로 준다. 주지 않은 항목의 기본값과 문구에 넣을 글자).
export {
  TWIN_DEFAULT_LIMITS,
  byteLimitText,
  countLimitText,
  resolveTwinLimits,
  type TwinLimits,
} from '@/lib/twin/limits';

// 씬 문서 v2
export {
  EMPTY_TWIN_DOCUMENT,
  createTwinNode,
  parseTwinDocument,
  referencedAssetSlugs,
  serializeTwinDocument,
  type TwinDocument,
  type TwinNode,
  type TwinNodeSource,
} from '@/lib/twin/document';
// 새 씬의 첫 노드(하늘 · 지면). 묶음(`environment/index.ts`)이 아니라 파일에서 직접 가져와 core 경계를 좁게 둔다.
export {defaultTwinNodes} from '@/lib/twin/environment/defaults';
export type {
  NodeTransform,
  PrimitiveKind,
  PrimitiveParams,
  TransformMode,
  Vec3,
} from '@/lib/modeler/types';

// 바인딩 규칙 평가
export {
  STATUS_COLORS,
  defaultTarget,
  defaultValueTarget,
  evaluateBinding,
  isTargetComplete,
  parseDisplayRules,
  valueInputKind,
  worstStatus,
  type TwinDisplayRules,
  type TwinGaugeRules,
  type TwinReading,
  type TwinStatus,
  type TwinThresholdRules,
} from '@/lib/twin/binding';

// 값
export {
  valueKey,
  type TwinDataSnapshot,
  type TwinProviderMode,
  type TwinProviderStatus,
  type TwinValueMap,
} from '@/lib/twin/provider';
export {
  channelKeyProblems,
  channelTypeOf,
  defaultChannelKey,
  isChannelKey,
  staleKeysAt,
  type ChannelKeyProblem,
} from '@/lib/twin/values';

// 표시 계산(뷰어): 읽기 · 상태색 · 움직임 · 값 패널의 줄
export {
  STATUS_EMISSIVE,
  nodeAnimations,
  nodeReadings,
  statusEmissiveOf,
  valueEntriesOf,
  type TwinNodeAnimation,
  type TwinNodeReading,
  type TwinValueBindingEntry,
} from '@/lib/twin/readings';

// 편집기의 바인딩 판정과 놓기
export {
  bindingSummaryOf,
  bindingsReadyToSave,
  liveBindings,
  type NodeBindingSummary,
} from '@/lib/twin/editor-bindings';
export {
  assetNodeSource,
  modelNodePlacement,
  type TwinNodePlacement,
} from '@/lib/twin/placement';

// 시뮬레이션
export {
  EMPTY_SCENARIO,
  parseScenario,
  scenarioKeys,
  scenarioValuesAt,
  type TwinScenarioEvent,
  type TwinScenarioSpec,
} from '@/lib/twin/simulation';
export {hashedRandom, keyHash, noiseAt} from '@/lib/twin-noise';

// 녹화 형식
export {
  buildTimeline,
  decodeSegment,
  diffValues,
  encodeSegment,
  sampleAt,
  segmentKey,
  timelineKeys,
  type TwinSample,
  type TwinTimeline,
} from '@/lib/twin/recording';

// 파라메트릭 빌더와 내장 카탈로그
export {
  PARAMETRIC_BUILDERS,
  buildParametric,
  defaultParams,
  getParametricBuilder,
  resolveParams,
} from '@/lib/twin/parametric';
export {meshBounds} from '@/lib/twin/parametric/mesh';
export {builtinAssetLook, builtinTwinAssets} from '@/lib/twin/parametric/catalog';
export {builtinTwinAsset} from '@/lib/twin/parametric/seed';
export type {
  AnimChannel,
  AnimChannelKind,
  MaterialKey,
  MeshAnchor,
  MeshBounds,
  MeshData,
  MeshGroup,
  ParamDef,
  ParamValues,
  ParametricBuilder,
} from '@/lib/twin/parametric/types';

/** 패키지 버전. */
export const VERSION = '0.7.0';
