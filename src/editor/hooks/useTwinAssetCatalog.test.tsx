import type {ReactNode} from 'react';

import {renderHook} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {useTwinAssetCatalog} from '@/editor/hooks/useTwinAssetCatalog';
import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost} from '@/host/fake-host';
import type {TwinHost} from '@/host/host';
import {builtinTwinAssets} from '@/lib/twin/parametric/catalog';
import type {TwinAsset} from '@/types/twin';

function catalogOf(host: TwinHost) {
  return renderHook(() => useTwinAssetCatalog(), {
    wrapper: ({children}: {children: ReactNode}) => (
      <TwinHostProvider host={host}>{children}</TwinHostProvider>
    ),
  }).result;
}

describe('useTwinAssetCatalog', () => {
  it('host 의 카탈로그와 썸네일 주소를 그대로 낸다', () => {
    const thumbnailUrl = (asset: TwinAsset) => `/thumbs/${asset.slug}`;
    const result = catalogOf(createFakeHost({}, {assetThumbnailUrl: thumbnailUrl}));

    expect(result.current.assets).toEqual(builtinTwinAssets());
    expect(result.current.phase).toBe('ready');
    expect(result.current.stale).toBe(false);
    expect(result.current.thumbnailUrl).toBe(thumbnailUrl);
  });

  // host 는 자기 저장소의 열을 얹은 행을 넘겨도 된다. 그 열로 주소를 정하므로 훅이 행을 베끼지 않는다.
  it('host 가 넓은 행을 주면 그 객체를 그대로 내고, 썸네일 주소가 그 열을 읽는다', () => {
    const stored = {...builtinTwinAssets()[0], thumbnail_version: '1k9'};
    const rows: readonly TwinAsset[] = [stored];
    const result = catalogOf(
      createFakeHost(
        {},
        {
          useAssets: () => ({data: rows, isLoading: false}),
          assetThumbnailUrl: (asset: TwinAsset) =>
            `/thumbs/${asset.slug}?v=${(asset as typeof stored).thumbnail_version}`,
        }
      )
    );

    const [asset] = result.current.assets ?? [];
    expect(asset).toBe(stored);
    expect(result.current.thumbnailUrl(asset)).toBe(`/thumbs/${stored.slug}?v=1k9`);
  });

  it('받는 중이면 loading 이다', () => {
    const result = catalogOf(
      createFakeHost({}, {useAssets: () => ({data: undefined, isLoading: true})})
    );

    expect(result.current.assets).toBeUndefined();
    expect(result.current.phase).toBe('loading');
  });

  it('처음부터 받지 못하면 failed 이고, 다시 시도가 host 의 refetch 를 부른다', () => {
    const refetch = vi.fn();
    const result = catalogOf(
      createFakeHost(
        {},
        {useAssets: () => ({data: undefined, isLoading: false, isError: true, refetch})}
      )
    );

    expect(result.current.phase).toBe('failed');
    result.current.onRetry();
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('받아 둔 카탈로그를 다시 받다가 실패하면 ready 이고 stale 이다', () => {
    const kept = builtinTwinAssets().slice(0, 1);
    const result = catalogOf(
      createFakeHost(
        {},
        {
          useAssets: () => ({
            data: kept,
            isLoading: false,
            isError: true,
            refetch: () => {},
          }),
        }
      )
    );

    expect(result.current.assets).toBe(kept);
    expect(result.current.phase).toBe('ready');
    expect(result.current.stale).toBe(true);
  });

  // 메모리에서 읽는 host 는 refetch 를 주지 않는다. 다시 시도가 던지지 않는다.
  it('refetch 가 없는 host 에서 다시 시도는 아무것도 하지 않는다', () => {
    const result = catalogOf(createFakeHost());

    expect(() => result.current.onRetry()).not.toThrow();
  });
});
