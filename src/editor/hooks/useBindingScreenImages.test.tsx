import type {ReactNode} from 'react';

import {renderHook} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import {useBindingScreenImages} from '@/editor/hooks/useBindingScreenImages';
import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost} from '@/host/fake-host';
import type {TwinHost} from '@/host/host';
import type {TwinScreenImage} from '@/types/twin';

const IMAGE: TwinScreenImage = {
  id: 'image-1',
  project_id: 'project-1',
  name: '안내판',
  content_type: 'image/png',
  byte_size: 10,
  width: 640,
  height: 360,
  created_by: null,
  created_at: '2026-01-01T00:00:00.000Z',
};

const renderLibrary = () => null;

function renderImages(host: TwinHost) {
  return renderHook(() => useBindingScreenImages(renderLibrary), {
    wrapper: ({children}: {children: ReactNode}) => (
      <TwinHostProvider host={host}>{children}</TwinHostProvider>
    ),
  });
}

describe('useBindingScreenImages', () => {
  it('host 의 화면 그림과 받은 슬롯을 묶고, 다시 그려도 같은 값이다', () => {
    const {result, rerender} = renderImages(createFakeHost({screenImages: [IMAGE]}));
    const first = result.current;

    expect(first).toEqual({images: [IMAGE], phase: 'ready', renderLibrary});
    rerender();
    expect(result.current).toBe(first);
  });

  it('host 에 화면 그림 묶음이 없으면 undefined 다', () => {
    const {result} = renderImages(createFakeHost({}, {screenImages: undefined}));

    expect(result.current).toBeUndefined();
  });
});
