import {useEffect, useMemo, useState, useSyncExternalStore} from 'react';

import {Search} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import BusyRegion from '@/ui/BusyRegion';
import Hint from '@/ui/Hint';
import LoadErrorNotice from '@/ui/LoadErrorNotice';
import LoadErrorPanel from '@/ui/LoadErrorPanel';
import ShimmerBlock from '@/ui/ShimmerBlock';
import {Input} from '@/ui/input';
import {ScrollArea} from '@/ui/scroll-area';
import {cn} from '@/ui/cn';
import {useControllableState} from '@/ui/useControllableState';
import type {QueryViewPhase} from '@/lib/view-phase';
import {localThumbnailKey, localThumbnails} from '@/lib/twin/asset-thumbnail-cache';
import {twinNs} from '@/i18n/useTwinI18n';
import type {TwinModel} from '@/types/twin';
import type {TwinAsset, TwinAssetCategory} from '@/types/twin';

import ModelLibrary from '@/editor/components/ModelLibrary';

const CATEGORIES: TwinAssetCategory[] = [
  // 환경이 맨 앞이다 — 빈 씬에서 가장 먼저 놓는 것이 하늘·바닥이고, 그 뒤에 설비가 선다.
  'environment',
  'conveyor',
  'machine',
  'robot',
  'storage',
  'vehicle',
  'infrastructure',
  'sensor',
  'prop',
  'person',
];

/** 골격 카드 수 — 두 열로 세 줄. */
const SKELETON_CARDS = 6;

/**
 * 카탈로그를 받기 전의 골격 — 분류 제목 한 줄과 두 열 카드(썸네일 + 이름)로, 아래 실제
 * 카드와 같은 높이 · 여백이다.
 */
function AssetGridSkeleton() {
  return (
    <section>
      <span className="mb-1.5 flex h-4 items-center px-0.5">
        <ShimmerBlock className="h-2.5 w-16" />
      </span>
      <div className="grid grid-cols-2 gap-1.5">
        {Array.from({length: SKELETON_CARDS}, (_unused, index) => (
          <div
            key={index}
            data-testid="asset-card-skeleton"
            className={cn(
              'flex flex-col gap-1 rounded-md border p-2',
              index === SKELETON_CARDS - 1 && 'opacity-60'
            )}
          >
            <ShimmerBlock className="h-14 w-full" delayMs={index * 80} />
            <span className="flex h-[15px] items-center">
              <ShimmerBlock className="h-2.5 w-3/4" delayMs={index * 80} />
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

/** 에셋 브라우저의 탭. 올린 모델 탭은 `models` 가 있을 때만 있다. */
export type AssetBrowserTab = 'catalog' | 'models';

export interface AssetBrowserProps {
  /** 카탈로그 전체(`useTwinAssetCatalog`). 분류 · 검색은 여기서 거른다. 받기 전이면 `undefined` 다. */
  assets?: readonly TwinAsset[];
  /** 카탈로그의 받기 상태. 받기 전 · 실패를 "조건에 맞는 에셋 없음" 으로 보이지 않는다. */
  phase?: QueryViewPhase;
  /** 받아 둔 카탈로그를 다시 받다가 실패했다. 목록 위에 한 줄로 알린다. */
  stale?: boolean;
  /** 실패 패널 · 알림 줄의 '다시 시도'. */
  onRetry?: () => void;
  /**
   * 구워 둔 썸네일 주소. 없거나 `null` 이면 이 브라우저가 그린 임시 그림, 그것도 없으면 발자국 도형이다
   * (`AssetPreview`).
   */
  thumbnailUrl?: (asset: TwinAsset) => string | null;
  /** 지금 탭. 주면 controlled 다. */
  tab?: AssetBrowserTab;
  defaultTab?: AssetBrowserTab;
  onTabChange?: (tab: AssetBrowserTab) => void;
  /** 고른 분류. `null` 은 전체다. 주면 controlled 다. */
  category?: TwinAssetCategory | null;
  defaultCategory?: TwinAssetCategory | null;
  onCategoryChange?: (category: TwinAssetCategory | null) => void;
  /** 검색어. slug · 태그 · 이름(번역된 빌더 이름 포함)에 건다. 주면 controlled 다. */
  search?: string;
  defaultSearch?: string;
  onSearchChange?: (search: string) => void;
  /** 카탈로그 항목을 씬에 놓는다. */
  onPlace?: (asset: TwinAsset) => void;
  /**
   * 이미 씬에 있는 환경 빌더 id 들. 환경은 빌더당 하나만 서므로(둘째 하늘은 조용히
   * 무시된다) 놓기 전에 막는 편이 정직하다.
   */
  placedBuilderIds?: ReadonlySet<string>;
  /**
   * 프로젝트가 올린 GLB 목록. 전역 카탈로그와 탭으로 갈라 둔 이유는 출처가 다르기
   * 때문이다 — 카탈로그는 플랫폼이 큐레이션해 모두에게 같은 것을 주고, 이쪽은 이
   * 프로젝트의 파일이라 지우면 우리 씬이 손상된다. 없으면(host 에 모델 묶음이 없다) 올린 모델 탭이 없다.
   */
  models?: readonly TwinModel[];
  /** 모델 탭의 저작 버튼(가져오기·배치·이름 변경·삭제)을 연다. */
  canAuthor?: boolean;
  onPlaceModel?: (model: TwinModel) => void;
  onImportModel?: () => void;
  onRenameModel?: (model: TwinModel, name: string) => void;
  onDeleteModel?: (model: TwinModel, force: boolean) => void;
  /** 서버가 "씬이 쓰고 있다"고 거절한 결과. 라이브러리가 개수를 들고 다시 묻는다. */
  blockedDelete?: {model: TwinModel; count: number} | null;
  onDismissBlockedDelete?: () => void;
  className?: string;
}

/**
 * 에셋 브라우저.
 *
 * 분류 칩을 트리 대신 쓴 이유: 분류가 열 개뿐이라 트리는 접고 펴는 동작만
 * 늘리고, 배치 작업 중에는 패널 폭을 캔버스에 내주는 편이 낫다.
 */
export default function AssetBrowser({
  assets: catalog,
  phase = 'ready',
  stale = false,
  onRetry,
  thumbnailUrl,
  tab: tabProp,
  defaultTab = 'catalog',
  onTabChange,
  category: categoryProp,
  defaultCategory = null,
  onCategoryChange,
  search: searchProp,
  defaultSearch = '',
  onSearchChange,
  onPlace,
  placedBuilderIds,
  models,
  canAuthor = false,
  onPlaceModel,
  onImportModel,
  onRenameModel,
  onDeleteModel,
  blockedDelete = null,
  onDismissBlockedDelete,
  className,
}: AssetBrowserProps) {
  const {t} = useTranslation(twinNs);
  const [tab, setTab] = useControllableState({
    value: tabProp,
    defaultValue: defaultTab,
    onChange: onTabChange,
  });
  const [category, setCategory] = useControllableState({
    value: categoryProp,
    defaultValue: defaultCategory,
    onChange: onCategoryChange,
  });
  const [search, setSearch] = useControllableState({
    value: searchProp,
    defaultValue: defaultSearch,
    onChange: onSearchChange,
  });

  // 분류 · 검색은 받은 카탈로그에서 거른다. 검색은 slug · 태그 · 이름(번역된 빌더 이름 포함)에 건다.
  // 모델 목록이 없으면(host 에 모델 묶음이 없다) 올린 GLB 가 없다 — 탭을 그리지 않는다.
  const hasModels = models !== undefined;
  const query = search.trim().toLowerCase();
  const assets = catalog?.filter(
    asset =>
      (!category || asset.category === category) &&
      (!query ||
        [
          asset.slug,
          asset.name,
          ...asset.tags,
          asset.is_parametric ? t(`parametric.${asset.name}` as never) : '',
        ].some(text => String(text).toLowerCase().includes(query)))
  );
  const grouped = useMemo(() => {
    const map = new Map<TwinAssetCategory, TwinAsset[]>();
    for (const asset of assets ?? []) {
      const list = map.get(asset.category) ?? [];
      list.push(asset);
      map.set(asset.category, list);
    }
    return map;
  }, [assets]);

  const tabs = [
    {key: 'catalog' as const, label: t('editor.catalog')},
    ...(hasModels ? [{key: 'models' as const, label: t('editor.projectModels')}] : []),
  ];

  return (
    <aside className={cn('flex min-h-0 flex-col', className)}>
      <div className="flex shrink-0 border-b" role="tablist">
        {tabs.map(item => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            onClick={() => setTab(item.key)}
            className={cn(
              'flex-1 border-b-2 px-2 py-1.5 text-xs',
              tab === item.key
                ? 'border-primary font-medium'
                : 'border-transparent text-muted-foreground'
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'models' && hasModels ? (
        <ModelLibrary
          className="flex-1"
          models={models}
          canAuthor={canAuthor}
          onPlace={onPlaceModel}
          onImport={onImportModel}
          onRename={onRenameModel}
          onDelete={onDeleteModel}
          blockedDelete={blockedDelete}
          onDismissBlocked={onDismissBlockedDelete}
        />
      ) : (
        <>
          <div className="space-y-2 border-b p-3">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder={t('editor.searchAssets')}
                className="pl-8"
                aria-label={t('editor.searchAssets')}
              />
            </div>
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => setCategory(null)}
                aria-pressed={category === null}
                className={`rounded-full border px-2 py-0.5 text-xs ${
                  category === null
                    ? 'border-primary bg-accent'
                    : 'text-muted-foreground'
                }`}
              >
                {t('editor.allCategories')}
              </button>
              {CATEGORIES.map(item => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setCategory(category === item ? null : item)}
                  aria-pressed={category === item}
                  className={`rounded-full border px-2 py-0.5 text-xs ${
                    category === item
                      ? 'border-primary bg-accent'
                      : 'text-muted-foreground'
                  }`}
                >
                  {t(`category.${item}`)}
                </button>
              ))}
            </div>
          </div>

          <ScrollArea className="h-[calc(100%-6.5rem)]">
            {phase === 'ready' && stale && (
              <LoadErrorNotice onRetry={onRetry} className="m-3 mb-0" />
            )}
            {phase === 'loading' ? (
              <BusyRegion label={t('common.loading')} className="p-3">
                <AssetGridSkeleton />
              </BusyRegion>
            ) : phase === 'failed' ? (
              <div className="p-3">
                <LoadErrorPanel size="compact" onRetry={onRetry} />
              </div>
            ) : !assets?.length ? (
              <p className="p-6 text-center text-sm text-muted-foreground">
                {t('editor.noAssets')}
              </p>
            ) : (
              <div className="space-y-4 p-3">
                {[...grouped.entries()].map(([group, items]) => (
                  <section key={group}>
                    <h3 className="mb-1.5 px-0.5 text-xs font-medium text-muted-foreground">
                      {t(`category.${group}`)}
                    </h3>
                    <div className="grid grid-cols-2 gap-1.5">
                      {items.map(asset => {
                        const placed = Boolean(
                          asset.builder_id && placedBuilderIds?.has(asset.builder_id)
                        );
                        return (
                          <Hint
                            key={asset.slug}
                            label={
                              placed
                                ? t('editor.environmentPlaced')
                                : `${asset.author} · ${asset.license.toUpperCase()}`
                            }
                          >
                            <button
                              type="button"
                              disabled={placed}
                              onClick={() => onPlace?.(asset)}
                              className="flex flex-col items-start gap-1 rounded-md border p-2 text-left transition-colors hover:border-primary hover:bg-accent/40 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-border disabled:hover:bg-transparent"
                            >
                              <AssetPreview asset={asset} thumbnailUrl={thumbnailUrl} />
                              <span className="line-clamp-2 text-xs leading-tight">
                                {asset.is_parametric
                                  ? t(`parametric.${asset.name}` as never)
                                  : asset.name}
                              </span>
                            </button>
                          </Hint>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </ScrollArea>
        </>
      )}
    </aside>
  );
}

/**
 * 이 브라우저가 그린 임시 썸네일(`asset-thumbnail-cache`). 카드가 화면에 들어오면 굽기 줄에 세우고, 차례가 오기
 * 전에 나가면 뺀다 — 굴려 지나간 카드까지 굽지 않는다. 그릴 수 없으면(파라메트릭이 아니다 · WebGL 이나
 * IntersectionObserver 가 없다) 주소는 늘 null 이다.
 */
function useLocalThumbnail(
  asset: TwinAsset,
  wanted: boolean
): [url: string | null, observe: (element: HTMLElement | null) => void] {
  const store = localThumbnails();
  const url = useSyncExternalStore(
    store.subscribe,
    () => store.get(asset),
    () => null
  );
  const [element, setElement] = useState<HTMLElement | null>(null);
  // 그릴 수 없는 에셋(GLB)은 지켜보지도 않는다.
  const pending = wanted && url === null && localThumbnailKey(asset) !== null;

  useEffect(() => {
    if (!pending || !element || typeof IntersectionObserver === 'undefined') {
      return;
    }
    let release: (() => void) | null = null;
    const observer = new IntersectionObserver(entries => {
      const visible = entries[entries.length - 1]?.isIntersecting ?? false;
      if (visible && !release) {
        release = store.request(asset);
      } else if (!visible && release) {
        release();
        release = null;
      }
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      release?.();
    };
  }, [asset, element, pending, store]);

  return [wanted ? url : null, setElement];
}

/**
 * 썸네일. 세 단으로 물러난다:
 *
 * 1. `thumbnailUrl` 이 준 주소(host 가 구워 둔 그림). 있으면 늘 이것이다
 * 2. 주소가 없거나 읽지 못한 파라메트릭 에셋은 이 브라우저가 한 번 그린 임시 그림
 * 3. 그것도 없으면(굽는 중 · 그릴 수 없다 · GLB 에셋) 발자국 비율을 그린 도형
 *
 * 카드마다 3D 미리보기를 렌더링하면 수십 개짜리 그리드가 첫 화면부터 멈춘다. 2 는 그것이 아니다 — 보이는 카드만
 * 한 장씩 구워 `<img>` 로 건다. 구워서 올리는 일은 여전히 host 의 것이고, host 가 나중에 주소를 주면 1 로 돌아간다.
 */
function AssetPreview({
  asset,
  thumbnailUrl,
}: {
  asset: TwinAsset;
  thumbnailUrl?: (asset: TwinAsset) => string | null;
}) {
  const hosted = thumbnailUrl?.(asset) ?? null;
  // 읽지 못한 주소를 기억한다(참 · 거짓이 아니라 주소다). 다시 구워 주소가 바뀌면 새 주소로 다시 건다.
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  // 그린 그림을 걸지 못했다(CSP 가 blob: 을 막는다). 다시 굽지 않고 도형으로 둔다.
  const [drawnBroken, setDrawnBroken] = useState(false);
  const baked = hosted && hosted !== brokenUrl ? hosted : null;
  const [drawn, observe] = useLocalThumbnail(asset, baked === null && !drawnBroken);
  const source = baked ?? drawn;

  const width = asset.bbox.w ?? 1;
  const depth = asset.bbox.d ?? 1;
  const height = asset.bbox.h ?? 1;
  const longest = Math.max(width, depth, height, 0.1);
  return (
    <span
      ref={observe}
      className={cn(
        'flex h-14 w-full items-center justify-center rounded bg-muted',
        source && 'overflow-hidden'
      )}
    >
      {source ? (
        <img
          src={source}
          alt=""
          className="h-full w-full object-contain"
          decoding="async"
          // 읽지 못하면 다음 단으로 물러난다 — 도형으로도 무엇인지는 알아볼 수 있다.
          onError={() => (baked ? setBrokenUrl(baked) : setDrawnBroken(true))}
        />
      ) : (
        <span
          className="rounded-sm bg-primary/25 ring-1 ring-primary/40"
          style={{
            width: `${Math.max(8, (width / longest) * 44)}px`,
            height: `${Math.max(8, (height / longest) * 44)}px`,
          }}
        />
      )}
    </span>
  );
}
