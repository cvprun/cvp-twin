import {afterEach, describe, expect, it, vi} from 'vitest';

import {inspectScreenImage, screenImageName} from '@/lib/twin/screen-image-file';

function image(name: string, type: string, size = 1024) {
  const file = new File([new Uint8Array(4)], name, {type});
  Object.defineProperty(file, 'size', {value: size});
  return file;
}

/** jsdom 에는 디코더가 없다. 크기를 정해 둔 `createImageBitmap` 을 둔다. */
function decodes(width: number, height: number) {
  const close = vi.fn();
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({width, height, close}))
  );
  return close;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('inspectScreenImage', () => {
  it('PNG · JPEG · WebP 의 가로 · 세로와 표시 이름을 돌려준다', async () => {
    const close = decodes(1920, 1080);

    const result = await inspectScreenImage(image('Line A 안내판.png', 'image/png'));

    expect(result).toEqual({
      ok: true,
      name: 'Line A 안내판',
      width: 1920,
      height: 1080,
    });
    expect(close).toHaveBeenCalled();
  });

  it('형식이 아니면 읽지도 않고 거절한다', async () => {
    const decode = vi.fn();
    vi.stubGlobal('createImageBitmap', decode);

    expect(await inspectScreenImage(image('a.gif', 'image/gif'))).toEqual({
      ok: false,
      reason: 'type',
    });
    expect(decode).not.toHaveBeenCalled();
  });

  it('10 MiB 를 넘으면 거절한다', async () => {
    decodes(10, 10);

    expect(
      await inspectScreenImage(image('a.png', 'image/png', 10 * 1024 * 1024 + 1))
    ).toEqual({ok: false, reason: 'tooLarge'});
  });

  it('한도를 주면 그 크기에서 거절하고, 한도까지는 받는다', async () => {
    decodes(10, 10);
    const limits = {screenImageMaxBytes: 2048};

    expect(await inspectScreenImage(image('a.png', 'image/png', 2049), limits)).toEqual(
      {
        ok: false,
        reason: 'tooLarge',
      }
    );
    expect(
      await inspectScreenImage(image('a.png', 'image/png', 2048), limits)
    ).toMatchObject({ok: true});
  });

  it('한도를 올려 주면 10 MiB 를 넘는 그림도 받는다', async () => {
    decodes(10, 10);

    expect(
      await inspectScreenImage(image('a.png', 'image/png', 10 * 1024 * 1024 + 1), {
        screenImageMaxBytes: 32 * 1024 * 1024,
      })
    ).toMatchObject({ok: true});
  });

  it('디코드하지 못하면 거절한다', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => {
        throw new Error('broken');
      })
    );

    expect(await inspectScreenImage(image('a.webp', 'image/webp'))).toEqual({
      ok: false,
      reason: 'unreadable',
    });
  });

  it('한 변이 16384 를 넘으면 거절한다', async () => {
    decodes(20000, 100);

    expect(await inspectScreenImage(image('a.jpg', 'image/jpeg'))).toEqual({
      ok: false,
      reason: 'tooWide',
    });
  });
});

describe('inspectScreenImage — 변의 한도', () => {
  it('한도를 주면 그 변에서 거절하고, 한도까지는 받는다', async () => {
    const limits = {screenImageMaxSide: 4096};

    decodes(4097, 100);
    expect(await inspectScreenImage(image('a.png', 'image/png'), limits)).toEqual({
      ok: false,
      reason: 'tooWide',
    });

    decodes(100, 4097);
    expect(await inspectScreenImage(image('a.png', 'image/png'), limits)).toEqual({
      ok: false,
      reason: 'tooWide',
    });

    decodes(4096, 4096);
    expect(await inspectScreenImage(image('a.png', 'image/png'), limits)).toMatchObject(
      {
        ok: true,
        width: 4096,
        height: 4096,
      }
    );
  });

  it('한도를 주지 않으면 16384 까지 받는다', async () => {
    decodes(16384, 16384);

    expect(await inspectScreenImage(image('a.png', 'image/png'))).toMatchObject({
      ok: true,
    });
  });
});

describe('screenImageName', () => {
  it('확장자를 떼고, 비면 image 다', () => {
    expect(screenImageName('board.v2.png')).toBe('board.v2');
    expect(screenImageName('.png')).toBe('image');
  });
});
