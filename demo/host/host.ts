/**
 * 데모 앱의 host(docs/guides/host-port.md). 메모리 스토어를 `useSyncExternalStore` 로 읽는다. 모듈 상수다. 선택
 * 묶음을 모두 준다 — 포트 전체가 공개 API 만으로 동작하는지를 데모가 늘 확인한다. 카탈로그는 내장 카탈로그이고
 * GLB · 썸네일 주소가 없다(파라메트릭 빌더로 그리고, 카드의 썸네일은 라이브러리가 브라우저에서 그린다).
 */
import {useCallback, useMemo, useSyncExternalStore} from 'react';

import type {
  TwinDateTimeFormat,
  TwinHost,
  TwinImportModelInput,
  TwinSceneQuery,
  TwinValuesData,
  TwinValuesWriter,
} from '@cvprun/twin';
import {builtinTwinAssets, type TwinValueReading} from '@cvprun/twin/core';

import * as actions from '~/host/actions';
import {useMemoryMutation} from '~/host/mutation';
import {demoStore, type DemoState, type Store} from '~/host/store';
import {i18n} from '~/i18n';
import {modelIdOf} from '~/intake/model-id';

function toDate(value: Date | string | number | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** 브라우저의 시간대 · 24시간제로 시 · 분 · 초를 적는다. */
export function createDateTimeFormat(locale?: string): TwinDateTimeFormat {
  const format = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  return {
    formatTime: value => {
      const date = toDate(value);
      return date ? format.format(date) : '';
    },
    toISOString: value => toDate(value)?.toISOString() ?? '',
  };
}

/** `store` 를 읽는 host 를 만든다. 앱은 `DEMO_HOST`, 시험은 따로 만든 스토어로 부른다. */
export function createDemoHost(store: Store<DemoState>): TwinHost {
  function useDemo<T>(select: (state: DemoState) => T): T {
    return useSyncExternalStore(store.subscribe, () => select(store.getState()));
  }
  const dateTime = createDateTimeFormat();

  // 값 읽기는 같은 값이면 같은 객체여야 한다(렌더마다 새 객체면 그 값에 걸린 effect 가 되풀이된다).
  let cursor = 0;
  let valuesFor: Record<string, TwinValueReading> | null = null;
  let valuesData: TwinValuesData | null = null;
  const readValues = (state: DemoState): TwinValuesData => {
    if (valuesFor !== state.values || !valuesData) {
      valuesFor = state.values;
      cursor += 1;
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

  // 메모리에 곧바로 쓰므로 묶거나 되돌릴 것이 없다.
  const writer: TwinValuesWriter = {
    write: patch => actions.writeValues(store, patch),
    pending: false,
    error: null,
    rejected: [],
    dismiss: () => {},
  };

  return {
    useScene(sceneId) {
      const scene = useDemo(state =>
        state.scene?.id === sceneId ? state.scene : null
      );
      return useMemo<TwinSceneQuery>(
        () => ({
          data: scene,
          isLoading: false,
          isError: false,
          error: null,
          refetch: async () => {
            const current = store.getState().scene;
            return {data: current?.id === sceneId ? current : null};
          },
        }),
        [scene, sceneId]
      );
    },
    useWritable: () => true,
    useValues(_sceneId, {enabled}) {
      const data = useDemo(readValues);
      return {data: enabled ? data : undefined, isLoading: false, isError: false};
    },
    useWriteValues: () => writer,
    useAssets: () => ({data: builtinTwinAssets(), isLoading: false}),
    assetModelUrl: () => null,
    assetThumbnailUrl: () => null,
    modelContentUrl: ({modelId}) => store.getState().modelUrls[modelId] ?? null,
    useFormatDateTime: () => dateTime,
    errorText: error =>
      error instanceof actions.DemoHostError
        ? i18n.t(`hostError.${error.code}`)
        : error instanceof Error
          ? error.message
          : String(error),
    useSaveDocument() {
      const save = useCallback(
        (input: Parameters<typeof actions.saveDocument>[1]) =>
          actions.saveDocument(store, input),
        []
      );
      return useMemoryMutation(save);
    },
    useReplaceBindings() {
      const replace = useCallback(
        (input: Parameters<typeof actions.replaceBindings>[1]) =>
          actions.replaceBindings(store, input),
        []
      );
      return useMemoryMutation(replace);
    },
    saveConflict: error =>
      error instanceof actions.DemoHostError && error.code === 'scene_conflict'
        ? {version: error.detail.version ?? 0}
        : null,

    thumbnail: {
      save: async (_sceneId, dataUrl) => actions.saveThumbnail(store, dataUrl),
    },

    models: {
      useModels: () => ({data: useDemo(state => state.models), isLoading: false}),
      useImportModel() {
        // id 는 파일 내용의 SHA-256 앞부분이다(같은 GLB 는 같은 모델).
        const importModel = useCallback(
          async (input: TwinImportModelInput) =>
            actions.addModel(store, {...input, id: await modelIdOf(input.file)}),
          []
        );
        return useMemoryMutation(importModel);
      },
      useUpdateModel() {
        const rename = useCallback(
          (input: {modelId: string; name: string}) => actions.renameModel(store, input),
          []
        );
        return useMemoryMutation(rename);
      },
      useDeleteModel() {
        const remove = useCallback(
          (input: {modelId: string; force?: boolean}) =>
            actions.deleteModel(store, input),
          []
        );
        return useMemoryMutation(remove);
      },
      modelInUse: error =>
        error instanceof actions.DemoHostError && error.code === 'model_in_use'
          ? {scenes: error.detail.scenes ?? 1}
          : null,
    },

    screenImages: {
      useScreenImages(options) {
        const data = useDemo(state => state.screenImages);
        return {data: options?.enabled === false ? undefined : data, isLoading: false};
      },
      useUploadScreenImage() {
        const upload = useCallback(
          (input: {file: Blob; name: string; width: number; height: number}) =>
            actions.addScreenImage(store, input),
          []
        );
        return useMemoryMutation(upload);
      },
      useDeleteScreenImage() {
        const remove = useCallback(
          (imageId: string) => actions.deleteScreenImage(store, imageId),
          []
        );
        return useMemoryMutation(remove);
      },
      imageUrl: imageId => store.getState().imageUrls[imageId] ?? null,
    },

    scenarios: {
      useScenarios: () => ({data: useDemo(state => state.scenarios), isLoading: false}),
      useCreateScenario() {
        const create = useCallback(
          (input: Parameters<typeof actions.createScenario>[1]) =>
            actions.createScenario(store, input),
          []
        );
        return useMemoryMutation(create);
      },
      useUpdateScenario() {
        const update = useCallback(
          (input: Parameters<typeof actions.updateScenario>[1]) =>
            actions.updateScenario(store, input),
          []
        );
        return useMemoryMutation(update);
      },
      useDeleteScenario() {
        const remove = useCallback(
          (scenarioId: string) => actions.deleteScenario(store, scenarioId),
          []
        );
        return useMemoryMutation(remove);
      },
    },

    recordings: {
      useRecordings: () => ({
        data: useDemo(state => state.recordings),
        isLoading: false,
      }),
      useCreateRecording() {
        const create = useCallback(
          (name: string) => actions.createRecording(store, name),
          []
        );
        return useMemoryMutation(create);
      },
      useDeleteRecording() {
        const remove = useCallback(
          (recordingId: string) => actions.deleteRecording(store, recordingId),
          []
        );
        return useMemoryMutation(remove);
      },
      putSegment: async (recordingId, index, samples) =>
        actions.putSegment(store, recordingId, index, samples),
      getSegment: async (recordingId, index) =>
        actions.getSegment(store, recordingId, index),
      finalize: async recordingId => actions.finalizeRecording(store, recordingId),
    },
  };
}

export const DEMO_HOST = createDemoHost(demoStore);
