import type {ReactNode} from 'react';

import {renderHook} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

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

function renderImages(host: TwinHost, options?: {enabled?: boolean}) {
  return renderHook(() => useBindingScreenImages(renderLibrary, options), {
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

  it('읽기를 꺼 두면 host 를 enabled 거짓으로 부르고, 목록 없이 loading 인 값을 낸다', () => {
    const base = createFakeHost({screenImages: [IMAGE]});
    const useList = vi.fn(base.screenImages!.useScreenImages);
    const host: TwinHost = {
      ...base,
      screenImages: {...base.screenImages!, useScreenImages: useList},
    };

    const {result} = renderImages(host, {enabled: false});

    expect(useList).toHaveBeenLastCalledWith({enabled: false});
    expect(result.current).toEqual({
      images: undefined,
      phase: 'loading',
      renderLibrary,
    });
  });

  it('읽기를 켜면 받은 목록으로 바뀐다', () => {
    const host = createFakeHost({screenImages: [IMAGE]});
    let enabled = false;
    const {result, rerender} = renderHook(
      () => useBindingScreenImages(renderLibrary, {enabled}),
      {
        wrapper: ({children}: {children: ReactNode}) => (
          <TwinHostProvider host={host}>{children}</TwinHostProvider>
        ),
      }
    );
    expect(result.current?.phase).toBe('loading');

    enabled = true;
    rerender();

    expect(result.current).toEqual({images: [IMAGE], phase: 'ready', renderLibrary});
  });

  it('묶음이 없으면 읽기를 꺼 두어도 undefined 다', () => {
    const {result} = renderImages(createFakeHost({}, {screenImages: undefined}), {
      enabled: false,
    });

    expect(result.current).toBeUndefined();
  });
});
