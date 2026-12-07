/**
 * 놓은 파일 받기(docs/guides/demo-app.md). 씬 파일(`.twin.json`)은 씬을 열고, 그림(PNG · JPEG · WebP)은 화면 그림에
 * 더하고, GLB 는 자리 표시로 남은 모델이면 곧바로 채우고 아니면 편집기의 모델 가져오기로, DXF 는 편집기의 평면도
 * 가져오기로 넘긴다. 편집기의 가져오기는 한 번에 하나다. 앱이 처음 파일을 받을 때 읽는다(라이브러리의 GLB 검사가
 * three 를 끌어온다).
 */
import {inspectGlb, inspectScreenImage, modelImportOf} from '@cvprun/twin';

import {addModel, addScreenImage, placedModelIds} from '~/host/actions';
import type {DemoState, Store} from '~/host/store';
import {modelIdOf} from '~/intake/model-id';
import type {TwinFile} from '~/intake/export';
import {parseTwinFile} from '~/intake/twin-file';

export type DroppedKind = 'scene' | 'model' | 'floorplan' | 'image' | 'unknown';

/** 파일 이름으로 가른다. 씬 파일은 `.twin.json` 이 아니어도 `.json` 이면 읽어 본다. */
export function kindOf(file: File): DroppedKind {
  const name = file.name.toLowerCase();
  if (name.endsWith('.json')) return 'scene';
  if (name.endsWith('.glb')) return 'model';
  if (name.endsWith('.dxf')) return 'floorplan';
  if (/\.(png|jpe?g|webp)$/.test(name)) return 'image';
  return 'unknown';
}

export interface DropPlan {
  /** 열 씬 파일. 여럿이면 첫 것이다. */
  scene: File | null;
  models: File[];
  floorplans: File[];
  images: File[];
  /** 모르는 형식 · 두 번째부터의 씬 파일. */
  skipped: File[];
}

export function planDrop(files: readonly File[]): DropPlan {
  const plan: DropPlan = {
    scene: null,
    models: [],
    floorplans: [],
    images: [],
    skipped: [],
  };
  for (const file of files) {
    switch (kindOf(file)) {
      case 'scene':
        if (plan.scene) plan.skipped.push(file);
        else plan.scene = file;
        break;
      case 'model':
        plan.models.push(file);
        break;
      case 'floorplan':
        plan.floorplans.push(file);
        break;
      case 'image':
        plan.images.push(file);
        break;
      default:
        plan.skipped.push(file);
    }
  }
  return plan;
}

/** 씬 파일을 읽는다. 읽지 못하면 `TwinFileError` 를 던진다. */
export async function readSceneFile(file: File): Promise<TwinFile> {
  return parseTwinFile(await file.text());
}

export interface ImageIntake {
  added: string[];
  /** 더하지 못한 그림의 파일 이름. */
  rejected: string[];
}

const IMAGE_TYPES: Readonly<Record<string, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

/**
 * 형식(MIME)이 빈 그림 파일에 확장자의 형식을 붙인다. 라이브러리는 형식으로 그림을 가리는데, 놓은 파일이나 받은
 * 파일은 형식이 빌 때가 있다.
 */
export function withImageType(file: File): File {
  if (file.type) return file;
  const type =
    IMAGE_TYPES[file.name.slice(file.name.lastIndexOf('.') + 1).toLowerCase()];
  return type
    ? new File([file], file.name, {type, lastModified: file.lastModified})
    : file;
}

/** 그림을 화면 그림에 더한다(형식 · 크기 · 가로세로를 라이브러리가 본다). */
export async function addImages(
  store: Store<DemoState>,
  files: readonly File[]
): Promise<ImageIntake> {
  const result: ImageIntake = {added: [], rejected: []};
  for (const dropped of files) {
    const file = withImageType(dropped);
    const inspection = await inspectScreenImage(file);
    if (inspection.ok) {
      addScreenImage(store, {
        file,
        name: inspection.name,
        width: inspection.width,
        height: inspection.height,
      });
      result.added.push(file.name);
    } else {
      result.rejected.push(file.name);
    }
  }
  return result;
}

export interface ModelIntake {
  /** 자리 표시로 남아 있던 노드를 채운 GLB. */
  restored: string[];
  /** 새 모델이라 편집기의 가져오기로 넘길 GLB. */
  fresh: File[];
  /** 검사에 걸린 GLB(자리 표시를 채우려 했으나 읽지 못했다). */
  rejected: string[];
}

/**
 * GLB 를 가른다. 씬의 모델 노드가 가리키는데 파일이 없는 모델(내보낸 씬을 다시 연 것)이면 검사해 곧바로 더한다 —
 * 그 노드가 채워진다. 나머지는 새 모델이다.
 */
export async function sortModels(
  store: Store<DemoState>,
  files: readonly File[]
): Promise<ModelIntake> {
  const result: ModelIntake = {restored: [], fresh: [], rejected: []};
  for (const file of files) {
    const id = await modelIdOf(file);
    const state = store.getState();
    if (!placedModelIds(state).has(id) || state.modelUrls[id]) {
      result.fresh.push(file);
      continue;
    }
    const inspection = await inspectGlb(file);
    if (!inspection.ok) {
      result.rejected.push(file.name);
      continue;
    }
    addModel(store, {...modelImportOf(file, inspection), id});
    result.restored.push(file.name);
  }
  return result;
}
