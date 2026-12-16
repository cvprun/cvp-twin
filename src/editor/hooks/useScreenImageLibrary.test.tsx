import type {ReactNode} from 'react';

import {act, renderHook} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {useScreenImageLibrary} from '@/editor/hooks/useScreenImageLibrary';
import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost} from '@/host/fake-host';
import type {TwinHost} from '@/host/host';
import type {TwinScreenImage} from '@/types/twin';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}));

const h = vi.hoisted(() => ({
  list: vi.fn(),
  upload: {mutateAsync: vi.fn(), isPending: false},
  remove: {mutateAsync: vi.fn(), isPending: false},
}));

function image(id: string, name: string): TwinScreenImage {
  return {
    id,
    name,
    width: 1280,
    height: 720,
  };
}

const IMAGES = [image('i1', 'Line A 안내판'), image('i2', '안전 수칙')];

/** 화면 그림 묶음을 대역으로 둔 host. 주소는 `/images/<id>` 다. */
function stubbedHost(overrides: Partial<TwinHost> = {}): TwinHost {
  return createFakeHost(
    {},
    {
      ...overrides,
      screenImages: {
        useScreenImages: options => h.list(options),
        useUploadScreenImage: () => ({mutate: () => {}, ...h.upload}),
        useDeleteScreenImage: () => ({mutate: () => {}, ...h.remove}),
        imageUrl: imageId => `/images/${imageId}`,
      },
    }
  );
}

function libraryOf(host: TwinHost, options?: {enabled?: boolean}) {
  return renderHook(() => useScreenImageLibrary(options), {
    wrapper: ({children}: {children: ReactNode}) => (
      <TwinHostProvider host={host}>{children}</TwinHostProvider>
    ),
  }).result;
}

/** 묶음이 있는 host 의 라이브러리. 없으면 시험이 틀렸다. */
function present(result: {current: ReturnType<typeof useScreenImageLibrary>}) {
  if (!result.current) {
    throw new Error('host 에 화면 그림 묶음이 없다');
  }
  return result.current;
}

function seed(
  data: TwinScreenImage[] | undefined,
  extra: Record<string, unknown> = {}
) {
  h.list.mockReturnValue({data, isLoading: false, isError: false, ...extra});
}

function file(name: string, type: string, size?: number) {
  const made = new File([new Uint8Array(4)], name, {type});
  if (size !== undefined) {
    Object.defineProperty(made, 'size', {value: size});
  }
  return made;
}

beforeEach(() => {
  h.list.mockReset();
  h.upload.mutateAsync.mockReset();
  h.remove.mutateAsync.mockReset();
  seed(IMAGES);
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({width: 1920, height: 1080, close: () => {}}))
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useScreenImageLibrary — 목록', () => {
  it('host 에 화면 그림 묶음이 없으면 undefined 다', () => {
    const result = libraryOf(createFakeHost({}, {screenImages: undefined}));

    expect(result.current).toBeUndefined();
  });

  it('host 의 그림과 주소를 낸다', () => {
    const library = present(libraryOf(stubbedHost()));

    expect(library.images).toBe(IMAGES);
    expect(library.phase).toBe('ready');
    expect(library.imageUrl('i1')).toBe('/images/i1');
    expect(h.list).toHaveBeenLastCalledWith({enabled: true});
  });

  it('읽기를 꺼 두면 host 를 enabled 거짓으로 부르고, 목록 없이 loading 이다', () => {
    // 읽기를 따르는 host 는 꺼져 있는 동안 받아 둔 것도 받는 중도 아닌 빈 답을 준다.
    seed(undefined);
    const library = present(libraryOf(stubbedHost(), {enabled: false}));

    expect(h.list).toHaveBeenLastCalledWith({enabled: false});
    expect(library.images).toBeUndefined();
    expect(library.phase).toBe('loading');
  });

  it('읽기 인자를 무시하는 host 가 목록을 주어도, 꺼 둔 동안은 loading 이다', () => {
    const library = present(libraryOf(stubbedHost(), {enabled: false}));

    expect(library.images).toBe(IMAGES);
    expect(library.phase).toBe('loading');
  });

  it('묶음이 없으면 읽기를 켜든 끄든 undefined 다', () => {
    const host = createFakeHost({}, {screenImages: undefined});

    expect(libraryOf(host, {enabled: false}).current).toBeUndefined();
    expect(libraryOf(host, {enabled: true}).current).toBeUndefined();
  });

  it('받는 중이면 loading 이다', () => {
    seed(undefined, {isLoading: true});

    expect(present(libraryOf(stubbedHost())).phase).toBe('loading');
  });

  it('받아 둔 것 없이 실패하면 failed 이고, 다시 시도가 refetch 를 부른다', () => {
    const refetch = vi.fn();
    seed(undefined, {isError: true, refetch});
    const library = present(libraryOf(stubbedHost()));

    expect(library.phase).toBe('failed');
    library.onRetry();
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  // 지금 화면과 같다 — 받아 둔 목록이 있으면 다시 받기의 실패로 목록을 덮지 않는다.
  it('받아 둔 목록이 있으면 실패해도 ready 다', () => {
    seed(IMAGES, {isError: true});

    expect(present(libraryOf(stubbedHost())).phase).toBe('ready');
  });
});

describe('useScreenImageLibrary — 올리기', () => {
  it('형식이 아니면 보내지 않고 이유를 알린다', async () => {
    const result = libraryOf(stubbedHost());

    await act(() => present(result).onUpload(file('clip.gif', 'image/gif')));

    expect(present(result).message).toBe('screenImage.rejected.type');
    expect(h.upload.mutateAsync).not.toHaveBeenCalled();
  });

  it('한도를 주지 않은 host 에서는 10 MiB · 16384 px 로 거르고 그 값을 문구에 적는다', async () => {
    const result = libraryOf(stubbedHost());
    expect(present(result).maxBytes).toBe(10 * 1024 * 1024);

    await act(() =>
      present(result).onUpload(file('big.png', 'image/png', 10 * 1024 * 1024 + 1))
    );
    expect(present(result).message).toBe(
      'screenImage.rejected.tooLarge:{"size":"10 MiB"}'
    );

    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({width: 16385, height: 10, close: () => {}}))
    );
    await act(() => present(result).onUpload(file('wide.png', 'image/png')));
    expect(present(result).message).toBe('screenImage.rejected.tooWide:{"side":16384}');
    expect(h.upload.mutateAsync).not.toHaveBeenCalled();
  });

  it('host 가 한도를 주면 그 값으로 거르고 그 값을 문구에 적는다', async () => {
    const result = libraryOf(
      stubbedHost({
        limits: {screenImageMaxBytes: 2 * 1024 * 1024, screenImageMaxSide: 4096},
      })
    );
    expect(present(result).maxBytes).toBe(2 * 1024 * 1024);

    await act(() =>
      present(result).onUpload(file('big.png', 'image/png', 2 * 1024 * 1024 + 1))
    );
    expect(present(result).message).toBe(
      'screenImage.rejected.tooLarge:{"size":"2 MiB"}'
    );

    // 기본 한도(16384)로는 통과할 크기다.
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({width: 4097, height: 10, close: () => {}}))
    );
    await act(() => present(result).onUpload(file('wide.png', 'image/png')));
    expect(present(result).message).toBe('screenImage.rejected.tooWide:{"side":4096}');
    expect(h.upload.mutateAsync).not.toHaveBeenCalled();
  });

  it('브라우저가 읽은 가로 · 세로와 이름을 실어 올린다', async () => {
    h.upload.mutateAsync.mockResolvedValue(image('i3', 'board'));
    const result = libraryOf(stubbedHost());

    const chosen = file('board.png', 'image/png');
    await act(() => present(result).onUpload(chosen));

    expect(h.upload.mutateAsync).toHaveBeenCalledWith({
      file: chosen,
      name: 'board',
      width: 1920,
      height: 1080,
    });
    expect(present(result).message).toBeNull();
  });

  it('올리기가 실패하면 host 의 오류 문구를 알린다', async () => {
    h.upload.mutateAsync.mockRejectedValue(new Error('quota exceeded'));
    const result = libraryOf(stubbedHost());

    await act(() => present(result).onUpload(file('board.png', 'image/png')));

    expect(present(result).message).toBe('quota exceeded');
  });

  it('올린 그림이 목록에 보인다(가짜 host)', async () => {
    const result = libraryOf(createFakeHost());

    await act(() => present(result).onUpload(file('board.png', 'image/png')));

    expect(present(result).images?.map(item => item.name)).toEqual(['board']);
  });
});

describe('useScreenImageLibrary — 지우기', () => {
  // 바인딩은 남고 화면만 꺼진다 — 몇 씬이 영향을 받았는지 알린다.
  it('확인하면 지우고 묻기를 걷은 뒤, 그 이미지를 건 씬 수를 알린다', async () => {
    h.remove.mutateAsync.mockResolvedValue({referencing_scenes: 2});
    const result = libraryOf(stubbedHost());

    act(() => present(result).onDeleteRequest(IMAGES[1]));
    expect(present(result).pendingDelete).toBe(IMAGES[1]);
    await act(() => present(result).onDeleteConfirm());

    expect(h.remove.mutateAsync).toHaveBeenCalledWith('i2');
    expect(present(result).pendingDelete).toBeNull();
    expect(present(result).message).toBe('screenImage.deletedInUse:{"count":2}');
  });

  it('건 씬이 없으면 알리지 않는다', async () => {
    h.remove.mutateAsync.mockResolvedValue({referencing_scenes: 0});
    const result = libraryOf(stubbedHost());

    act(() => present(result).onDeleteRequest(IMAGES[0]));
    await act(() => present(result).onDeleteConfirm());

    expect(present(result).message).toBeNull();
  });

  it('지우지 못하면 이유를 남기고 묻기를 둔다. 다시 물으면 이유를 걷는다', async () => {
    h.remove.mutateAsync.mockRejectedValue(new Error('forbidden'));
    const result = libraryOf(stubbedHost());

    act(() => present(result).onDeleteRequest(IMAGES[0]));
    await act(() => present(result).onDeleteConfirm());
    expect(present(result).deleteError).toBe('forbidden');
    expect(present(result).pendingDelete).toBe(IMAGES[0]);

    act(() => present(result).onDeleteCancel());
    expect(present(result).pendingDelete).toBeNull();
    act(() => present(result).onDeleteRequest(IMAGES[1]));
    expect(present(result).deleteError).toBeNull();
  });
});
