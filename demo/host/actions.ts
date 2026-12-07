/**
 * 데모 스토어를 바꾸는 일(docs/guides/demo-app.md). host(`host.ts`)와 앱(파일 받기 · 새 씬 · 내보내기)이 함께
 * 부른다. 내보내기에 들어가는 것(문서 · 바인딩 · 값 · 시나리오)을 바꾸면 `dirtySinceExport` 를 세운다.
 */
import {
  EMPTY_TWIN_DOCUMENT,
  parseTwinDocument,
  type TwinBinding,
  type TwinBindingInput,
  type TwinChannelValue,
  type TwinDocument,
  type TwinDocumentSaved,
  type TwinModel,
  type TwinModelBBox,
  type TwinRecording,
  type TwinSample,
  type TwinScenario,
  type TwinScenarioCreateInput,
  type TwinScenarioUpdateInput,
  type TwinSceneDetail,
  type TwinScreenImage,
} from '@cvprun/twin/core';

import {
  EMPTY_STATE,
  PROJECT_ID,
  SCENE_ID,
  type DemoState,
  type Store,
} from '~/host/store';
import type {TwinFile} from '~/intake/export';

/** host 가 던지는 오류. 화면은 `saveConflict` · `modelInUse` 로 읽는다. */
export class DemoHostError extends Error {
  constructor(
    readonly code:
      'not_found' | 'scene_conflict' | 'model_in_use' | 'segment_out_of_order',
    readonly detail: Record<string, number> = {}
  ) {
    super(code);
  }
}

const now = () => new Date().toISOString();
const uuid = () => crypto.randomUUID();

/** 메모리의 파일 주소를 모두 놓는다. */
function revokeAll(state: DemoState) {
  for (const url of [
    ...Object.values(state.modelUrls),
    ...Object.values(state.imageUrls),
  ]) {
    URL.revokeObjectURL(url);
  }
}

function sceneRow(
  name: string,
  document: TwinDocument,
  bindings: TwinBinding[]
): TwinSceneDetail {
  const at = now();
  return {
    id: SCENE_ID,
    project_id: PROJECT_ID,
    name,
    slug: null,
    description: '',
    version: 1,
    doc_bytes: 0,
    node_count: document.nodes.length,
    binding_count: bindings.length,
    thumbnail_version: null,
    created_by: null,
    created_at: at,
    updated_at: at,
    document,
    bindings,
  };
}

function scenarioRow(input: {
  name: string;
  description?: string;
  spec: unknown;
}): TwinScenario {
  const at = now();
  return {
    id: uuid(),
    scene_id: SCENE_ID,
    project_id: PROJECT_ID,
    name: input.name,
    description: input.description ?? '',
    spec: input.spec as TwinScenario['spec'],
    created_by: null,
    created_at: at,
    updated_at: at,
  };
}

/** 빈 씬을 연다. 앞의 씬 · 모델 · 그림 · 시나리오 · 녹화는 모두 버린다. */
export function newScene(store: Store<DemoState>, name: string) {
  store.setState(state => {
    revokeAll(state);
    return {
      ...EMPTY_STATE,
      scene: sceneRow(name, EMPTY_TWIN_DOCUMENT as TwinDocument, []),
      revision: state.revision + 1,
    };
  });
}

/** 씬 파일을 연다. 앞의 것은 모두 버린다. 파일의 모델 노드는 같은 GLB 를 다시 놓을 때까지 자리 표시다. */
export function openTwinFile(store: Store<DemoState>, file: TwinFile) {
  store.setState(state => {
    revokeAll(state);
    const at = now();
    return {
      ...EMPTY_STATE,
      scene: sceneRow(
        file.name,
        file.document,
        file.bindings.map(binding => ({...binding, id: uuid()}) as TwinBinding)
      ),
      values: Object.fromEntries(
        Object.entries(file.channels).map(([key, value]) => [key, {value, at}])
      ),
      scenarios: file.scenarios.map(scenarioRow),
      revision: state.revision + 1,
    };
  });
}

/** 씬을 닫는다(빈 화면). */
export function closeScene(store: Store<DemoState>) {
  store.setState(state => {
    revokeAll(state);
    return {...EMPTY_STATE, revision: state.revision + 1};
  });
}

export function markExported(store: Store<DemoState>) {
  store.setState(state =>
    state.dirtySinceExport ? {...state, dirtySinceExport: false} : state
  );
}

function sceneOf(state: DemoState, sceneId: string): TwinSceneDetail {
  if (!state.scene || state.scene.id !== sceneId) {
    throw new DemoHostError('not_found');
  }
  return state.scene;
}

/** 문서 저장. 읽은 버전이 아니면 거절한다(다른 탭이 없으니 실제로는 일어나지 않는다). */
export function saveDocument(
  store: Store<DemoState>,
  input: {sceneId: string; expectedVersion: number; document: TwinDocument}
): TwinDocumentSaved {
  const scene = sceneOf(store.getState(), input.sceneId);
  if (scene.version !== input.expectedVersion) {
    throw new DemoHostError('scene_conflict', {version: scene.version});
  }
  const saved: TwinDocumentSaved = {
    version: scene.version + 1,
    updated_at: now(),
    node_count: input.document.nodes.length,
  };
  store.setState(state => ({
    ...state,
    scene: {...scene, ...saved, document: input.document},
    dirtySinceExport: true,
  }));
  return saved;
}

export function replaceBindings(
  store: Store<DemoState>,
  input: {sceneId: string; bindings: TwinBindingInput[]}
): TwinBinding[] {
  const scene = sceneOf(store.getState(), input.sceneId);
  const bindings = input.bindings.map(
    binding => ({...binding, id: uuid()}) as TwinBinding
  );
  store.setState(state => ({
    ...state,
    scene: {...scene, bindings, binding_count: bindings.length},
    dirtySinceExport: true,
  }));
  return bindings;
}

/** 값 쓰기. `null` 은 처음 값으로 되돌린다(저장한 값을 지운다). */
export function writeValues(
  store: Store<DemoState>,
  patch: Record<string, TwinChannelValue | null>
) {
  store.setState(state => {
    const values = {...state.values};
    const at = now();
    for (const [key, value] of Object.entries(patch)) {
      if (value === null) {
        delete values[key];
      } else {
        values[key] = {value, at};
      }
    }
    return {...state, values, dirtySinceExport: true};
  });
}

export function saveThumbnail(store: Store<DemoState>, dataUrl: string) {
  store.setState(state => ({...state, thumbnail: dataUrl}));
}

// ── 모델 ──────────────────────────────────────────────

export interface ModelInput {
  /** 파일 내용의 SHA-256 앞부분(`modelIdOf`). */
  id: string;
  file: File;
  name: string;
  triangleCount: number;
  bbox: TwinModelBBox;
}

/**
 * 모델을 더한다. 같은 파일(같은 id)이 이미 있으면 그 행을 돌려준다. 행이 없는 자리 표시 노드(내보낸 씬을 다시
 * 연 것)는 주소가 생기는 대로 채워진다.
 */
export function addModel(store: Store<DemoState>, input: ModelInput): TwinModel {
  const state = store.getState();
  const existing = state.models.find(model => model.id === input.id);
  if (existing) return existing;
  const at = now();
  const model: TwinModel = {
    id: input.id,
    project_id: PROJECT_ID,
    name: input.name,
    file_name: input.file.name,
    byte_size: input.file.size,
    triangle_count: input.triangleCount,
    bbox: input.bbox,
    created_by: null,
    created_at: at,
    updated_at: at,
  };
  const url = URL.createObjectURL(input.file);
  store.setState(current => ({
    ...current,
    models: [...current.models, model],
    modelUrls: {...current.modelUrls, [model.id]: url},
  }));
  return model;
}

export function renameModel(
  store: Store<DemoState>,
  {modelId, name}: {modelId: string; name: string}
): TwinModel {
  const model = store.getState().models.find(entry => entry.id === modelId);
  if (!model) throw new DemoHostError('not_found');
  const next = {...model, name, updated_at: now()};
  store.setState(state => ({
    ...state,
    models: state.models.map(entry => (entry.id === modelId ? next : entry)),
  }));
  return next;
}

/** 씬에 놓인 모델의 id. */
export function placedModelIds(state: DemoState): Set<string> {
  const ids = new Set<string>();
  for (const node of parseTwinDocument(state.scene?.document ?? EMPTY_TWIN_DOCUMENT)) {
    if (node.source.kind === 'model') ids.add(node.source.modelId);
  }
  return ids;
}

/** 모델을 지운다. 씬에 놓여 있으면 `force` 없이는 거절한다(놓인 노드는 자리 표시가 된다). */
export function deleteModel(
  store: Store<DemoState>,
  {modelId, force = false}: {modelId: string; force?: boolean}
) {
  const state = store.getState();
  if (!force && placedModelIds(state).has(modelId)) {
    throw new DemoHostError('model_in_use', {scenes: 1});
  }
  const url = state.modelUrls[modelId];
  if (url) URL.revokeObjectURL(url);
  store.setState(current => {
    const {[modelId]: _gone, ...modelUrls} = current.modelUrls;
    return {
      ...current,
      models: current.models.filter(model => model.id !== modelId),
      modelUrls,
    };
  });
}

// ── 화면 그림 ──────────────────────────────────────────

export function addScreenImage(
  store: Store<DemoState>,
  input: {file: Blob; name: string; width: number; height: number}
): TwinScreenImage {
  const image: TwinScreenImage = {
    id: uuid(),
    project_id: PROJECT_ID,
    name: input.name,
    content_type: (input.file.type || 'image/png') as TwinScreenImage['content_type'],
    byte_size: input.file.size,
    width: input.width,
    height: input.height,
    created_by: null,
    created_at: now(),
  };
  const url = URL.createObjectURL(input.file);
  store.setState(state => ({
    ...state,
    screenImages: [...state.screenImages, image],
    imageUrls: {...state.imageUrls, [image.id]: url},
  }));
  return image;
}

/** 그림을 지운다. 결과는 그 그림을 건 씬 수(0 또는 1)다. 건 화면은 꺼진 채가 된다. */
export function deleteScreenImage(
  store: Store<DemoState>,
  imageId: string
): {referencing_scenes: number} {
  const state = store.getState();
  const referencing = (state.scene?.bindings ?? []).some(
    binding =>
      binding.kind === 'screen_image' &&
      (binding.target as {imageId?: string}).imageId === imageId
  );
  const url = state.imageUrls[imageId];
  if (url) URL.revokeObjectURL(url);
  store.setState(current => {
    const {[imageId]: _gone, ...imageUrls} = current.imageUrls;
    return {
      ...current,
      screenImages: current.screenImages.filter(image => image.id !== imageId),
      imageUrls,
    };
  });
  return {referencing_scenes: referencing ? 1 : 0};
}

// ── 시나리오 ──────────────────────────────────────────

export function createScenario(
  store: Store<DemoState>,
  input: TwinScenarioCreateInput
): TwinScenario {
  const scenario = scenarioRow(input);
  store.setState(state => ({
    ...state,
    scenarios: [...state.scenarios, scenario],
    dirtySinceExport: true,
  }));
  return scenario;
}

export function updateScenario(
  store: Store<DemoState>,
  {scenarioId, input}: {scenarioId: string; input: TwinScenarioUpdateInput}
): TwinScenario {
  const scenario = store.getState().scenarios.find(entry => entry.id === scenarioId);
  if (!scenario) throw new DemoHostError('not_found');
  const next: TwinScenario = {
    ...scenario,
    ...(input.name !== undefined && {name: input.name}),
    ...(input.description !== undefined && {description: input.description}),
    ...(input.spec !== undefined && {spec: input.spec as TwinScenario['spec']}),
    updated_at: now(),
  };
  store.setState(state => ({
    ...state,
    scenarios: state.scenarios.map(entry => (entry.id === scenarioId ? next : entry)),
    dirtySinceExport: true,
  }));
  return next;
}

export function deleteScenario(store: Store<DemoState>, scenarioId: string) {
  store.setState(state => ({
    ...state,
    scenarios: state.scenarios.filter(entry => entry.id !== scenarioId),
    dirtySinceExport: true,
  }));
}

// ── 녹화 ──────────────────────────────────────────────

export function createRecording(store: Store<DemoState>, name: string): TwinRecording {
  const at = now();
  const recording: TwinRecording = {
    id: uuid(),
    scene_id: SCENE_ID,
    project_id: PROJECT_ID,
    name,
    started_at: at,
    ended_at: null,
    segment_count: 0,
    byte_size: 0,
    sample_count: 0,
    created_by: null,
    created_at: at,
    updated_at: at,
  };
  store.setState(state => ({...state, recordings: [...state.recordings, recording]}));
  return recording;
}

export function deleteRecording(store: Store<DemoState>, recordingId: string) {
  store.setState(state => {
    const {[recordingId]: _gone, ...segments} = state.segments;
    return {
      ...state,
      recordings: state.recordings.filter(entry => entry.id !== recordingId),
      segments,
    };
  });
}

/** 조각을 둔다. 같은 번호는 덮어쓴다(재시도). 건너뛴 번호는 거절한다. */
export function putSegment(
  store: Store<DemoState>,
  recordingId: string,
  index: number,
  samples: readonly TwinSample[]
) {
  const state = store.getState();
  const segments = [...(state.segments[recordingId] ?? [])];
  if (index > segments.length) {
    throw new DemoHostError('segment_out_of_order');
  }
  segments[index] = samples;
  store.setState(current => ({
    ...current,
    segments: {...current.segments, [recordingId]: segments},
    recordings: current.recordings.map(entry =>
      entry.id === recordingId
        ? {
            ...entry,
            segment_count: segments.length,
            sample_count: segments.reduce((sum, part) => sum + part.length, 0),
            updated_at: now(),
          }
        : entry
    ),
  }));
}

export function getSegment(
  store: Store<DemoState>,
  recordingId: string,
  index: number
): readonly TwinSample[] | null {
  return store.getState().segments[recordingId]?.[index] ?? null;
}

export function finalizeRecording(store: Store<DemoState>, recordingId: string) {
  store.setState(state => ({
    ...state,
    recordings: state.recordings.map(entry =>
      entry.id === recordingId ? {...entry, ended_at: now(), updated_at: now()} : entry
    ),
  }));
}
