import {useMemo, useSyncExternalStore} from 'react';

import type {
  HostMutation,
  HostQuery,
  TwinHost,
  TwinValuesData,
  TwinValuesPatch,
  TwinValuesWriter,
} from '@/host/host';
import {EMPTY_TWIN_DOCUMENT} from '@/lib/twin/document';
import {builtinTwinAssets} from '@/lib/twin/parametric/seed';
import type {TwinSample} from '@/lib/twin/recording';
import type {
  TwinAsset,
  TwinBinding,
  TwinModel,
  TwinRecording,
  TwinScenario,
  TwinSceneDetail,
  TwinScreenImage,
  TwinValueReading,
} from '@/types/twin';

/**
 * 시험 · 스토리용 가짜 host. 씬 · 값 · 모델 · 화면 그림 · 시나리오 · 녹화를 메모리에 두고 포트대로 동작한다(쓰면
 * 읽기에 곧바로 보인다). 선택 묶음은 모두 준다. 바꿀 항목만 `overrides` 로 주고, 묶음을 끄려면
 * `{recordings: undefined}` 처럼 준다. 시험은 `state` 로 메모리를 읽고, `setValues` 로 바깥(서버)의 값 변경을 흉내
 * 낸다.
 */

export interface FakeTwinHostSeed {
  /** 기본은 빈 문서의 씬 하나(id `scene-1`). `null` 이면 어떤 씬도 없다. */
  scene?: TwinSceneDetail | null;
  values?: Record<string, TwinValueReading>;
  writable?: boolean;
  /** 기본은 내장 카탈로그. */
  assets?: readonly TwinAsset[];
  models?: readonly TwinModel[];
  screenImages?: readonly TwinScreenImage[];
  scenarios?: readonly TwinScenario[];
  recordings?: readonly TwinRecording[];
  /** 참이면 모델의 주소가 목록과 무관하다고 알린다(`models.stableContentUrl`). 기본은 알리지 않는다. */
  stableContentUrl?: boolean;
}

export interface FakeTwinHostState {
  scene: TwinSceneDetail | null;
  values: Record<string, TwinValueReading>;
  models: readonly TwinModel[];
  screenImages: readonly TwinScreenImage[];
  scenarios: readonly TwinScenario[];
  recordings: readonly TwinRecording[];
  segments: Record<string, (readonly TwinSample[])[]>;
  thumbnails: Record<string, string>;
}

export interface FakeTwinHost extends TwinHost {
  /** 지금의 메모리. */
  readonly state: FakeTwinHostState;
  /** 바깥에서 값이 바뀐 것을 흉내 낸다(읽기에 보인다). */
  setValues(values: Record<string, TwinValueReading>): void;
}

const AT = '2026-01-01T00:00:00.000Z';

/** 기본 씬. 시험이 `{...fakeScene(), document}` 처럼 고쳐 쓴다. */
export function fakeScene(overrides: Partial<TwinSceneDetail> = {}): TwinSceneDetail {
  return {
    id: 'scene-1',
    project_id: 'project-1',
    name: 'Line 1',
    slug: null,
    description: '',
    version: 1,
    doc_bytes: 0,
    node_count: 0,
    binding_count: 0,
    thumbnail_version: null,
    created_by: null,
    created_at: AT,
    updated_at: AT,
    document: EMPTY_TWIN_DOCUMENT,
    bindings: [],
    ...overrides,
  };
}

/** 포트의 오류. 화면은 `saveConflict` · `modelInUse` 로 읽는다. */
export class FakeHostError extends Error {
  constructor(
    readonly code: string,
    readonly body: Record<string, unknown> = {}
  ) {
    super(code);
  }
}

function done<V, R>(run: (vars: V) => R): HostMutation<V, R> {
  return {
    mutate: vars => {
      try {
        run(vars);
      } catch {
        // `mutate` 는 결과를 돌려주지 않는다. 실패는 `mutateAsync` 로 본다.
      }
    },
    mutateAsync: async vars => run(vars),
    isPending: false,
  };
}

export function createFakeHost(
  seed: FakeTwinHostSeed = {},
  overrides: Partial<TwinHost> = {}
): FakeTwinHost {
  let state: FakeTwinHostState = {
    scene: seed.scene === undefined ? fakeScene() : seed.scene,
    values: seed.values ?? {},
    models: seed.models ?? [],
    screenImages: seed.screenImages ?? [],
    scenarios: seed.scenarios ?? [],
    recordings: seed.recordings ?? [],
    segments: {},
    thumbnails: {},
  };
  const assets = seed.assets ?? builtinTwinAssets();
  const writable = seed.writable ?? true;
  const listeners = new Set<() => void>();
  let serial = 0;
  let cursor = 0;

  const nextId = (prefix: string) => `${prefix}-${++serial}`;
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  const update = (patch: Partial<FakeTwinHostState>) => {
    state = {...state, ...patch};
    cursor += 1;
    listeners.forEach(listener => listener());
  };
  function useSlice<T>(pick: (current: FakeTwinHostState) => T): T {
    return useSyncExternalStore(subscribe, () => pick(state));
  }
  const sceneOf = (sceneId: string) =>
    state.scene?.id === sceneId ? state.scene : null;

  // 값 읽기는 같은 값이면 같은 객체여야 한다(렌더마다 새 객체면 그 값에 걸린 effect 가 되풀이된다).
  let valuesData: TwinValuesData | null = null;
  let valuesFor: Record<string, TwinValueReading> | null = null;
  const readValues = (): TwinValuesData => {
    if (valuesFor !== state.values || !valuesData) {
      valuesFor = state.values;
      valuesData = {
        cursor: String(cursor),
        full: true,
        now: new Date().toISOString(),
        values: state.values,
        offsetMs: 0,
      };
    }
    return valuesData;
  };

  const writeValues = (patch: TwinValuesPatch) => {
    const values = {...state.values};
    const at = new Date().toISOString();
    for (const [key, value] of Object.entries(patch)) {
      if (value === null) {
        delete values[key];
      } else {
        values[key] = {value, at};
      }
    }
    update({values});
  };
  const writer: TwinValuesWriter = {
    write: writeValues,
    pending: false,
    error: null,
    rejected: [],
    dismiss: () => {},
  };

  const host: FakeTwinHost = {
    get state() {
      return state;
    },
    setValues: values => update({values: {...state.values, ...values}}),

    useScene(sceneId) {
      const scene = useSlice(current =>
        current.scene?.id === sceneId ? current.scene : null
      );
      return useMemo(
        () => ({
          data: scene,
          isLoading: false,
          isError: false,
          error: null,
          refetch: async () => ({data: sceneOf(sceneId)}),
        }),
        [scene, sceneId]
      );
    },
    useWritable: () => writable,
    useValues(_sceneId, {enabled}) {
      const data = useSlice(() => readValues());
      return {data: enabled ? data : undefined, isLoading: false, isError: false};
    },
    useWriteValues: () => writer,
    useAssets: () => ({data: assets, isLoading: false}),
    assetModelUrl: () => null,
    assetThumbnailUrl: () => null,
    modelContentUrl: () => null,
    useFormatDateTime: () => DATE_TIME,
    errorText: error => (error instanceof Error ? error.message : String(error)),
    useSaveDocument: () =>
      useMemo(
        () =>
          done(({sceneId, expectedVersion, document}) => {
            const scene = sceneOf(sceneId);
            if (!scene) {
              throw new FakeHostError('not_found');
            }
            if (scene.version !== expectedVersion) {
              throw new FakeHostError('scene_conflict', {version: scene.version});
            }
            const saved = {
              version: scene.version + 1,
              node_count: document.nodes.length,
              updated_at: new Date().toISOString(),
            };
            update({scene: {...scene, ...saved, document}});
            return saved;
          }),
        []
      ),
    useReplaceBindings: () =>
      useMemo(
        () =>
          done(({sceneId, bindings}) => {
            const scene = sceneOf(sceneId);
            if (!scene) {
              throw new FakeHostError('not_found');
            }
            const saved = bindings.map(
              binding => ({...binding, id: nextId('binding')}) as TwinBinding
            );
            update({scene: {...scene, bindings: saved, binding_count: saved.length}});
            return saved;
          }),
        []
      ),
    saveConflict: error =>
      error instanceof FakeHostError && error.code === 'scene_conflict'
        ? {version: Number(error.body.version)}
        : null,

    thumbnail: {
      save: async (sceneId, dataUrl) => {
        update({thumbnails: {...state.thumbnails, [sceneId]: dataUrl}});
      },
    },

    models: {
      useModels: () => ({data: useSlice(current => current.models), isLoading: false}),
      ...(seed.stableContentUrl !== undefined && {
        stableContentUrl: seed.stableContentUrl,
      }),
      useImportModel: () =>
        useMemo(
          () =>
            done(input => {
              const model: TwinModel = {
                id: nextId('model'),
                project_id: 'project-1',
                name: input.name,
                file_name: input.file.name,
                byte_size: input.file.size,
                triangle_count: input.triangleCount,
                bbox: input.bbox,
                created_by: null,
                created_at: AT,
                updated_at: AT,
              };
              update({models: [...state.models, model]});
              return model;
            }),
          []
        ),
      useUpdateModel: () =>
        useMemo(
          () =>
            done(({modelId, name}) => {
              const model = state.models.find(entry => entry.id === modelId);
              if (!model) {
                throw new FakeHostError('not_found');
              }
              const next = {...model, name};
              update({
                models: state.models.map(entry =>
                  entry.id === modelId ? next : entry
                ),
              });
              return next;
            }),
          []
        ),
      useDeleteModel: () =>
        useMemo(
          () =>
            done(({modelId, force = false}) => {
              const placed = (state.scene?.document.nodes ?? []).some(node => {
                const source = (node as {source?: {kind?: string; modelId?: string}})
                  .source;
                return source?.kind === 'model' && source.modelId === modelId;
              });
              if (placed && !force) {
                throw new FakeHostError('model_in_use', {scenes: 1});
              }
              update({models: state.models.filter(entry => entry.id !== modelId)});
            }),
          []
        ),
      modelInUse: error =>
        error instanceof FakeHostError && error.code === 'model_in_use'
          ? {scenes: Number(error.body.scenes)}
          : null,
    },

    screenImages: {
      useScreenImages(options) {
        const data = useSlice(current => current.screenImages);
        return {data: options?.enabled === false ? undefined : data, isLoading: false};
      },
      useUploadScreenImage: () =>
        useMemo(
          () =>
            done(input => {
              const image: TwinScreenImage = {
                id: nextId('image'),
                project_id: 'project-1',
                name: input.name,
                content_type: (input.file.type ||
                  'image/png') as TwinScreenImage['content_type'],
                byte_size: input.file.size,
                width: input.width,
                height: input.height,
                created_by: null,
                created_at: AT,
              };
              update({screenImages: [...state.screenImages, image]});
              return image;
            }),
          []
        ),
      useDeleteScreenImage: () =>
        useMemo(
          () =>
            done(imageId => {
              update({
                screenImages: state.screenImages.filter(entry => entry.id !== imageId),
              });
              return {referencing_scenes: 0};
            }),
          []
        ),
      imageUrl: imageId => `memory://screen-images/${imageId}`,
    },

    scenarios: {
      useScenarios(sceneId) {
        const all = useSlice(current => current.scenarios);
        const data = useMemo(
          () => all.filter(entry => entry.scene_id === sceneId),
          [all, sceneId]
        );
        return {data, isLoading: false};
      },
      useCreateScenario: sceneId =>
        useMemo(
          () =>
            done(input => {
              const scenario: TwinScenario = {
                id: nextId('scenario'),
                scene_id: sceneId,
                project_id: 'project-1',
                name: input.name,
                description: input.description ?? '',
                spec: input.spec as TwinScenario['spec'],
                created_by: null,
                created_at: AT,
                updated_at: AT,
              };
              update({scenarios: [...state.scenarios, scenario]});
              return scenario;
            }),
          [sceneId]
        ),
      useUpdateScenario: () =>
        useMemo(
          () =>
            done(({scenarioId, input}) => {
              const scenario = state.scenarios.find(entry => entry.id === scenarioId);
              if (!scenario) {
                throw new FakeHostError('not_found');
              }
              const next: TwinScenario = {
                ...scenario,
                ...(input.name !== undefined && {name: input.name}),
                ...(input.description !== undefined && {
                  description: input.description,
                }),
                ...(input.spec !== undefined && {
                  spec: input.spec as TwinScenario['spec'],
                }),
              };
              update({
                scenarios: state.scenarios.map(entry =>
                  entry.id === scenarioId ? next : entry
                ),
              });
              return next;
            }),
          []
        ),
      useDeleteScenario: () =>
        useMemo(
          () =>
            done(scenarioId => {
              update({
                scenarios: state.scenarios.filter(entry => entry.id !== scenarioId),
              });
            }),
          []
        ),
    },

    recordings: {
      useRecordings(sceneId) {
        const all = useSlice(current => current.recordings);
        const data = useMemo(
          () => all.filter(entry => entry.scene_id === sceneId),
          [all, sceneId]
        );
        return {data, isLoading: false};
      },
      useCreateRecording: sceneId =>
        useMemo(
          () =>
            done(name => {
              const recording: TwinRecording = {
                id: nextId('recording'),
                scene_id: sceneId,
                project_id: 'project-1',
                name,
                started_at: new Date().toISOString(),
                ended_at: null,
                segment_count: 0,
                byte_size: 0,
                sample_count: 0,
                created_by: null,
                created_at: AT,
                updated_at: AT,
              };
              update({recordings: [...state.recordings, recording]});
              return recording;
            }),
          [sceneId]
        ),
      useDeleteRecording: () =>
        useMemo(
          () =>
            done(recordingId => {
              update({
                recordings: state.recordings.filter(entry => entry.id !== recordingId),
              });
            }),
          []
        ),
      putSegment: async (recordingId, index, samples) => {
        const segments = [...(state.segments[recordingId] ?? [])];
        if (index > segments.length) {
          throw new FakeHostError('segment_out_of_order');
        }
        segments[index] = samples;
        update({
          segments: {...state.segments, [recordingId]: segments},
          recordings: state.recordings.map(entry =>
            entry.id === recordingId
              ? {
                  ...entry,
                  segment_count: segments.length,
                  sample_count: segments.reduce((sum, part) => sum + part.length, 0),
                }
              : entry
          ),
        });
      },
      getSegment: async (recordingId, index) =>
        state.segments[recordingId]?.[index] ?? null,
      finalize: async recordingId => {
        update({
          recordings: state.recordings.map(entry =>
            entry.id === recordingId
              ? {...entry, ended_at: new Date().toISOString()}
              : entry
          ),
        });
      },
    },
    ...overrides,
  };
  return host;
}

const DATE_TIME = {
  formatTime: (value: Date | string | number | null | undefined) => {
    const date = value === null || value === undefined ? null : new Date(value);
    return date && !Number.isNaN(date.getTime())
      ? date.toISOString().slice(11, 19)
      : '';
  },
  toISOString: (value: Date | string | number | null | undefined) => {
    const date = value === null || value === undefined ? null : new Date(value);
    return date && !Number.isNaN(date.getTime()) ? date.toISOString() : '';
  },
};

/** 빈 질의 하나(시험이 `overrides` 에 쓴다). */
export function loadingQuery<T>(): HostQuery<T> {
  return {data: undefined, isLoading: true};
}
