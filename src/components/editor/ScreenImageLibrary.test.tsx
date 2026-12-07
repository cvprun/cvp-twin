import type {ReactElement} from 'react';

import {
  fireEvent,
  render as draw,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import ScreenImageLibrary from '@/components/editor/ScreenImageLibrary';
import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost} from '@/host/fake-host';
import type {TwinScreenImage} from '@/types/twin';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}));
vi.mock('@/i18n/useTwinI18n', () => ({
  twinNs: 'cvpTwin',
  useTwinI18n: () => ({t: (key: string) => key}),
}));

const h = vi.hoisted(() => ({
  list: vi.fn(),
  upload: {mutateAsync: vi.fn(), isPending: false},
  remove: {mutateAsync: vi.fn(), isPending: false},
}));

/** 화면 그림 묶음을 대역으로 둔 host. 주소는 `/images/<id>` 다. */
function render(ui: ReactElement) {
  const host = createFakeHost(
    {},
    {
      screenImages: {
        useScreenImages: () => h.list(),
        useUploadScreenImage: () => ({mutate: () => {}, ...h.upload}),
        useDeleteScreenImage: () => ({mutate: () => {}, ...h.remove}),
        imageUrl: imageId => `/images/${imageId}`,
      },
    }
  );
  return draw(<TwinHostProvider host={host}>{ui}</TwinHostProvider>);
}

function image(id: string, name: string): TwinScreenImage {
  return {
    id,
    project_id: 'p1',
    name,
    content_type: 'image/png',
    byte_size: 1024,
    width: 1280,
    height: 720,
    created_by: null,
    created_at: '2026-11-17T00:00:00.000Z',
  };
}

const IMAGES = [image('i1', 'Line A 안내판'), image('i2', '안전 수칙')];

function seed(
  data: TwinScreenImage[] | undefined,
  extra: Record<string, unknown> = {}
) {
  h.list.mockReturnValue({
    data,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
    ...extra,
  });
}

function file(name: string, type: string) {
  return new File([new Uint8Array(4)], name, {type});
}

beforeEach(() => {
  h.upload.mutateAsync.mockReset();
  h.remove.mutateAsync.mockReset();
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({width: 1920, height: 1080, close: () => {}}))
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ScreenImageLibrary', () => {
  it('받는 동안에는 카드 자리 빛 상자만 그린다', () => {
    seed(undefined, {isLoading: true});
    render(<ScreenImageLibrary open />);

    expect(screen.getByText('common.loading')).toHaveClass('sr-only');
    expect(screen.queryByText('screenImage.empty')).not.toBeInTheDocument();
  });

  it('받지 못하면 빈 목록이 아니라 다시 시도를 묻는다', async () => {
    const refetch = vi.fn();
    seed(undefined, {isError: true, refetch});
    render(<ScreenImageLibrary open />);

    await userEvent.click(screen.getByRole('button', {name: 'common.retry'}));

    expect(refetch).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('screenImage.empty')).not.toBeInTheDocument();
  });

  it('카드를 고르면 그 이미지를 올리고 닫힌다. 지금 건 이미지는 눌린 상태다', async () => {
    seed(IMAGES);
    const onPick = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <ScreenImageLibrary
        open
        selectedId="i1"
        onPick={onPick}
        onOpenChange={onOpenChange}
      />
    );

    expect(screen.getByRole('button', {name: /Line A 안내판/})).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await userEvent.click(screen.getByRole('button', {name: /안전 수칙/}));

    expect(onPick).toHaveBeenCalledWith('i2');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('관리 권한이 없으면 올리기 · 지우기가 없다', () => {
    seed(IMAGES);
    render(<ScreenImageLibrary open />);

    expect(screen.queryByText('screenImage.upload')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', {name: /screenImage\.delete/})).toBeNull();
  });

  it('형식이 아니면 보내지 않고 이유를 보인다', async () => {
    seed(IMAGES);
    render(<ScreenImageLibrary open canManage />);

    fireEvent.change(screen.getByTestId('screen-image-input'), {
      target: {files: [file('clip.gif', 'image/gif')]},
    });

    expect(await screen.findByRole('status')).toHaveTextContent(
      'screenImage.rejected.type'
    );
    expect(h.upload.mutateAsync).not.toHaveBeenCalled();
  });

  it('브라우저가 읽은 가로 · 세로와 이름을 실어 올린다', async () => {
    seed(IMAGES);
    h.upload.mutateAsync.mockResolvedValue(image('i3', 'board'));
    render(<ScreenImageLibrary open canManage />);

    const chosen = file('board.png', 'image/png');
    fireEvent.change(screen.getByTestId('screen-image-input'), {
      target: {files: [chosen]},
    });

    await waitFor(() =>
      expect(h.upload.mutateAsync).toHaveBeenCalledWith({
        file: chosen,
        name: 'board',
        width: 1920,
        height: 1080,
      })
    );
  });

  // 바인딩은 남고 화면만 꺼진다 — 몇 씬이 영향을 받았는지 알린다.
  it('지우면 그 이미지를 건 씬 수를 알린다', async () => {
    seed(IMAGES);
    h.remove.mutateAsync.mockResolvedValue({referencing_scenes: 2});
    render(<ScreenImageLibrary open canManage />);

    await userEvent.click(
      screen.getByRole('button', {name: 'screenImage.delete:{"name":"안전 수칙"}'})
    );
    const dialog = await screen.findByRole('dialog', {name: 'screenImage.deleteTitle'});
    await userEvent.click(within(dialog).getByRole('button', {name: 'common.delete'}));

    expect(h.remove.mutateAsync).toHaveBeenCalledWith('i2');
    expect(await screen.findByRole('status')).toHaveTextContent(
      'screenImage.deletedInUse:{"count":2}'
    );
  });

  it('그림을 읽지 못한 카드는 대체 칸을 그린다', () => {
    seed(IMAGES);
    render(<ScreenImageLibrary open />);
    const [first] = screen.getAllByRole('presentation') as HTMLImageElement[];
    expect(first.getAttribute('src')).toBe('/images/i1');

    fireEvent.error(first);

    // 카드는 남고(이름 · 고르기) 그림만 대체 칸으로 바뀐다.
    expect(screen.getAllByRole('presentation')).toHaveLength(1);
    expect(screen.getByRole('button', {name: /Line A 안내판/})).toBeInTheDocument();
  });

  it('올린 이미지가 없으면 그렇다고 말한다', () => {
    seed([]);
    render(<ScreenImageLibrary open />);

    expect(screen.getByText('screenImage.empty')).toBeInTheDocument();
  });
});
