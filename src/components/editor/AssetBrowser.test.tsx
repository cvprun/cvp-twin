import type {ReactElement} from 'react';

import {fireEvent, render as draw, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import AssetBrowser from '@/components/editor/AssetBrowser';
import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost} from '@/host/fake-host';
import type {TwinHost} from '@/host/host';
import type {TwinModel} from '@/types/twin';
import type {TwinAsset} from '@/types/twin';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({t: (key: string) => key}),
}));

vi.mock('@/i18n/useTwinI18n', () => ({
  twinNs: 'cvpTwin',
  useTwinI18n: () => ({t: (key: string) => key}),
}));

const useTwinAssetsMock = vi.fn();

/** 카탈로그 읽기를 대역으로 둔 host. 썸네일 주소는 구운 시각(`thumbnail_version`)이 있을 때만 준다. */
function hostWith(overrides: Partial<TwinHost> = {}) {
  return createFakeHost(
    {},
    {
      useAssets: () => useTwinAssetsMock(),
      assetThumbnailUrl: asset =>
        asset.thumbnail_version
          ? `/thumbs/${asset.slug}?v=${asset.thumbnail_version}`
          : null,
      ...overrides,
    }
  );
}

function render(ui: ReactElement, host: TwinHost = hostWith()) {
  return draw(<TwinHostProvider host={host}>{ui}</TwinHostProvider>);
}

function asset(overrides: Partial<TwinAsset> & {slug: string}): TwinAsset {
  return {
    name: overrides.slug,
    category: 'machine',
    tags: [],
    author: 'CVP',
    source_url: 'https://example.test',
    license: 'generated',
    is_parametric: true,
    builder_id: 'b',
    params_schema: {},
    has_model: false,
    thumbnail_version: null,
    bbox: {w: 2, h: 1, d: 1},
    anim_slots: [],
    updated_at: '2026-08-07T00:00:00Z',
    ...overrides,
  } as TwinAsset;
}

function seed(assets: TwinAsset[]) {
  useTwinAssetsMock.mockReturnValue({data: assets, isLoading: false});
}

describe('AssetBrowser preview', () => {
  // 구워 둔 이미지를 거는 것이 이 기능의 요점이다 — 카드마다 3D 를 렌더링하면
  // 수십 개짜리 그리드가 첫 화면부터 멈춘다.
  it('구운 썸네일을 host 가 준 주소로 바로 건다', () => {
    seed([asset({slug: 'baked', thumbnail_version: '1k9'})]);
    const {container} = render(<AssetBrowser />);

    const image = container.querySelector('img');
    expect(image?.getAttribute('src')).toBe('/thumbs/baked?v=1k9');
    expect(image?.getAttribute('decoding')).toBe('async');
  });

  it('주소가 없으면(구운 것이 없으면) 발자국 도형이다', () => {
    seed([asset({slug: 'unbaked'})]);
    const {container} = render(<AssetBrowser />);

    expect(container.querySelector('img')).toBeNull();
  });

  // 주소는 있는데 실물이 없거나 반쯤 구워진 파일은 읽기에서 실패한다. 도형으로 물러나면 적어도 무엇인지는 읽힌다.
  it('이미지를 읽지 못하면 도형으로 물러난다', () => {
    seed([asset({slug: 'corrupt', thumbnail_version: '1'})]);
    const {container} = render(<AssetBrowser />);

    fireEvent.error(container.querySelector('img') as HTMLImageElement);

    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('parametric.corrupt')).toBeInTheDocument();
  });
});

describe('AssetBrowser — 이미 놓인 환경', () => {
  // 하늘은 씬에 하나만 선다. 둘째를 놓아도 조용히 무시되므로, 놓을 수 있는 것처럼
  // 보이지 않게 카드 자체를 막는다.
  it('배치된 빌더의 카드를 비활성화한다', () => {
    const onPlace = vi.fn();
    seed([
      asset({slug: 'sky-dome', builder_id: 'sky-dome', category: 'environment'}),
      asset({
        slug: 'ground-plane',
        builder_id: 'ground-plane',
        category: 'environment',
      }),
    ]);
    render(<AssetBrowser onPlace={onPlace} placedBuilderIds={new Set(['sky-dome'])} />);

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
      project_id: 'p1',
      name: 'Hall',
      file_name: 'hall.glb',
      byte_size: 1024,
      triangle_count: 10,
      bbox: {w: 1, h: 1, d: 1, minY: 0},
      created_by: null,
      created_at: '',
      updated_at: '',
    };
  }

  // 전역 카탈로그와 프로젝트 파일은 출처가 다르다 — 섞어 놓으면 어느 것을 지우면
  // 우리 씬이 손상되는지 알 수 없다.
  it('탭으로 카탈로그와 프로젝트 모델을 가른다', () => {
    seed([asset({slug: 'press'})]);
    render(<AssetBrowser models={[model()]} canAuthor />);

    expect(screen.getByText('parametric.press')).toBeInTheDocument();
    expect(screen.queryByText('Hall')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('editor.projectModels'));

    expect(screen.getByText('Hall')).toBeInTheDocument();
    expect(screen.queryByText('parametric.press')).not.toBeInTheDocument();
  });

  it('모델 탭의 배치를 그대로 올려 보낸다', () => {
    const onPlaceModel = vi.fn();
    seed([]);
    render(<AssetBrowser models={[model()]} canAuthor onPlaceModel={onPlaceModel} />);

    fireEvent.click(screen.getByText('editor.projectModels'));
    fireEvent.click(screen.getByLabelText('model.library.place'));

    expect(onPlaceModel).toHaveBeenCalledWith(expect.objectContaining({id: 'm1'}));
  });

  it('host 에 모델 묶음이 없으면 탭이 없다', () => {
    seed([asset({slug: 'press'})]);
    render(
      <AssetBrowser models={[model()]} canAuthor />,
      hostWith({models: undefined})
    );

    expect(screen.getByText('parametric.press')).toBeInTheDocument();
    expect(screen.queryByText('editor.projectModels')).not.toBeInTheDocument();
  });
});

describe('AssetBrowser — 받기 전 · 실패', () => {
  it('draws card-shaped skeletons while the catalog loads, not the empty text', () => {
    useTwinAssetsMock.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
    });
    render(<AssetBrowser />);

    expect(screen.getAllByTestId('asset-card-skeleton')).toHaveLength(6);
    expect(screen.getByText('common.loading')).toHaveClass('sr-only');
    expect(screen.queryByText('editor.noAssets')).not.toBeInTheDocument();
    // 검색 · 분류 칩은 받는 동안에도 실제로 그린다.
    expect(screen.getByLabelText('editor.searchAssets')).toBeInTheDocument();
  });

  it('shows a cause panel with retry when the catalog fails, not the empty text', () => {
    const refetch = vi.fn();
    useTwinAssetsMock.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      refetch,
    });
    render(<AssetBrowser />);

    expect(screen.getByRole('alert')).toHaveTextContent('common.loadError.title');
    expect(screen.queryByText('editor.noAssets')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', {name: 'common.retry'}));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('keeps the catalog with a notice when a refetch fails', () => {
    useTwinAssetsMock.mockReturnValue({
      data: [asset({slug: 'kept'})],
      isLoading: false,
      isError: true,
      refetch: vi.fn(),
    });
    render(<AssetBrowser />);

    expect(screen.getByText('parametric.kept')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('common.loadError.stale');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
