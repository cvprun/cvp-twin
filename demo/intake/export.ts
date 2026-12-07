/**
 * 데모의 씬 파일(`<이름>.twin.json`, docs/guides/document-format.md 의 "내보내기 파일")의 꼴과 내보내기. 문서 ·
 * 바인딩 · 채널 값 · 시나리오를 담고, 놓은 GLB · 화면 그림은 싣지 않는다. 읽기(zod 검사)는 `twin-file.ts` 가 하고,
 * 처음 파일을 받을 때 읽는다(빈 화면이 zod 를 받지 않는다).
 */
import type {z} from 'zod';

import {
  parseTwinDocument,
  serializeTwinDocument,
  type TwinBindingInput,
  type TwinChannelValue,
  type TwinDocument,
  type twinScenarioSpecSchema,
} from '@cvprun/twin/core';

import type {DemoState} from '~/host/store';

export const TWIN_FILE_FORMAT = 'cvp-twin';
export const TWIN_FILE_VERSION = 1;
export const TWIN_FILE_SUFFIX = '.twin.json';

export interface TwinFileScenario {
  name: string;
  description: string;
  spec: z.output<typeof twinScenarioSpecSchema>;
}

export interface TwinFile {
  format: typeof TWIN_FILE_FORMAT;
  version: typeof TWIN_FILE_VERSION;
  name: string;
  document: TwinDocument;
  bindings: TwinBindingInput[];
  channels: Record<string, TwinChannelValue>;
  scenarios: TwinFileScenario[];
}

/** 지금 씬을 파일로 만든다. 씬이 없으면 null. */
export function buildTwinFile(state: DemoState): TwinFile | null {
  const {scene} = state;
  if (!scene) return null;
  return {
    format: TWIN_FILE_FORMAT,
    version: TWIN_FILE_VERSION,
    name: scene.name,
    document: serializeTwinDocument(parseTwinDocument(scene.document)),
    bindings: scene.bindings.map(({id: _id, ...binding}) => binding),
    channels: Object.fromEntries(
      Object.entries(state.values).map(([key, reading]) => [key, reading.value])
    ),
    scenarios: state.scenarios.map(scenario => ({
      name: scenario.name,
      description: scenario.description,
      spec: scenario.spec as TwinFileScenario['spec'],
    })),
  };
}

/** 내려받을 파일 이름. 파일 이름에 쓸 수 없는 글자를 뺀다. */
export function twinFileName(sceneName: string): string {
  const base = sceneName
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `${base || 'scene'}${TWIN_FILE_SUFFIX}`;
}

/**
 * 내보내기에 들어가지 않는 파일: 씬에 놓인 GLB(모델 이름, 모르면 노드 이름)와 화면에 건 그림(그림 이름). 받는
 * 쪽은 같은 파일을 다시 놓아야 그 자리가 채워진다.
 */
export function filesLeftOut(state: DemoState): string[] {
  const {scene} = state;
  if (!scene) return [];
  const names = new Set<string>();
  for (const node of parseTwinDocument(scene.document)) {
    if (node.source.kind === 'model') {
      const {modelId} = node.source;
      const model = state.models.find(entry => entry.id === modelId);
      names.add(model ? model.file_name : node.name);
    }
  }
  for (const binding of scene.bindings) {
    if (binding.kind === 'screen_image') {
      const {imageId} = binding.target as {imageId: string};
      const image = state.screenImages.find(entry => entry.id === imageId);
      if (image) names.add(image.name);
    }
  }
  return [...names];
}
