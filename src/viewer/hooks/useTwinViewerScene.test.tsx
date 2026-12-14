import type {ReactNode} from 'react';

import {renderHook} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost, fakeScene} from '@/host/fake-host';
import type {TwinHost} from '@/host/host';
import {useTwinViewerScene} from '@/viewer/hooks/useTwinViewerScene';
import type {TwinBinding} from '@/types/twin';

const BINDING = {
  id: 'b1',
  nodeId: 'oven-1',
  slot: 'temp',
  kind: 'value',
  key: 'oven-1.temp',
  target: {initial: 20},
  rules: {},
} as TwinBinding;

const SCENE = fakeScene({
  document: {
    version: 2,
    units: 'meter',
    nodes: [
      {
        id: 'oven-1',
        name: '오븐',
        source: {kind: 'parametric', builderId: 'machine-cabinet', params: {}},
      },
    ],
  } as never,
  bindings: [BINDING],
});

function renderScene(host: TwinHost) {
  return renderHook(() => useTwinViewerScene('scene-1'), {
    wrapper: ({children}: {children: ReactNode}) => (
      <TwinHostProvider host={host}>{children}</TwinHostProvider>
    ),
  });
}

describe('useTwinViewerScene', () => {
  it('받은 씬의 노드 · 바인딩 · 쓰기 권한 · host 의 시각 형식을 낸다', () => {
    const {result} = renderScene(createFakeHost({scene: SCENE, writable: false}));

    expect(result.current).toMatchObject({phase: 'ready', canAuthor: false});
    expect(result.current.nodes.map(node => node.name)).toEqual(['오븐']);
    expect(result.current.bindings).toEqual([BINDING]);
    expect(result.current.toISOString(Date.UTC(2026, 0, 1))).toBe(
      '2026-01-01T00:00:00.000Z'
    );
  });

  it('씬이 없으면 노드 · 바인딩이 비고, 다시 그려도 같은 목록이다', () => {
    const {result, rerender} = renderScene(createFakeHost({scene: null}));
    const {nodes, bindings} = result.current;

    expect(result.current.scene).toBeNull();
    expect(nodes).toEqual([]);
    expect(bindings).toEqual([]);
    rerender();
    expect(result.current.nodes).toBe(nodes);
    expect(result.current.bindings).toBe(bindings);
  });
});
