import {renderHook} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import {useTwinScreenMedia} from '@/canvas/useTwinScreenMedia';
import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost} from '@/host/fake-host';
import type {TwinHost} from '@/host/host';

const BINDINGS = [
  {
    nodeId: 'wall',
    slot: 'image',
    kind: 'screen_image' as const,
    target: {imageId: 'i1'},
  },
  {nodeId: 'belt', slot: 'speed', kind: 'value' as const, target: {initial: 1}},
  {
    nodeId: 'panel',
    slot: 'image',
    kind: 'screen_image' as const,
    target: {imageId: null},
  },
];

function render(host: TwinHost, bindings = BINDINGS) {
  return renderHook(() => useTwinScreenMedia(bindings), {
    wrapper: ({children}) => (
      <TwinHostProvider host={host}>{children}</TwinHostProvider>
    ),
  });
}

describe('useTwinScreenMedia', () => {
  it('화면 바인딩을 노드별 이미지로 풀고 주소는 host 가 정한다', () => {
    const {result} = render(createFakeHost());

    expect(result.current).toEqual({
      wall: {imageId: 'i1', url: 'memory://screen-images/i1'},
    });
  });

  it('주소가 null 인 그림은 빼고, 남는 것이 없으면 undefined 다', () => {
    const base = createFakeHost();
    const host = createFakeHost(
      {},
      {screenImages: {...base.screenImages!, imageUrl: () => null}}
    );

    expect(render(host).result.current).toBeUndefined();
  });

  it('화면 그림 묶음이 없으면 undefined 다', () => {
    const host = createFakeHost({}, {screenImages: undefined});

    expect(render(host).result.current).toBeUndefined();
  });

  it('화면 바인딩이 없으면 undefined 다', () => {
    expect(render(createFakeHost(), [BINDINGS[1]]).result.current).toBeUndefined();
  });
});
