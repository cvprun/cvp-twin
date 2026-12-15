/**
 * `@cvprun/twin/core`: 씬 문서 · 바인딩 · 값 · 표시 계산 · 편집 판정 · 시뮬레이션 · 녹화 형식 · 파라메트릭 빌더와 내장
 * 카탈로그. React · three · DOM 을 쓰지 않아 Worker · CLI 에서도 가져온다(docs/guides/api.md ·
 * docs/guides/document-format.md).
 */

// 공유 타입 · 한도 상수 · zod 스키마(서버와 주고받는 꼴). 아래의 명시한 내보내기가 같은 이름을 덮는다:
// `TwinDocument` · `EMPTY_TWIN_DOCUMENT` 는 문서 모듈의 엄격한 v2 꼴, `TwinScenarioSpec` 은 시뮬레이션의 꼴이다.
export * from '@/types/twin';
export * from '@/schemas/twin';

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
  mergeSnapshot,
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
export {
  builtinTwinAsset,
  builtinTwinAssets,
  renderParametricSeedSql,
} from '@/lib/twin/parametric/seed';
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
export const VERSION = '0.3.1';
