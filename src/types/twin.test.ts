import {describe, expect, it} from 'vitest';

import type {
  TwinAsset,
  TwinDocumentSaved,
  TwinModel,
  TwinRecording,
  TwinScenario,
  TwinScene,
  TwinSceneDetail,
  TwinScreenImage,
} from '@/types/twin';

/**
 * host 포트가 주고받는 행의 열을 고정한다. 단언은 컴파일 시점에 선다(`./build` 의 `tsc -b` 가 본다). 열을 더하거나
 * 빼면 여기서 타입 오류가 난다. 그때 docs/guides/host-port.md 의 "행의 꼴" 과 CHANGELOG.md 를 함께 고친다. 열을
 * 빼는 것은 받아 쓰는 쪽의 타입을 어긋나게 하는 변경이다.
 */
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

const COLUMNS = {
  asset: true satisfies Equal<
    keyof TwinAsset,
    | 'slug'
    | 'name'
    | 'category'
    | 'tags'
    | 'author'
    | 'license'
    | 'is_parametric'
    | 'builder_id'
    | 'params_schema'
    | 'bbox'
    | 'anim_slots'
  >,
  scene: true satisfies Equal<keyof TwinScene, 'id' | 'name' | 'version'>,
  sceneDetail: true satisfies Equal<
    keyof TwinSceneDetail,
    'id' | 'name' | 'version' | 'document' | 'bindings'
  >,
  documentSaved: true satisfies Equal<keyof TwinDocumentSaved, 'version'>,
  scenario: true satisfies Equal<
    keyof TwinScenario,
    'id' | 'name' | 'description' | 'spec'
  >,
  recording: true satisfies Equal<
    keyof TwinRecording,
    'id' | 'name' | 'ended_at' | 'segment_count'
  >,
  model: true satisfies Equal<
    keyof TwinModel,
    'id' | 'name' | 'file_name' | 'byte_size' | 'triangle_count' | 'bbox'
  >,
  screenImage: true satisfies Equal<
    keyof TwinScreenImage,
    'id' | 'name' | 'width' | 'height'
  >,
};

describe('host 포트의 행', () => {
  it('여덟 타입의 열을 컴파일 시점에 고정한다', () => {
    expect(Object.keys(COLUMNS)).toHaveLength(8);
  });

  it('host 는 더 넓은 행을 넘겨도 된다(자기 저장소의 열을 둔 채로)', () => {
    const stored = {
      id: 'model-1',
      name: 'press',
      file_name: 'press.glb',
      byte_size: 1024,
      triangle_count: 12,
      bbox: {w: 1, h: 2, d: 3},
      project_id: 'project-1',
      created_at: '2026-01-01T00:00:00.000Z',
    };
    const row: TwinModel = stored;

    expect(row.file_name).toBe('press.glb');
  });

  it('카탈로그도 더 넓은 행을 넘겨도 된다(출처 · 썸네일의 갱신 표지 등을 둔 채로)', () => {
    const stored = {
      slug: 'press',
      name: 'Press',
      category: 'machine' as const,
      tags: ['press'],
      author: 'CVP',
      license: 'cc0' as const,
      is_parametric: false,
      builder_id: null,
      params_schema: {},
      bbox: {w: 1, h: 2, d: 3},
      anim_slots: [],
      source_url: 'https://example.test/press',
      has_model: true,
      thumbnail_version: '1k9',
      updated_at: '2026-01-01T00:00:00.000Z',
    };
    const row: TwinAsset = stored;

    expect(row.slug).toBe('press');
  });
});
