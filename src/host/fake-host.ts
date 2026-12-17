import {useMemo, useSyncExternalStore} from 'react';

import type {
  HostMutation,
  HostQuery,
  TwinHost,
  TwinValuesData,
  TwinValuesPatch,
} from '@/host/host';
import {EMPTY_TWIN_DOCUMENT} from '@/lib/twin/document';
import {builtinTwinAssets} from '@/lib/twin/parametric/catalog';
import type {TwinSample} from '@/lib/twin/recording';
import {twinBindingsReplaceSchema} from '@/schemas/twin';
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
 *
 * 서버가 하는 일 셋을 흉내 낸다. 요청이 도는 동안(`hold` · `release`), 값 쓰기의 거절(`rejectValueKeys`), 바인딩의
 * 검사(`twinBindingsReplaceSchema`)다. 새로 매기는 id 는 UUID 꼴이다(화면 그림의 id 는 저장 형식이 UUID 로 본다).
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
  /** 씬을 적지 않은 각본 · 기록은 씨앗의 씬(없으면 `scene-1`)의 것이다. */
  scenarios?: readonly (TwinScenario & {scene_id?: string})[];
  recordings?: readonly (TwinRecording & {scene_id?: string})[];
  /** 참이면 모델의 주소가 목록과 무관하다고 알린다(`models.stableContentUrl`). 기본은 알리지 않는다. */
  stableContentUrl?: boolean;
  /** 값 쓰기가 거절할 키. 그 키는 메모리에 쓰지 않고 답의 `rejected` 에 싣는다. */
  rejectValueKeys?: readonly string[];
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
  /**
   * 뒤따르는 변경(저장 · 바인딩 · 썸네일 · 값 쓰기 · 모델 · 화면 그림 · 각본 · 기록)을 `release()` 까지 붙든다.
   * 붙든 변경은 메모리에 닿지 않았고, 훅으로 받은 변경은 그동안 `isPending` 이 참이다. 부르지 않으면 변경은 부른
   * 자리에서 끝난다.
   */
  hold(): void;
  /**
   * 붙든 변경을 부른 차례대로 끝내고 붙들기를 그친다. 이어지는 단계도 붙들려면 곧바로 `hold()` 를 다시 부른다(풀린
   * 변경의 뒤는 다음 마이크로태스크에 돈다).
   */
  release(): void;
}

/** 기본 씬. 시험이 `{...fakeScene(), document}` 처럼 고쳐 쓴다. */
export function fakeScene(overrides: Partial<TwinSceneDetail> = {}): TwinSceneDetail {
  return {
    id: 'scene-1',
    name: 'Line 1',
    version: 1,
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

/** 훅 밖에 둔 변경 하나. 훅(`useMutation`)이 포트의 꼴로 내고 진행 중인지를 읽는다. */
interface FakeMutation<V, R> {
  mutate(vars: V): void;
  mutateAsync(vars: V): Promise<R>;
  pending(): boolean;
}

export function createFakeHost(
  seed: FakeTwinHostSeed = {},
  overrides: Partial<TwinHost> = {}
): FakeTwinHost {
  const seedScene = seed.scene === undefined ? fakeScene() : seed.scene;
  const seedSceneId = seedScene?.id ?? 'scene-1';
  let state: FakeTwinHostState = {
    scene: seedScene,
    values: seed.values ?? {},
    models: seed.models ?? [],
    screenImages: seed.screenImages ?? [],
    scenarios: seed.scenarios ?? [],
    recordings: seed.recordings ?? [],
    segments: {},
    thumbnails: {},
  };
  // 각본 · 기록이 어느 씬의 것인가. 포트의 행에는 씬을 가리키는 열이 없으므로 host 가 따로 든다(행은 받은 그대로
  // 둔다). 적히지 않은 것은 씨앗의 씬의 것이다.
  const owners = new Map<string, string>();
  for (const entry of [...(seed.scenarios ?? []), ...(seed.recordings ?? [])]) {
    if (entry.scene_id !== undefined) {
      owners.set(entry.id, entry.scene_id);
    }
  }
  const ownedBy = (sceneId: string) => (entry: {id: string}) =>
    (owners.get(entry.id) ?? seedSceneId) === sceneId;
  const assets = seed.assets ?? builtinTwinAssets();
  const writable = seed.writable ?? true;
  const rejectValueKeys = new Set(seed.rejectValueKeys ?? []);
  const listeners = new Set<() => void>();
  let serial = 0;

  // 서버가 매기는 id 의 꼴(UUID)이다. 화면 그림의 id 는 저장 형식이 UUID 인지 본다.
  const nextId = () => `00000000-0000-4000-8000-${String(++serial).padStart(12, '0')}`;
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  const update = (patch: Partial<FakeTwinHostState>) => {
    state = {...state, ...patch};
    listeners.forEach(listener => listener());
  };
  function useSlice<T>(pick: (current: FakeTwinHostState) => T): T {
    return useSyncExternalStore(subscribe, () => pick(state));
  }
  const sceneOf = (sceneId: string) =>
    state.scene?.id === sceneId ? state.scene : null;

  // 붙들기. 붙든 동안 들어온 변경은 `release()` 가 부른 차례대로 푼다.
  let holding = false;
  const held: (() => void)[] = [];
  const pendingListeners = new Set<() => void>();
  const subscribePending = (listener: () => void) => {
    pendingListeners.add(listener);
    return () => pendingListeners.delete(listener);
  };
  /** 붙든 동안이면 풀릴 때 끝나는 약속을, 아니면 `null` 을 준다(기다리지 않고 부른 자리에서 끝낸다). */
  const whenReleased = (): Promise<void> | null =>
    holding ? new Promise<void>(resolve => held.push(resolve)) : null;

  function mutation<V, R>(run: (vars: V) => R): FakeMutation<V, R> {
    let pending = 0;
    const mark = (delta: number) => {
      pending += delta;
      pendingListeners.forEach(listener => listener());
    };
    const mutateAsync = async (vars: V): Promise<R> => {
      const released = whenReleased();
      if (!released) {
        return run(vars);
      }
      mark(1);
      try {
        await released;
        return run(vars);
      } finally {
        mark(-1);
      }
    };
    return {
      // `mutate` 는 결과를 돌려주지 않는다. 실패는 `mutateAsync` 로 본다.
      mutate: vars => void mutateAsync(vars).catch(() => {}),
      mutateAsync,
      pending: () => pending > 0,
    };
  }
  /** 씬마다 하나씩 두는 변경. 같은 씬이면 같은 변경이다. */
  function mutationPerScene<V, R>(
    run: (sceneId: string, vars: V) => R
  ): (sceneId: string) => FakeMutation<V, R> {
    const made = new Map<string, FakeMutation<V, R>>();
    return sceneId => {
      let found = made.get(sceneId);
      if (!found) {
        found = mutation<V, R>(vars => run(sceneId, vars));
        made.set(sceneId, found);
      }
      return found;
    };
  }
  function useMutation<V, R>(source: FakeMutation<V, R>): HostMutation<V, R> {
    const isPending = useSyncExternalStore(subscribePending, source.pending);
    return useMemo(
      () => ({mutate: source.mutate, mutateAsync: source.mutateAsync, isPending}),
      [source, isPending]
    );
  }

  // 값 읽기는 같은 값이면 같은 객체여야 한다(렌더마다 새 객체면 그 값에 걸린 effect 가 되풀이된다).
  let valuesData: TwinValuesData | null = null;
  let valuesFor: Record<string, TwinValueReading> | null = null;
  const readValues = (): TwinValuesData => {
    if (valuesFor !== state.values || !valuesData) {
      valuesFor = state.values;
      valuesData = {values: state.values, offsetMs: 0};
    }
    return valuesData;
  };

  /** 거절할 키를 빼고 쓴다. 거절한 키를 돌려준다. */
  const writeValues = (patch: TwinValuesPatch): {key: string}[] => {
    const values = {...state.values};
    const rejected: {key: string}[] = [];
    const at = new Date().toISOString();
    let written = false;
    for (const [key, value] of Object.entries(patch)) {
      if (rejectValueKeys.has(key)) {
        rejected.push({key});
        continue;
      }
      written = true;
      if (value === null) {
        delete values[key];
      } else {
        values[key] = {value, at};
      }
    }
    // 쓴 것이 없으면 값의 객체를 그대로 둔다(화면이 그 참조로 다시 그릴지 정한다).
    if (written) {
      update({values});
    }
    return rejected;
  };

  const saveDocument = mutation(
    ({sceneId, expectedVersion, document}: Parameters<SaveDocument>[0]) => {
      const scene = sceneOf(sceneId);
      if (!scene) {
        throw new FakeHostError('not_found');
      }
      if (scene.version !== expectedVersion) {
        throw new FakeHostError('scene_conflict', {version: scene.version});
      }
      const saved = {version: scene.version + 1};
      update({scene: {...scene, ...saved, document}});
      return saved;
    }
  );
  const replaceBindings = mutation(
    ({sceneId, bindings}: Parameters<ReplaceBindings>[0]) => {
      const scene = sceneOf(sceneId);
      if (!scene) {
        throw new FakeHostError('not_found');
      }
      // 서버가 하는 검사다. 겹친 (노드, 채널) · 겹친 별칭 키 · UUID 가 아닌 그림 id 를 통째로 거절한다.
      const parsed = twinBindingsReplaceSchema.safeParse({bindings});
      if (!parsed.success) {
        throw new FakeHostError('invalid_bindings', {issues: parsed.error.issues});
      }
      const saved = parsed.data.bindings.map(
        binding => ({...binding, id: nextId()}) as TwinBinding
      );
      update({scene: {...scene, bindings: saved}});
      return saved;
    }
  );

  const importModel = mutation((input: Parameters<ImportModel>[0]) => {
    const model: TwinModel = {
      id: nextId(),
      name: input.name,
      file_name: input.file.name,
      byte_size: input.file.size,
      triangle_count: input.triangleCount,
      bbox: input.bbox,
    };
    update({models: [...state.models, model]});
    return model;
  });
  const updateModel = mutation(({modelId, name}: {modelId: string; name: string}) => {
    const model = state.models.find(entry => entry.id === modelId);
    if (!model) {
      throw new FakeHostError('not_found');
    }
    const next = {...model, name};
    update({
      models: state.models.map(entry => (entry.id === modelId ? next : entry)),
    });
    return next;
  });
  const deleteModel = mutation(
    ({modelId, force = false}: {modelId: string; force?: boolean}) => {
      const placed = (state.scene?.document.nodes ?? []).some(node => {
        const source = (node as {source?: {kind?: string; modelId?: string}}).source;
        return source?.kind === 'model' && source.modelId === modelId;
      });
      if (placed && !force) {
        throw new FakeHostError('model_in_use', {scenes: 1});
      }
      update({models: state.models.filter(entry => entry.id !== modelId)});
    }
  );

  const uploadScreenImage = mutation((input: Parameters<UploadScreenImage>[0]) => {
    const image: TwinScreenImage = {
      id: nextId(),
      name: input.name,
      width: input.width,
      height: input.height,
    };
    update({screenImages: [...state.screenImages, image]});
    return image;
  });
  const deleteScreenImage = mutation((imageId: string) => {
    update({
      screenImages: state.screenImages.filter(entry => entry.id !== imageId),
    });
    return {referencing_scenes: 0};
  });

  const createScenario = mutationPerScene(
    (sceneId, input: Parameters<CreateScenario>[0]) => {
      const scenario: TwinScenario = {
        id: nextId(),
        name: input.name,
        description: input.description ?? '',
        spec: input.spec as TwinScenario['spec'],
      };
      owners.set(scenario.id, sceneId);
      update({scenarios: [...state.scenarios, scenario]});
      return scenario;
    }
  );
  const updateScenario = mutation(
    ({scenarioId, input}: Parameters<UpdateScenario>[0]) => {
      const scenario = state.scenarios.find(entry => entry.id === scenarioId);
      if (!scenario) {
        throw new FakeHostError('not_found');
      }
      const next: TwinScenario = {
        ...scenario,
        ...(input.name !== undefined && {name: input.name}),
        ...(input.description !== undefined && {description: input.description}),
        ...(input.spec !== undefined && {spec: input.spec as TwinScenario['spec']}),
      };
      update({
        scenarios: state.scenarios.map(entry =>
          entry.id === scenarioId ? next : entry
        ),
      });
      return next;
    }
  );
  const deleteScenario = mutation((scenarioId: string) => {
    update({scenarios: state.scenarios.filter(entry => entry.id !== scenarioId)});
  });

  const createRecording = mutationPerScene((sceneId, name: string) => {
    const recording: TwinRecording = {
      id: nextId(),
      name,
      ended_at: null,
      segment_count: 0,
    };
    owners.set(recording.id, sceneId);
    update({recordings: [...state.recordings, recording]});
    return recording;
  });
  const deleteRecording = mutation((recordingId: string) => {
    update({
      recordings: state.recordings.filter(entry => entry.id !== recordingId),
    });
  });

  const host: FakeTwinHost = {
    get state() {
      return state;
    },
    setValues: values => update({values: {...state.values, ...values}}),
    hold: () => {
      holding = true;
    },
    release: () => {
      holding = false;
      held.splice(0).forEach(resolve => resolve());
    },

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
    // 메모리에 곧바로 쓴다. 답이 풀릴 때 읽기에 이미 보인다.
    writeValues: async (_sceneId, patch) => {
      const released = whenReleased();
      if (released) {
        await released;
      }
      return {rejected: writeValues(patch)};
    },
    useAssets: () => ({data: assets, isLoading: false}),
    assetModelUrl: () => null,
    assetThumbnailUrl: () => null,
    modelContentUrl: () => null,
    useFormatDateTime: () => DATE_TIME,
    errorText: error => (error instanceof Error ? error.message : String(error)),
    useSaveDocument: () => useMutation(saveDocument),
    useReplaceBindings: () => useMutation(replaceBindings),
    saveConflict: error =>
      error instanceof FakeHostError && error.code === 'scene_conflict'
        ? {version: Number(error.body.version)}
        : null,

    thumbnail: {
      save: async (sceneId, dataUrl) => {
        const released = whenReleased();
        if (released) {
          await released;
        }
        update({thumbnails: {...state.thumbnails, [sceneId]: dataUrl}});
      },
    },

    models: {
      useModels: () => ({data: useSlice(current => current.models), isLoading: false}),
      ...(seed.stableContentUrl !== undefined && {
        stableContentUrl: seed.stableContentUrl,
      }),
      useImportModel: () => useMutation(importModel),
      useUpdateModel: () => useMutation(updateModel),
      useDeleteModel: () => useMutation(deleteModel),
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
      useUploadScreenImage: () => useMutation(uploadScreenImage),
      useDeleteScreenImage: () => useMutation(deleteScreenImage),
      imageUrl: imageId => `memory://screen-images/${imageId}`,
    },

    scenarios: {
      useScenarios(sceneId) {
        const all = useSlice(current => current.scenarios);
        const data = useMemo(() => all.filter(ownedBy(sceneId)), [all, sceneId]);
        return {data, isLoading: false};
      },
      useCreateScenario: sceneId => useMutation(createScenario(sceneId)),
      useUpdateScenario: () => useMutation(updateScenario),
      useDeleteScenario: () => useMutation(deleteScenario),
    },

    recordings: {
      useRecordings(sceneId) {
        const all = useSlice(current => current.recordings);
        const data = useMemo(() => all.filter(ownedBy(sceneId)), [all, sceneId]);
        return {data, isLoading: false};
      },
      useCreateRecording: sceneId => useMutation(createRecording(sceneId)),
      useDeleteRecording: () => useMutation(deleteRecording),
      putSegment: async (recordingId, index, samples) => {
        const released = whenReleased();
        if (released) {
          await released;
        }
        const segments = [...(state.segments[recordingId] ?? [])];
        if (index > segments.length) {
          throw new FakeHostError('segment_out_of_order');
        }
        segments[index] = samples;
        update({
          segments: {...state.segments, [recordingId]: segments},
          recordings: state.recordings.map(entry =>
            entry.id === recordingId
              ? {...entry, segment_count: segments.length}
              : entry
          ),
        });
      },
      getSegment: async (recordingId, index) =>
        state.segments[recordingId]?.[index] ?? null,
      finalize: async recordingId => {
        const released = whenReleased();
        if (released) {
          await released;
        }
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

type SaveDocument = ReturnType<TwinHost['useSaveDocument']>['mutateAsync'];
type ReplaceBindings = ReturnType<TwinHost['useReplaceBindings']>['mutateAsync'];
type Models = NonNullable<TwinHost['models']>;
type ImportModel = ReturnType<Models['useImportModel']>['mutateAsync'];
type ScreenImages = NonNullable<TwinHost['screenImages']>;
type UploadScreenImage = ReturnType<
  ScreenImages['useUploadScreenImage']
>['mutateAsync'];
type Scenarios = NonNullable<TwinHost['scenarios']>;
type CreateScenario = ReturnType<Scenarios['useCreateScenario']>['mutateAsync'];
type UpdateScenario = ReturnType<Scenarios['useUpdateScenario']>['mutateAsync'];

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
