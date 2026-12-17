import {fireEvent, render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import ScreenImageLibrary from '@/editor/components/ScreenImageLibrary';
import {TWIN_DEFAULT_LIMITS} from '@/lib/twin/limits';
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

function image(id: string, name: string): TwinScreenImage {
  return {
    id,
    name,
    width: 1280,
    height: 720,
  };
}

/** 기본 한도. 부품은 한도를 받기만 한다(검사가 쓴 값과 같아야 한다). */
const MAX_BYTES = TWIN_DEFAULT_LIMITS.screenImageMaxBytes;

const IMAGES = [image('i1', 'Line A 안내판'), image('i2', '안전 수칙')];

/** host 의 그림 주소 대역. 주소는 `/images/<id>` 다. */
const imageUrl = (imageId: string) => `/images/${imageId}`;

function file(name: string, type: string) {
  return new File([new Uint8Array(4)], name, {type});
}

describe('ScreenImageLibrary', () => {
  it('받는 동안에는 카드 자리 빛 상자만 그린다', () => {
    render(<ScreenImageLibrary maxBytes={MAX_BYTES} open phase="loading" />);

    expect(screen.getByText('common.loading')).toHaveClass('sr-only');
    expect(screen.queryByText('screenImage.empty')).not.toBeInTheDocument();
  });

  it('받지 못하면 빈 목록이 아니라 다시 시도를 묻는다', async () => {
    const onRetry = vi.fn();
    render(
      <ScreenImageLibrary maxBytes={MAX_BYTES} open phase="failed" onRetry={onRetry} />
    );

    await userEvent.click(screen.getByRole('button', {name: 'common.retry'}));

    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('screenImage.empty')).not.toBeInTheDocument();
  });

  it('카드를 고르면 그 이미지를 올리고 닫힌다. 지금 건 이미지는 눌린 상태다', async () => {
    const onPick = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <ScreenImageLibrary
        maxBytes={MAX_BYTES}
        open
        images={IMAGES}
        imageUrl={imageUrl}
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
    render(
      <ScreenImageLibrary
        maxBytes={MAX_BYTES}
        open
        images={IMAGES}
        imageUrl={imageUrl}
      />
    );

    expect(screen.queryByText('screenImage.upload')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', {name: /screenImage\.delete/})).toBeNull();
  });

  // 검사(형식 · 크기 · 가로세로)와 올리기는 받는 쪽(`useScreenImageLibrary`)이 한다. 거절 이유는 알림 줄로 온다.
  it('고른 파일을 넘기고, 알림을 보인다', () => {
    const onUpload = vi.fn();
    const {rerender} = render(
      <ScreenImageLibrary
        maxBytes={MAX_BYTES}
        open
        canManage
        images={IMAGES}
        onUpload={onUpload}
      />
    );

    const chosen = file('clip.gif', 'image/gif');
    fireEvent.change(screen.getByTestId('screen-image-input'), {
      target: {files: [chosen]},
    });
    expect(onUpload).toHaveBeenCalledWith(chosen);

    rerender(
      <ScreenImageLibrary
        maxBytes={MAX_BYTES}
        open
        canManage
        images={IMAGES}
        onUpload={onUpload}
        message="screenImage.rejected.type"
      />
    );
    expect(screen.getByRole('status')).toHaveTextContent('screenImage.rejected.type');
  });

  it('올리는 중에는 올리기 단추가 잠긴다', () => {
    render(
      <ScreenImageLibrary
        maxBytes={MAX_BYTES}
        open
        canManage
        images={IMAGES}
        uploading
      />
    );

    expect(screen.getByText('screenImage.upload').closest('button')).toBeDisabled();
  });

  it('지우기 단추는 그 그림을 묻고, 확인 창의 지우기가 확인을 알린다', async () => {
    const onDeleteRequest = vi.fn();
    const onDeleteConfirm = vi.fn();
    const onDeleteCancel = vi.fn();
    const props = {
      open: true,
      canManage: true,
      images: IMAGES,
      onDeleteRequest,
      onDeleteConfirm,
      onDeleteCancel,
    };
    const {rerender} = render(<ScreenImageLibrary maxBytes={MAX_BYTES} {...props} />);

    await userEvent.click(
      screen.getByRole('button', {name: 'screenImage.delete:{"name":"안전 수칙"}'})
    );
    expect(onDeleteRequest).toHaveBeenCalledWith(IMAGES[1]);

    rerender(
      <ScreenImageLibrary maxBytes={MAX_BYTES} {...props} pendingDelete={IMAGES[1]} />
    );
    const dialog = await screen.findByRole('dialog', {name: 'screenImage.deleteTitle'});
    await userEvent.click(within(dialog).getByRole('button', {name: 'common.delete'}));

    expect(onDeleteConfirm).toHaveBeenCalledTimes(1);
  });

  // 확인 창은 라이브러리 창과 따로 열린다. 실패하면 닫히지 않고 이유를 보인다.
  it('지우지 못한 이유를 확인 창에 보인다', () => {
    render(
      <ScreenImageLibrary
        maxBytes={MAX_BYTES}
        canManage
        images={IMAGES}
        pendingDelete={IMAGES[0]}
        deleteError="forbidden"
      />
    );

    const dialog = screen.getByRole('dialog', {name: 'screenImage.deleteTitle'});
    expect(within(dialog).getByRole('alert')).toHaveTextContent('forbidden');
  });

  it('그림을 읽지 못한 카드는 대체 칸을 그린다', () => {
    render(
      <ScreenImageLibrary
        maxBytes={MAX_BYTES}
        open
        images={IMAGES}
        imageUrl={imageUrl}
      />
    );
    const [first] = screen.getAllByRole('presentation') as HTMLImageElement[];
    expect(first.getAttribute('src')).toBe('/images/i1');

    fireEvent.error(first);

    // 카드는 남고(이름 · 고르기) 그림만 대체 칸으로 바뀐다.
    expect(screen.getAllByRole('presentation')).toHaveLength(1);
    expect(screen.getByRole('button', {name: /Line A 안내판/})).toBeInTheDocument();
  });

  it('주소가 없는 그림은 대체 칸을 그린다', () => {
    render(<ScreenImageLibrary maxBytes={MAX_BYTES} open images={IMAGES} />);

    expect(screen.queryAllByRole('presentation')).toHaveLength(0);
  });

  it('올린 이미지가 없으면 그렇다고 말한다', () => {
    render(<ScreenImageLibrary maxBytes={MAX_BYTES} open images={[]} />);

    expect(screen.getByText('screenImage.empty')).toBeInTheDocument();
  });
});
