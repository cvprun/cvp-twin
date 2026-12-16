/**
 * host 포트를 같은 이름의 훅으로 부른다. 화면 코드는 이 파일만 가져온다. 이름이 `use` 로 시작하므로 훅 규칙 lint 가
 * 그대로 적용된다. 선택 묶음이 없으면 빈 목록 · 아무것도 하지 않는 변경을 돌려준다(그 UI 는 `useHostFeatures` 로
 * 가려 그리지 않는다).
 */
import {useMemo} from 'react';

import {useTwinHost} from '@/host/context';
import type {
  HostMutation,
  HostQuery,
  TwinDateTimeFormat,
  TwinListOptions,
} from '@/host/host';
import {resolveTwinLimits, type TwinLimits} from '@/lib/twin/limits';

/** 선택 묶음이 없을 때 돌려주는 아무것도 하지 않는 변경. 모듈 상수라 렌더마다 같은 값이다. */
const NOOP_MUTATION: HostMutation<never, never> = {
  mutate: () => {},
  mutateAsync: () => Promise.reject(new Error('host 가 이 기능을 주지 않았다.')),
  isPending: false,
};
const EMPTY_QUERY: HostQuery<readonly never[]> & {isError: false} = {
  data: [],
  isLoading: false,
  isError: false,
};

/** host 가 준 선택 묶음(docs/guides/host-port.md "선택 묶음"). */
export interface TwinHostFeatures {
  thumbnail: boolean;
  models: boolean;
  screenImages: boolean;
  scenarios: boolean;
  recordings: boolean;
}

/**
 * host 가 준 선택 묶음의 있고 없음. 직접 짠 화면이 묶음이 없는 기능의 조각에 데이터 · 콜백을 넘기지 않을 때 쓴다
 * (조각은 데이터나 콜백이 없으면 그 UI 를 그리지 않는다). `TwinHostProvider` 안에서 부른다.
 */
export function useHostFeatures(): TwinHostFeatures {
  const host = useTwinHost();
  return {
    thumbnail: host.thumbnail !== undefined,
    models: host.models !== undefined,
    screenImages: host.screenImages !== undefined,
    scenarios: host.scenarios !== undefined,
    recordings: host.recordings !== undefined,
  };
}

export function useScene(sceneId: string) {
  return useTwinHost().useScene(sceneId);
}

export function useWritable(sceneId: string) {
  return useTwinHost().useWritable(sceneId);
}

export function useValues(sceneId: string, options: {enabled: boolean}) {
  return useTwinHost().useValues(sceneId, options);
}

export function useAssets() {
  return useTwinHost().useAssets();
}

/**
 * host 의 시각 형식(시간대 · 언어). 값 패널 · 상태 덮개의 `formatTime` · `toISOString` 으로 넘긴다.
 * `TwinHostProvider` 안에서 부른다.
 */
export function useFormatDateTime(): TwinDateTimeFormat {
  return useTwinHost().useFormatDateTime();
}

/**
 * host 가 준 올리기 한도. 빠진 항목은 기본값이다. host 의 `limits` 가 같은 객체인 동안 같은 객체를 돌려준다.
 */
export function useHostLimits(): TwinLimits {
  const {limits} = useTwinHost();
  return useMemo(() => resolveTwinLimits(limits), [limits]);
}

export function useSaveDocument() {
  return useTwinHost().useSaveDocument();
}

export function useReplaceBindings() {
  return useTwinHost().useReplaceBindings();
}

/** 훅이 아닌 함수(주소 · 오류 해석)를 렌더 중에 꺼내 둔다. */
export function useHostFunctions() {
  const host = useTwinHost();
  return {
    assetModelUrl: host.assetModelUrl,
    assetThumbnailUrl: host.assetThumbnailUrl,
    modelContentUrl: host.modelContentUrl,
    writeValues: host.writeValues,
    errorText: host.errorText,
    saveConflict: host.saveConflict,
    saveThumbnail: host.thumbnail?.save,
    modelInUse: host.models?.modelInUse,
    screenImageUrl: host.screenImages?.imageUrl,
    putSegment: host.recordings?.putSegment,
    getSegment: host.recordings?.getSegment,
    finalizeRecording: host.recordings?.finalize,
  };
}

// host 는 화면이 떠 있는 동안 바뀌지 않으므로 묶음의 있고 없음도 렌더마다 같다. 아래 훅이 묶음에 따라 다른 훅을
// 부르는 것은 그래서 안전하다.

export function useModels() {
  const feature = useTwinHost().models;
  return feature ? feature.useModels() : EMPTY_QUERY;
}

/**
 * 캔버스에 넘길 올린 GLB 주소 함수. 모델 목록이 바뀌면 새 함수다 — 캔버스는 주소 함수가 바뀔 때 모델 노드의 주소를
 * 다시 묻는다. 주소가 모델을 올린 뒤에야 생기는 host(파일을 메모리에 두는 데모 등)에서 자리 표시였던 노드가
 * 채워진다.
 *
 * host 가 주소가 목록과 무관하다고 알리면(`models.stableContentUrl`) 목록을 읽지 않는다. 그때는 host 가 같은 동안
 * 같은 함수다. 목록을 그리지 않는 화면(뷰어)이 쓰지 않을 목록을 받지 않게 된다.
 */
export function useModelContentUrl() {
  const host = useTwinHost();
  // 위 주석과 같은 근거로 묶음과 표시에 따라 갈라 부른다(host 는 화면이 떠 있는 동안 바뀌지 않는다).
  const feature = host.models;
  const models =
    feature && feature.stableContentUrl !== true ? feature.useModels().data : undefined;
  return useMemo(() => {
    void models;
    return (model: {modelId: string; key: string}) => host.modelContentUrl(model);
  }, [host, models]);
}

export function useImportModel() {
  const feature = useTwinHost().models;
  return feature ? feature.useImportModel() : NOOP_MUTATION;
}

export function useUpdateModel() {
  const feature = useTwinHost().models;
  return feature ? feature.useUpdateModel() : NOOP_MUTATION;
}

export function useDeleteModel() {
  const feature = useTwinHost().models;
  return feature ? feature.useDeleteModel() : NOOP_MUTATION;
}

export function useScreenImages(options?: TwinListOptions) {
  const feature = useTwinHost().screenImages;
  return feature ? feature.useScreenImages(options) : EMPTY_QUERY;
}

export function useUploadScreenImage() {
  const feature = useTwinHost().screenImages;
  return feature ? feature.useUploadScreenImage() : NOOP_MUTATION;
}

export function useDeleteScreenImage() {
  const feature = useTwinHost().screenImages;
  return feature ? feature.useDeleteScreenImage() : NOOP_MUTATION;
}

export function useScenarios(sceneId: string) {
  const feature = useTwinHost().scenarios;
  return feature ? feature.useScenarios(sceneId) : EMPTY_QUERY;
}

export function useCreateScenario(sceneId: string) {
  const feature = useTwinHost().scenarios;
  return feature ? feature.useCreateScenario(sceneId) : NOOP_MUTATION;
}

export function useUpdateScenario(sceneId: string) {
  const feature = useTwinHost().scenarios;
  return feature ? feature.useUpdateScenario(sceneId) : NOOP_MUTATION;
}

export function useDeleteScenario(sceneId: string) {
  const feature = useTwinHost().scenarios;
  return feature ? feature.useDeleteScenario(sceneId) : NOOP_MUTATION;
}

export function useRecordings(sceneId: string) {
  const feature = useTwinHost().recordings;
  return feature ? feature.useRecordings(sceneId) : EMPTY_QUERY;
}

export function useCreateRecording(sceneId: string) {
  const feature = useTwinHost().recordings;
  return feature ? feature.useCreateRecording(sceneId) : NOOP_MUTATION;
}

export function useDeleteRecording(sceneId: string) {
  const feature = useTwinHost().recordings;
  return feature ? feature.useDeleteRecording(sceneId) : NOOP_MUTATION;
}
