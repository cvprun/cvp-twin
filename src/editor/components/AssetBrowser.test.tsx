import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import AssetBrowser, {type AssetBrowserProps} from '@/editor/components/AssetBrowser';
import {localThumbnails} from '@/lib/twin/asset-thumbnail-cache';
import type {TwinModel} from '@/types/twin';
import type {TwinAsset} from '@/types/twin';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({t: (key: string) => key}),
}));

vi.mock('@/i18n/useTwinI18n', () => ({
  twinNs: 'cvpTwin',
  useTwinI18n: () => ({t: (key: string) => key}),
}));

/** 렌더 세션의 대역. jsdom 에는 WebGL 이 없다 — 굽기를 부탁받은 에셋만 적는다. */
const bakeMock = vi.fn<(asset: TwinAsset) => Promise<Blob | null>>();

vi.mock('@/lib/twin/asset-thumbnail', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/twin/asset-thumbnail')>()),
  createThumbnailSession: async () => ({render: bakeMock, dispose: () => {}}),
}));

/**
 * host 가 자기 저장소의 열을 얹어 넘기는 넓은 행. 조각은 `thumbnail_version` 을 모르고, 목록의 객체를 그대로
 * `thumbnailUrl` 에 넘긴다.
 */
interface StoredAsset extends TwinAsset {
  thumbnail_version: string | null;
}

/** host 가 주는 썸네일 주소의 대역. 구운 시각(`thumbnail_version`)이 있을 때만 준다. */
function thumbnailUrl(asset: TwinAsset): string | null {
  const version = (asset as StoredAsset).thumbnail_version;
  return version ? `/thumbs/${asset.slug}?v=${version}` : null;
}

/** 받아 둔 카탈로그를 그리는 props(`useTwinAssetCatalog` 의 값과 같은 꼴). */
function catalog(assets: TwinAsset[]): AssetBrowserProps {
  return {assets, phase: 'ready', thumbnailUrl};
}

function asset(overrides: Partial<StoredAsset> & {slug: string}): StoredAsset {
  return {
    name: overrides.slug,
    category: 'machine',
    tags: [],
    author: 'CVP',
    license: 'generated',
    is_parametric: true,
    builder_id: 'b',
    params_schema: {},
    thumbnail_version: null,
    bbox: {w: 2, h: 1, d: 1},
    anim_slots: [],
    ...overrides,
  };
}

describe('AssetBrowser preview', () => {
  // 구워 둔 이미지를 거는 것이 이 기능의 요점이다 — 카드마다 3D 를 렌더링하면
  // 수십 개짜리 그리드가 첫 화면부터 멈춘다.
  it('구운 썸네일을 host 가 준 주소로 바로 건다', () => {
    const {container} = render(
      <AssetBrowser {...catalog([asset({slug: 'baked', thumbnail_version: '1k9'})])} />
    );

    const image = container.querySelector('img');
    expect(image?.getAttribute('src')).toBe('/thumbs/baked?v=1k9');
    expect(image?.getAttribute('decoding')).toBe('async');
  });

  // 주소를 정하는 열(갱신 표지 등)은 host 의 것이다. 조각이 행을 베끼거나 좁히면 host 가 그 열을 읽지 못한다.
  it('썸네일 주소를 물을 때 목록의 객체를 그대로 넘긴다', () => {
    const stored = asset({slug: 'baked', thumbnail_version: '1k9'});
    const asked = vi.fn(thumbnailUrl);

    render(<AssetBrowser assets={[stored]} phase="ready" thumbnailUrl={asked} />);

    expect(asked).toHaveBeenCalled();
    for (const [received] of asked.mock.calls) {
      expect(received).toBe(stored);
    }
  });

  // jsdom 에는 WebGL 도 IntersectionObserver 도 없다. 그릴 수 없는 브라우저와 같다.
  it('주소가 없고 여기서 그릴 수도 없으면 발자국 도형이다', () => {
    const {container} = render(
      <AssetBrowser {...catalog([asset({slug: 'unbaked'})])} />
    );

    expect(container.querySelector('img')).toBeNull();
  });

  // 주소는 있는데 실물이 없거나 반쯤 구워진 파일은 읽기에서 실패한다. 도형으로 물러나면 적어도 무엇인지는 읽힌다.
  it('이미지를 읽지 못하고 여기서 그릴 수도 없으면 도형으로 물러난다', () => {
    const {container} = render(
      <AssetBrowser {...catalog([asset({slug: 'corrupt', thumbnail_version: '1'})])} />
    );

    fireEvent.error(container.querySelector('img') as HTMLImageElement);

    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('parametric.corrupt')).toBeInTheDocument();
  });
});

/** 화면에 들어오고 나가는 것을 시험이 손으로 알리는 IntersectionObserver 대역. */
class FakeObserver {
  static all: FakeObserver[] = [];
  target: Element | null = null;

  constructor(private readonly callback: IntersectionObserverCallback) {
    FakeObserver.all.push(this);
  }

  observe(target: Element) {
    this.target = target;
  }

  unobserve() {}

  disconnect() {
    this.target = null;
  }

  /** 이 관찰자가 지켜보는 카드의 이름. */
  get card(): string {
    return this.target?.closest('button')?.textContent ?? '';
  }

  show(visible = true) {
    this.callback(
      [{isIntersecting: visible, target: this.target} as IntersectionObserverEntry],
      this as unknown as IntersectionObserver
    );
  }
}

/** 그 카드를 지금 지켜보는 관찰자. */
function watcherOf(name: string): FakeObserver {
  const found = FakeObserver.all.find(observer => observer.card === name);
  if (!found) {
    throw new Error(`지켜보는 카드가 없다: ${name}`);
  }
  return found;
}

function imageOf(name: string): HTMLImageElement | null {
  return screen.getByText(name).closest('button')?.querySelector('img') ?? null;
}

describe('AssetBrowser — 구워 둔 썸네일이 없는 파라메트릭 에셋', () => {
  let drawn = 0;

  beforeEach(() => {
    FakeObserver.all = [];
    drawn = 0;
    bakeMock.mockReset();
    bakeMock.mockImplementation(async () => new Blob(['webp'], {type: 'image/webp'}));
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    // GPU 가 있는 브라우저 — 성능 손해 없이 WebGL2 컨텍스트가 만들어진다.
    vi.stubGlobal('WebGL2RenderingContext', class {});
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((
      type: string
    ) => (type === 'webgl2' ? {getExtension: () => null} : null)) as never);
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:drawn/${++drawn}`);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  });

  afterEach(() => {
    localThumbnails().clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  // 서버가 없는 host 는 구운 것이 없다. 빌더가 코드에 있으니 이 브라우저가 한 번 그려 건다. 카탈로그 전체가 아니라
  // 보이는 카드만이다 — 전체를 구우면 첫 화면이 그 값을 낸다.
  it('화면에 들어온 카드만 이 브라우저가 그려 건다', async () => {
    const seen = asset({slug: 'seen', builder_id: 'seen'});
    render(
      <AssetBrowser {...catalog([seen, asset({slug: 'below', builder_id: 'below'})])} />
    );
    expect(imageOf('parametric.seen')).toBeNull();

    act(() => watcherOf('parametric.seen').show());

    await waitFor(() =>
      expect(imageOf('parametric.seen')?.getAttribute('src')).toBe('blob:drawn/1')
    );
    expect(bakeMock.mock.calls).toEqual([[seen]]);
    expect(imageOf('parametric.below')).toBeNull();
  });

  it('한 번 그린 것은 카드를 다시 그려도 굽지 않고 바로 건다', async () => {
    const first = render(
      <AssetBrowser {...catalog([asset({slug: 'seen', builder_id: 'seen'})])} />
    );
    act(() => watcherOf('parametric.seen').show());
    await waitFor(() => expect(imageOf('parametric.seen')).not.toBeNull());
    first.unmount();

    render(<AssetBrowser {...catalog([asset({slug: 'seen', builder_id: 'seen'})])} />);

    expect(imageOf('parametric.seen')?.getAttribute('src')).toBe('blob:drawn/1');
    expect(bakeMock).toHaveBeenCalledTimes(1);
  });

  // 구워 둔 그림이 원칙이다. 있으면 여기서 그리지 않는다.
  it('host 가 준 주소가 있으면 지켜보지도 굽지도 않는다', () => {
    render(
      <AssetBrowser
        {...catalog([
          asset({slug: 'baked', builder_id: 'baked', thumbnail_version: '1k9'}),
        ])}
      />
    );

    expect(imageOf('parametric.baked')?.getAttribute('src')).toBe(
      '/thumbs/baked?v=1k9'
    );
    expect(FakeObserver.all).toHaveLength(0);
    expect(bakeMock).not.toHaveBeenCalled();
  });

  // 여기 그림은 빈자리를 메울 뿐이다. 관리자가 나중에 구우면 그쪽으로 넘어간다.
  it('host 가 나중에 주소를 주면 그 그림으로 바꾼다', async () => {
    const view = render(
      <AssetBrowser {...catalog([asset({slug: 'late', builder_id: 'late'})])} />
    );
    act(() => watcherOf('parametric.late').show());
    await waitFor(() =>
      expect(imageOf('parametric.late')?.getAttribute('src')).toBe('blob:drawn/1')
    );

    view.rerender(
      <AssetBrowser
        {...catalog([
          asset({slug: 'late', builder_id: 'late', thumbnail_version: '2a'}),
        ])}
      />
    );

    expect(imageOf('parametric.late')?.getAttribute('src')).toBe('/thumbs/late?v=2a');
  });

  // 주소는 있는데 실물이 없는(dangling) 행이다. 다시 구워 주소가 바뀌면 새 주소를 다시 건다.
  it('host 의 그림을 읽지 못하면 그린 그림으로 물러나고, 주소가 바뀌면 다시 건다', async () => {
    const view = render(
      <AssetBrowser
        {...catalog([
          asset({slug: 'gone', builder_id: 'gone', thumbnail_version: '1'}),
        ])}
      />
    );

    fireEvent.error(imageOf('parametric.gone') as HTMLImageElement);
    act(() => watcherOf('parametric.gone').show());
    await waitFor(() =>
      expect(imageOf('parametric.gone')?.getAttribute('src')).toBe('blob:drawn/1')
    );

    view.rerender(
      <AssetBrowser
        {...catalog([
          asset({slug: 'gone', builder_id: 'gone', thumbnail_version: '2'}),
        ])}
      />
    );
    expect(imageOf('parametric.gone')?.getAttribute('src')).toBe('/thumbs/gone?v=2');
  });

  // CSP 가 blob: 을 막는 host 다. 그림을 다시 굽지도, 깨진 그림을 걸어 두지도 않는다.
  it('그린 그림을 걸지 못하면 도형으로 물러난다', async () => {
    render(
      <AssetBrowser {...catalog([asset({slug: 'blocked', builder_id: 'blocked'})])} />
    );
    act(() => watcherOf('parametric.blocked').show());
    await waitFor(() => expect(imageOf('parametric.blocked')).not.toBeNull());

    fireEvent.error(imageOf('parametric.blocked') as HTMLImageElement);

    expect(imageOf('parametric.blocked')).toBeNull();
    expect(bakeMock).toHaveBeenCalledTimes(1);
  });

  // 소프트웨어 WebGL 은 한 장에 100ms 가까이 든다. 장식을 위해 씬 캔버스를 느리게 하지 않는다.
  it('GPU 없이 그리는 브라우저에서는 굽지 않고 도형으로 둔다', async () => {
    const contexts = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockImplementation((() => null) as never);
    render(
      <AssetBrowser
        {...catalog([
          asset({slug: 'slow', builder_id: 'slow'}),
          asset({slug: 'next', builder_id: 'next'}),
        ])}
      />
    );

    act(() => watcherOf('parametric.slow').show());
    await waitFor(() => expect(contexts).toHaveBeenCalledTimes(1));
    expect(contexts).toHaveBeenCalledWith('webgl2', {
      failIfMajorPerformanceCaveat: true,
    });
    // 한 번 물어본 것으로 끝이다. 카드마다 다시 떠보지 않는다.
    act(() => watcherOf('parametric.next').show());
    await act(async () => {});

    expect(contexts).toHaveBeenCalledTimes(1);
    expect(bakeMock).not.toHaveBeenCalled();
    expect(imageOf('parametric.slow')).toBeNull();
  });

  // GLB 는 파일을 받아야 그릴 수 있다. 카드를 보는 것만으로 내려받게 하지 않는다.
  it('GLB 에셋은 지켜보지 않고 도형으로 둔다', () => {
    render(
      <AssetBrowser
        {...catalog([
          asset({slug: 'crate', name: 'Crate', is_parametric: false, builder_id: null}),
        ])}
      />
    );

    expect(imageOf('Crate')).toBeNull();
    expect(FakeObserver.all).toHaveLength(0);
  });
});

describe('AssetBrowser — 이미 놓인 환경', () => {
  // 하늘은 씬에 하나만 선다. 둘째를 놓아도 조용히 무시되므로, 놓을 수 있는 것처럼
  // 보이지 않게 카드 자체를 막는다.
  it('배치된 빌더의 카드를 비활성화한다', () => {
    const onPlace = vi.fn();
    render(
      <AssetBrowser
        {...catalog([
          asset({slug: 'sky-dome', builder_id: 'sky-dome', category: 'environment'}),
          asset({
            slug: 'ground-plane',
            builder_id: 'ground-plane',
            category: 'environment',
          }),
        ])}
        onPlace={onPlace}
        placedBuilderIds={new Set(['sky-dome'])}
      />
    );

    const placed = screen.getByText('parametric.sky-dome').closest('button');
    const free = screen.getByText('parametric.ground-plane').closest('button');
    expect(placed).toBeDisabled();
    expect(free).toBeEnabled();

    fireEvent.click(placed as HTMLButtonElement);
    expect(onPlace).not.toHaveBeenCalled();
    fireEvent.click(free as HTMLButtonElement);
    expect(onPlace).toHaveBeenCalledTimes(1);
  });
});

describe('AssetBrowser — 프로젝트 모델 탭', () => {
  function model(): TwinModel {
    return {
      id: 'm1',
      name: 'Hall',
      file_name: 'hall.glb',
      byte_size: 1024,
      triangle_count: 10,
      bbox: {w: 1, h: 1, d: 1, minY: 0},
    };
  }

  // 전역 카탈로그와 프로젝트 파일은 출처가 다르다 — 섞어 놓으면 어느 것을 지우면
  // 우리 씬이 손상되는지 알 수 없다.
  it('탭으로 카탈로그와 프로젝트 모델을 가른다', () => {
    render(
      <AssetBrowser
        {...catalog([asset({slug: 'press'})])}
        models={[model()]}
        canAuthor
      />
    );

    expect(screen.getByText('parametric.press')).toBeInTheDocument();
    expect(screen.queryByText('Hall')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('editor.projectModels'));

    expect(screen.getByText('Hall')).toBeInTheDocument();
    expect(screen.queryByText('parametric.press')).not.toBeInTheDocument();
  });

  it('모델 탭의 배치를 그대로 올려 보낸다', () => {
    const onPlaceModel = vi.fn();
    render(
      <AssetBrowser
        {...catalog([])}
        models={[model()]}
        canAuthor
        onPlaceModel={onPlaceModel}
      />
    );

    fireEvent.click(screen.getByText('editor.projectModels'));
    fireEvent.click(screen.getByLabelText('model.library.place'));

    expect(onPlaceModel).toHaveBeenCalledWith(expect.objectContaining({id: 'm1'}));
  });

  // host 에 모델 묶음이 없으면 화면(L3)이 모델 목록을 넘기지 않는다.
  it('models 가 없으면 탭이 없다', () => {
    render(<AssetBrowser {...catalog([asset({slug: 'press'})])} canAuthor />);

    expect(screen.getByText('parametric.press')).toBeInTheDocument();
    expect(screen.queryByText('editor.projectModels')).not.toBeInTheDocument();
  });
});

describe('AssetBrowser — 받기 전 · 실패', () => {
  it('draws card-shaped skeletons while the catalog loads, not the empty text', () => {
    render(<AssetBrowser phase="loading" />);

    expect(screen.getAllByTestId('asset-card-skeleton')).toHaveLength(6);
    expect(screen.getByText('common.loading')).toHaveClass('sr-only');
    expect(screen.queryByText('editor.noAssets')).not.toBeInTheDocument();
    // 검색 · 분류 칩은 받는 동안에도 실제로 그린다.
    expect(screen.getByLabelText('editor.searchAssets')).toBeInTheDocument();
  });

  it('shows a cause panel with retry when the catalog fails, not the empty text', () => {
    const onRetry = vi.fn();
    render(<AssetBrowser phase="failed" onRetry={onRetry} />);

    expect(screen.getByRole('alert')).toHaveTextContent('common.loadError.title');
    expect(screen.queryByText('editor.noAssets')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', {name: 'common.retry'}));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('keeps the catalog with a notice when a refetch fails', () => {
    render(
      <AssetBrowser {...catalog([asset({slug: 'kept'})])} stale onRetry={vi.fn()} />
    );

    expect(screen.getByText('parametric.kept')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('common.loadError.stale');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('AssetBrowser — 탭 · 분류 · 검색', () => {
  const ASSETS = [
    asset({slug: 'press', category: 'machine', tags: ['hydraulic']}),
    asset({slug: 'belt', category: 'conveyor'}),
  ];

  it('검색어는 slug · 태그 · 이름에 걸고, 바뀔 때마다 알린다', () => {
    const onSearchChange = vi.fn();
    render(<AssetBrowser {...catalog(ASSETS)} onSearchChange={onSearchChange} />);

    fireEvent.change(screen.getByLabelText('editor.searchAssets'), {
      target: {value: 'hydraulic'},
    });

    expect(onSearchChange).toHaveBeenLastCalledWith('hydraulic');
    expect(screen.getByText('parametric.press')).toBeInTheDocument();
    expect(screen.queryByText('parametric.belt')).not.toBeInTheDocument();
  });

  it('controlled 분류는 바깥 값을 따르고, 누르면 알리기만 한다', () => {
    const onCategoryChange = vi.fn();
    render(
      <AssetBrowser
        {...catalog(ASSETS)}
        category="conveyor"
        onCategoryChange={onCategoryChange}
      />
    );
    expect(screen.queryByText('parametric.press')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', {name: 'category.machine'}));

    expect(onCategoryChange).toHaveBeenCalledWith('machine');
    // 바깥이 값을 바꾸지 않았으므로 그대로다.
    expect(screen.queryByText('parametric.press')).not.toBeInTheDocument();
    expect(screen.getByText('parametric.belt')).toBeInTheDocument();
  });

  it('고른 분류를 다시 누르면 전체로 돌아간다', () => {
    render(<AssetBrowser {...catalog(ASSETS)} defaultCategory="conveyor" />);

    fireEvent.click(screen.getByRole('button', {name: 'category.conveyor'}));

    expect(screen.getByRole('button', {name: 'editor.allCategories'})).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByText('parametric.press')).toBeInTheDocument();
  });

  it('controlled 탭은 바깥 값을 그린다', () => {
    const onTabChange = vi.fn();
    render(
      <AssetBrowser
        {...catalog(ASSETS)}
        models={[]}
        tab="models"
        onTabChange={onTabChange}
      />
    );
    expect(screen.getByText('model.library.empty')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', {name: 'editor.catalog'}));

    expect(onTabChange).toHaveBeenCalledWith('catalog');
    expect(screen.getByRole('tab', {name: 'editor.projectModels'})).toHaveAttribute(
      'aria-selected',
      'true'
    );
  });
});
