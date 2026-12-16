import type {TwinDocument} from '@/lib/twin/document';
import type {TwinLimits} from '@/lib/twin/limits';
import type {TwinModelImport, TwinModelUploadProgress} from '@/lib/twin/model-import';
import type {TwinSample} from '@/lib/twin/recording';
import type {
  TwinBindingInput,
  TwinScenarioCreateInput,
  TwinScenarioUpdateInput,
} from '@/schemas/twin';
import type {
  TwinAsset,
  TwinBinding,
  TwinChannelValue,
  TwinDocumentSaved,
  TwinModel,
  TwinRecording,
  TwinScenario,
  TwinSceneDetail,
  TwinScreenImage,
  TwinScreenImageDeleted,
  TwinValueReading,
} from '@/types/twin';

/**
 * 디지털 트윈 뷰어 · 씬 편집기의 host 포트(docs/guides/host-port.md). 화면이 host 에서 받는 것은 이것뿐이다. 화면
 * 코드는 `host/hooks.ts` 의 같은 이름 훅을 부른다.
 *
 * `use` 로 시작하는 항목은 React 훅처럼 불린다(렌더마다 같은 순서). host 객체는 마운트되어 있는 동안 같은
 * 객체다(모듈 상수이거나 범위마다 만들어 `useMemo` 로 든 것). 그 밖의 항목은 `this` 없이 불린다. 훅을 돌려받는
 * 항목은 메서드 꼴로 적는다. 메서드의 인자는 양방향으로 맞춰 보므로 앱 훅의 인자 타입이 이 파일의 넓은 타입과
 * 달라도 묶을 수 있다.
 */

export interface HostQuery<T> {
  data: T | undefined;
  isLoading: boolean;
}

export interface HostMutation<V, R = unknown> {
  mutate(vars: V): void;
  mutateAsync(vars: V): Promise<R>;
  isPending: boolean;
}

/**
 * 목록 읽기(에셋 카탈로그 · 화면 그림). 실패(`isError`)와 다시 읽기(`refetch`)를 주면 화면이 다시 시도를 묻는다.
 * 메모리에서 읽는 host(내장 카탈로그 등)는 둘 다 주지 않는다.
 */
export interface TwinListQuery<T> extends HostQuery<readonly T[]> {
  isError?: boolean;
  refetch?(): unknown;
}

/**
 * 목록 읽기의 선택 인자. 목록을 쓸 화면이 아직 없을 때 화면이 읽기를 미룬다. 이 인자를 무시하는 host 는 화면을 열
 * 때 읽는다(동작은 같고 요청이 하나 이르다).
 */
export interface TwinListOptions {
  /** 거짓이면 읽지 않는다(`data` 는 `undefined`, `isLoading` 은 거짓). 기본은 참이다. */
  enabled?: boolean;
}

/**
 * 씬 읽기. `data` 는 받기 전이면 `undefined`, 없는 씬이면 `null` 이다(읽기 실패와 갈린다). 실패와 다시 읽기(저장
 * 충돌 뒤 "다시 불러오기")가 있다.
 */
export interface TwinSceneQuery extends HostQuery<TwinSceneDetail | null> {
  isError: boolean;
  error: unknown;
  refetch(): Promise<{data?: TwinSceneDetail | null}>;
}

/**
 * 채널 값. 화면이 읽는 것은 이 둘뿐이다. 값을 받아 오는 방법(전부 · 변경분 · 기준점 · 밀어 넣기)은 host 의 것이라
 * 여기에 없다. host 는 자기 캐시의 객체를 그대로 넘겨도 된다(더 넓어도 된다).
 */
export interface TwinValuesData {
  /**
   * 별칭 키 → 값 · 받은 시각. 한 번도 쓰지 않은 채널은 없거나 `at` 이 `null` 이다. 값과 `at` 이 같은 채널은 앞의
   * 객체를 그대로 두고, 바뀐 것이 없으면 이 객체도 앞의 것이어야 한다(화면이 그 참조로 다시 그릴지 정한다).
   */
  values: Readonly<Record<string, TwinValueReading>>;
  /** 서버 시각 − 이 컴퓨터의 시각(ms). 끊김 판정 · 갱신 시각을 서버 시각으로 잰다. */
  offsetMs: number;
}

export interface TwinValuesQuery extends HostQuery<TwinValuesData> {
  isError: boolean;
}

/** 값 쓰기. `null` 은 처음 값으로 되돌린다. */
export type TwinValuesPatch = Record<string, TwinChannelValue | null>;

/** 값 쓰기의 결과. */
export interface TwinValuesWriteOutcome {
  /**
   * 반영하지 못한 키(모르는 키 · 자료형이 다른 값 등). 나머지는 반영됐다. 없으면 빈 목록이다. host 는 더 넓은
   * 항목(거절한 까닭 등)을 넘겨도 된다.
   */
  rejected: readonly {key: string}[];
}

/** 사용자 설정(시간대 · 시각 형식)에 맞춘 시각 표시. */
export interface TwinDateTimeFormat {
  formatTime(value: Date | string | number | null | undefined): string;
  /** `<time dateTime>` 속성용 ISO 문자열. 읽을 수 없으면 빈 문자열. */
  toISOString(value: Date | string | number | null | undefined): string;
}

/** 문서 저장의 입력. `expectedVersion` 은 읽은 버전이다(그사이 남이 저장했으면 거절된다). */
export interface TwinSaveDocumentInput {
  sceneId: string;
  expectedVersion: number;
  document: TwinDocument;
}

/**
 * 받는 쪽(host 의 저장소)이 정한 올리기 한도. 준 항목만 기본값을 바꾼다(`TWIN_DEFAULT_LIMITS`).
 */
export type TwinHostLimits = Partial<TwinLimits>;

/**
 * 선택 묶음: 씬 썸네일. 편집기가 저장할 때 캔버스를 찍어 올린다(문서 저장 뒤, 실패는 저장을 막지 않는다). 빼면
 * 찍지 않는다.
 */
export interface TwinThumbnailFeature {
  /** `dataUrl` 은 `image/webp` 또는 `image/png` 의 data URL 이다. */
  save(sceneId: string, dataUrl: string): Promise<void>;
}

/** 모델 가져오기의 입력. 검사(`inspectGlb`)와 발자국 계산은 라이브러리가 끝냈다. */
export interface TwinImportModelInput extends TwinModelImport {
  onProgress?: (progress: TwinModelUploadProgress) => void;
  signal?: AbortSignal;
}

/** 선택 묶음: 올린 GLB. 빼면 편집기에 모델 탭 · 가져오기가 없다. */
export interface TwinModelsFeature {
  useModels(): HostQuery<readonly TwinModel[]>;
  /**
   * 올린 모델의 주소(`modelContentUrl`)가 목록과 상관없이 `modelId` · `key` 만으로 정해지면 참으로 둔다. 참이면
   * 주소 함수는 목록을 따라 바뀌지 않고, 목록을 그리지 않는 화면(뷰어)은 `useModels` 를 부르지 않는다. 없거나
   * 거짓이면 목록이 바뀔 때마다 캔버스가 주소를 다시 묻는다(주소가 올린 뒤에야 생기는 host 에 맞다).
   */
  stableContentUrl?: boolean;
  useImportModel(): HostMutation<TwinImportModelInput, TwinModel>;
  useUpdateModel(): HostMutation<{modelId: string; name: string}, TwinModel>;
  /** 씬에 놓인 모델이면 거절한다(`modelInUse` 가 읽는다). 화면이 확인을 받고 `force` 로 다시 부른다. */
  useDeleteModel(): HostMutation<{modelId: string; force?: boolean}>;
  /** 삭제 거절이 "씬에 놓여 있다" 이면 그 씬 수. 아니면 null. */
  modelInUse(error: unknown): {scenes: number} | null;
}

/** 화면 그림 올리기의 입력. 크기는 라이브러리가 읽었다(`readScreenImageFile`). */
export interface TwinUploadScreenImageInput {
  file: Blob;
  name: string;
  width: number;
  height: number;
}

/** 선택 묶음: 화면(스크린) 노드에 넣는 그림. 빼면 화면 바인딩 · 그림 서랍이 없다. */
export interface TwinScreenImagesFeature {
  /** 편집기는 노드의 데이터 연결을 처음 펼칠 때까지 `enabled: false` 로 부른다. */
  useScreenImages(options?: TwinListOptions): TwinListQuery<TwinScreenImage>;
  useUploadScreenImage(): HostMutation<TwinUploadScreenImageInput, TwinScreenImage>;
  /** 결과는 그 그림을 걸었던 씬 수다. */
  useDeleteScreenImage(): HostMutation<string, TwinScreenImageDeleted>;
  /** 그림의 주소. `null` 이면 그 화면은 꺼진 채다. */
  imageUrl(imageId: string): string | null;
}

/** 선택 묶음: 시나리오(값을 시간에 따라 흘리는 각본). 빼면 뷰어의 시나리오 UI 가 없다. */
export interface TwinScenariosFeature {
  useScenarios(sceneId: string): HostQuery<readonly TwinScenario[]>;
  useCreateScenario(
    sceneId: string
  ): HostMutation<TwinScenarioCreateInput, TwinScenario>;
  useUpdateScenario(
    sceneId: string
  ): HostMutation<{scenarioId: string; input: TwinScenarioUpdateInput}, TwinScenario>;
  useDeleteScenario(sceneId: string): HostMutation<string>;
}

/**
 * 선택 묶음: 녹화(라이브 값을 시점마다 적고 되감는다). 빼면 녹화 · 다시 보기 UI 가 없다. 조각(segment)은 번호가
 * 곧 순서다. 같은 번호를 다시 올려도 안전해야 한다(재시도).
 */
export interface TwinRecordingsFeature {
  useRecordings(sceneId: string): HostQuery<readonly TwinRecording[]>;
  /** 기록을 시작한다. 인자는 이름이다. */
  useCreateRecording(sceneId: string): HostMutation<string, TwinRecording>;
  useDeleteRecording(sceneId: string): HostMutation<string>;
  putSegment(
    recordingId: string,
    index: number,
    samples: readonly TwinSample[]
  ): Promise<void>;
  /** 조각 하나. 없으면(아직 올라오지 않았으면) null 이다. */
  getSegment(recordingId: string, index: number): Promise<readonly TwinSample[] | null>;
  /** 기록을 닫는다(끝난 시각을 적는다). */
  finalize(recordingId: string): Promise<void>;
}

export interface TwinHost {
  /** 씬 행 · 문서 · 바인딩. */
  useScene(sceneId: string): TwinSceneQuery;
  /** 쓸 수 있는가. 거짓이면 편집기는 읽기 전용이고 뷰어는 값 쓰기 · 시나리오 저장 · 녹화를 막는다. */
  useWritable(sceneId: string): boolean;
  /** 채널 값. 값 바인딩이 없으면 `enabled` 가 거짓이다(읽지 않는다). */
  useValues(sceneId: string, options: {enabled: boolean}): TwinValuesQuery;
  /**
   * 채널 값을 쓴다. 훅이 아니다(화면을 떠난 뒤에도 남은 쓰기를 보낸다). 받은 값을 그대로 한 번 보내고, 쓰지 못하면
   * 던진다. 쓰기를 묶고(슬라이더를 끄는 동안 쏟아지지 않게) 답을 기다리는 동안 쓴 값을 먼저 그리는 일은
   * 라이브러리가 한다. host 는 반영된 값이 `useValues` 에 보이게만 하면 된다(자기 캐시에 넣거나 다시 읽는다).
   */
  writeValues(
    sceneId: string,
    values: TwinValuesPatch
  ): Promise<TwinValuesWriteOutcome>;
  /** 에셋 카탈로그. 카탈로그가 없는 host 는 `builtinTwinAssets()` 를 돌려준다. */
  useAssets(): TwinListQuery<TwinAsset>;
  /** 카탈로그 에셋의 GLB 주소. `null` 이면 빌더로 그리거나 자리 표시다. */
  assetModelUrl(slug: string): string | null;
  /**
   * 카탈로그 에셋의 썸네일 주소(구워 둔 그림). `null` 이면 파라메트릭 에셋은 브라우저가 그 자리에서 한 번 그려
   * 메모리에 두고, 그 밖은 자리 표시 도형이다. 나중에 주소를 주면 그 그림을 쓴다.
   *
   * 인자는 `useAssets` 가 준 객체 그대로다. host 가 더 넓은 행을 주었으면 그 열(썸네일의 갱신 표지 등)을 읽어도
   * 된다.
   */
  assetThumbnailUrl(asset: TwinAsset): string | null;
  /** 올린 GLB 의 주소. `null` 이면 자리 표시로 그린다. */
  modelContentUrl(model: {modelId: string; key: string}): string | null;
  useFormatDateTime(): TwinDateTimeFormat;
  /** 오류를 사람이 읽을 문구로. */
  errorText(error: unknown): string;
  /** 문서 저장. 충돌은 던진다(`saveConflict` 가 읽는다). */
  useSaveDocument(): HostMutation<TwinSaveDocumentInput, TwinDocumentSaved>;
  /** 씬의 바인딩을 통째로 바꾼다. */
  useReplaceBindings(): HostMutation<
    {sceneId: string; bindings: TwinBindingInput[]},
    TwinBinding[]
  >;
  /** 저장 실패가 "그사이 남이 저장했다" 이면 서버의 지금 버전. 아니면 null. */
  saveConflict(error: unknown): {version: number} | null;
  /**
   * 받는 쪽이 정한 올리기 한도. 주면 올리기 전 검사가 그 값으로 거르고 거절 문구가 그 값을 적는다. 빼거나 일부만
   * 주면 나머지는 기본값이다(모델 200 MiB · 화면 그림 10 MiB · 16384 px).
   */
  limits?: TwinHostLimits;
  /** 선택 묶음. 없으면 그 기능을 끈다(docs/guides/host-port.md "선택 묶음"). */
  thumbnail?: TwinThumbnailFeature;
  models?: TwinModelsFeature;
  screenImages?: TwinScreenImagesFeature;
  scenarios?: TwinScenariosFeature;
  recordings?: TwinRecordingsFeature;
}
