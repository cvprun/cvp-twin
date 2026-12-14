import type {ReactNode} from 'react';

import {renderHook} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import {useTwinModelUrls} from '@/canvas/useTwinModelUrls';
import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost} from '@/host/fake-host';

describe('useTwinModelUrls', () => {
  it('host 의 주소 함수를 캔버스에 넘길 꼴로 꺼낸다', () => {
    const host = createFakeHost(
      {},
      {
        assetModelUrl: slug => `/assets/${slug}.glb`,
        modelContentUrl: ({modelId, key}) => `/models/${modelId}/${key}`,
      }
    );
    const {result} = renderHook(() => useTwinModelUrls(), {
      wrapper: ({children}: {children: ReactNode}) => (
        <TwinHostProvider host={host}>{children}</TwinHostProvider>
      ),
    });

    expect(result.current.assetModelUrl('press')).toBe('/assets/press.glb');
    expect(result.current.modelContentUrl({modelId: 'm1', key: 'press.glb'})).toBe(
      '/models/m1/press.glb'
    );
  });
});
