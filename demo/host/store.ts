/**
 * 데모 앱의 메모리 스토어(docs/guides/demo-app.md). 서버 · 저장소가 없다. 새로 고치면 사라진다. 상태는 바꿀
 * 때마다 새 객체로 갈아 끼운다(`useSyncExternalStore` 가 참조로 바뀜을 안다).
 */
import type {
  TwinModel,
  TwinRecording,
  TwinSample,
  TwinScenario,
  TwinSceneDetail,
  TwinScreenImage,
  TwinValueReading,
} from '@cvprun/twin/core';

export interface Store<S> {
  getState(): S;
  setState(update: (state: S) => S): void;
  subscribe(listener: () => void): () => void;
}

export function createStore<S>(initial: S): Store<S> {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    setState(update) {
      const next = update(state);
      if (next === state) return;
      state = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** 데모의 씬 id. 씬은 하나뿐이다. */
export const SCENE_ID = 'demo-scene';
/** 데모의 프로젝트 id(행의 `project_id`). */
export const PROJECT_ID = 'demo';

export interface DemoState {
  /** 지금 연 씬. 없으면 빈 화면이다. */
  scene: TwinSceneDetail | null;
  /** 채널 값(`key` → 값 · 받은 시각). */
  values: Record<string, TwinValueReading>;
  /** 놓은 GLB. id 는 파일 내용의 SHA-256 앞부분이다. */
  models: TwinModel[];
  /** 모델 id → 파일의 object URL. 내보낸 씬을 다시 열면 행은 없고 노드만 남는다(자리 표시). */
  modelUrls: Record<string, string>;
  screenImages: TwinScreenImage[];
  /** 그림 id → 파일의 object URL. */
  imageUrls: Record<string, string>;
  scenarios: TwinScenario[];
  recordings: TwinRecording[];
  /** 녹화 id → 조각(번호가 곧 순서). */
  segments: Record<string, (readonly TwinSample[])[]>;
  /** 편집기가 저장할 때 찍은 씬 그림(data URL). */
  thumbnail: string | null;
  /** 마지막 내보내기 뒤에 바뀐 것이 있는가. 참이면 떠날 때 · 다른 씬을 열 때 묻는다. */
  dirtySinceExport: boolean;
  /** 씬을 새로 열 때마다 오른다. 앱이 화면의 `key` 에 넣어 다시 그린다. */
  revision: number;
}

export const EMPTY_STATE: DemoState = {
  scene: null,
  values: {},
  models: [],
  modelUrls: {},
  screenImages: [],
  imageUrls: {},
  scenarios: [],
  recordings: [],
  segments: {},
  thumbnail: null,
  dirtySinceExport: false,
  revision: 0,
};

/** 앱이 쓰는 하나뿐인 스토어. 시험은 `createStore` 로 따로 만든다. */
export const demoStore = createStore<DemoState>(EMPTY_STATE);
