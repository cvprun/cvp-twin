import {act, renderHook} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import {createTwinEditor} from '@/editor/hooks/useTwinEditor';
import {usePlacement} from '@/editor/hooks/usePlacement';
import {createTwinNode} from '@/lib/twin/document';
import {builtinTwinAssets} from '@/lib/twin/parametric/catalog';
import type {TwinAsset} from '@/types/twin';

function asset(slug: string): TwinAsset {
  const found = builtinTwinAssets().find(entry => entry.slug === slug);
  if (!found) {
    throw new Error(`카탈로그에 ${slug} 가 없다`);
  }
  return found;
}

describe('usePlacement', () => {
  it('파라메트릭 에셋은 지금 언어의 이름과 빌더 기본값으로 놓는다', () => {
    const editor = createTwinEditor();
    const {result} = renderHook(() => usePlacement(editor));

    act(() => result.current.placeAsset(asset('conveyor-belt')));

    expect(editor.store.getState().nodes[0]).toMatchObject({
      name: '벨트 컨베이어',
      source: {kind: 'parametric', builderId: 'conveyor-belt'},
    });
    expect(editor.store.getState().dirty).toBe(true);
  });

  it('GLB 에셋은 카탈로그의 이름으로 놓는다', () => {
    const editor = createTwinEditor();
    const {result} = renderHook(() => usePlacement(editor));

    act(() =>
      result.current.placeAsset({
        ...asset('conveyor-belt'),
        slug: 'press',
        name: 'Press',
        is_parametric: false,
        builder_id: null,
        has_model: true,
      })
    );

    expect(editor.store.getState().nodes[0]).toMatchObject({
      name: 'Press',
      source: {kind: 'asset', slug: 'press'},
    });
  });

  it('이미 선 환경 빌더를 모으고, 노드가 바뀌면 다시 센다', () => {
    const sky = createTwinNode(
      {kind: 'parametric', builderId: 'sky-dome', params: {}},
      {id: 'sky-1'}
    );
    const editor = createTwinEditor({nodes: [sky]});
    const {result} = renderHook(() => usePlacement(editor));
    expect([...result.current.placedEnvironment]).toEqual(['sky-dome']);

    act(() => {
      editor.actions.selectNode('sky-1');
      editor.actions.removeSelected();
    });
    expect([...result.current.placedEnvironment]).toEqual([]);
  });
});
