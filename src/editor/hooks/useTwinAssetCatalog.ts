import {useAssets, useHostFunctions} from '@/host/hooks';
import {resolveQueryPhase, type QueryViewPhase} from '@/lib/view-phase';
import type {TwinAsset} from '@/types/twin';

/** 에셋 카탈로그. 이름이 `AssetBrowser` 의 prop 과 같아 그대로 펼쳐 넘긴다(`<AssetBrowser {...catalog} />`). */
export interface TwinAssetCatalog {
  /** 받은 카탈로그 전체. 받기 전이거나 처음부터 받지 못했으면 `undefined` 다. 분류 · 검색은 조각이 거른다. */
  assets: readonly TwinAsset[] | undefined;
  phase: QueryViewPhase;
  /** 받아 둔 카탈로그를 다시 받다가 실패했다. 목록은 두고 위에 한 줄로 알린다. */
  stale: boolean;
  /** 다시 받는다. */
  onRetry: () => void;
  /** host 가 구워 둔 썸네일 주소. 없으면 `null` 이고 조각이 그 자리를 채운다. */
  thumbnailUrl: (asset: TwinAsset) => string | null;
}

/**
 * host 의 에셋 카탈로그(`useAssets`)와 썸네일 주소(`assetThumbnailUrl`)를 `AssetBrowser` 가 받는 값으로 묶는다.
 * 카탈로그는 113행 남짓이라 한 번에 받는다(원본은 분류 · 검색을 서버에 물었다).
 */
export function useTwinAssetCatalog(): TwinAssetCatalog {
  const query = useAssets();
  const {assetThumbnailUrl} = useHostFunctions();
  const isError = query.isError ?? false;
  // 받기 전 · 실패를 "조건에 맞는 에셋 없음" 으로 보이지 않는다.
  const phase = resolveQueryPhase({
    isLoading: query.isLoading,
    isError,
    hasData: query.data !== undefined,
  });
  return {
    assets: query.data,
    phase,
    stale: phase === 'ready' && isError,
    onRetry: () => void query.refetch?.(),
    thumbnailUrl: assetThumbnailUrl,
  };
}
