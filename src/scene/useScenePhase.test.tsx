import type {ReactNode} from 'react';

import {act, renderHook} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost, fakeScene} from '@/host/fake-host';
import type {TwinHost, TwinSceneQuery} from '@/host/host';
import {useScenePhase} from '@/scene/useScenePhase';

function renderPhase(host: TwinHost) {
  return renderHook(() => useScenePhase('scene-1'), {
    wrapper: ({children}: {children: ReactNode}) => (
      <TwinHostProvider host={host}>{children}</TwinHostProvider>
    ),
  });
}

function sceneQuery(overrides: Partial<TwinSceneQuery>): TwinHost['useScene'] {
  return () => ({
    data: undefined,
    isLoading: false,
    isError: false,
    error: null,
    refetch: async () => ({}),
    ...overrides,
  });
}

describe('useScenePhase', () => {
  it('받기 전 · 실패 · 받음 · 없음을 가른다', () => {
    const host = (useScene: TwinHost['useScene']) => createFakeHost({}, {useScene});

    expect(renderPhase(host(sceneQuery({isLoading: true}))).result.current.phase).toBe(
      'loading'
    );
    expect(renderPhase(host(sceneQuery({isError: true}))).result.current.phase).toBe(
      'failed'
    );
    expect(renderPhase(createFakeHost()).result.current).toMatchObject({
      phase: 'ready',
      scene: {id: 'scene-1'},
    });
    // 성공한 null 만 없음이다.
    expect(renderPhase(createFakeHost({scene: null})).result.current).toMatchObject({
      phase: 'ready',
      scene: null,
    });
  });

  it('받아 둔 씬이 있으면 다시 받기가 실패해도 ready 다', () => {
    const {result} = renderPhase(
      createFakeHost({}, {useScene: sceneQuery({data: fakeScene(), isError: true})})
    );

    expect(result.current.phase).toBe('ready');
  });

  it('retry 는 다시 받고, reload 는 다시 받은 씬을 돌려준다', async () => {
    const scene = fakeScene({version: 9});
    const refetch = vi.fn(async () => ({data: scene}));
    const {result} = renderPhase(
      createFakeHost({}, {useScene: sceneQuery({isError: true, refetch})})
    );

    act(() => result.current.retry());
    expect(refetch).toHaveBeenCalledTimes(1);
    await expect(result.current.reload()).resolves.toBe(scene);
  });
});
