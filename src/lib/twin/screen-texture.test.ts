import {afterEach, describe, expect, it, vi} from 'vitest';

import {coverFit, loadScreenTexture, mediaKey} from '@/lib/twin/screen-texture';

/** three 의 텍스처 대역. 반복 · 위치만 본다. */
function fakeTexture(width?: number, height?: number) {
  const vec = () => {
    const v = {x: 1, y: 1, set: (x: number, y: number) => Object.assign(v, {x, y})};
    return v;
  };
  return {
    image: width ? {width, height} : undefined,
    repeat: vec(),
    offset: vec(),
    needsUpdate: false,
    colorSpace: '',
  };
}

/** `TextureLoader.load` 가 곧바로 성공하거나 실패하게 하는 three 대역. */
function fakeThree(outcome: 'load' | 'error', image = {width: 1600, height: 900}) {
  const texture = fakeTexture(image.width, image.height);
  class TextureLoader {
    load(
      _url: string,
      onLoad: (texture: unknown) => void,
      _onProgress: unknown,
      onError: (error: unknown) => void
    ) {
      if (outcome === 'load') {
        onLoad(texture);
      } else {
        onError(new Error('404'));
      }
      return texture;
    }
  }
  return {
    three: {TextureLoader, SRGBColorSpace: 'srgb'} as never,
    texture,
  };
}

const MEDIA = {
  imageId: 'i1',
  url: '/screen-images/i1',
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('coverFit', () => {
  // 화면보다 넓은 그림은 좌우를, 좁은 그림은 위아래를 가운데 기준으로 잘라 낸다.
  it('넓은 그림은 가로를 잘라 화면을 채운다', () => {
    const texture = fakeTexture(1600, 900);

    coverFit(texture as never, 4 / 3);

    expect(texture.repeat.x).toBeCloseTo(0.75);
    expect(texture.repeat.y).toBe(1);
    expect(texture.offset.x).toBeCloseTo(0.125);
    expect(texture.needsUpdate).toBe(true);
  });

  it('좁은 그림은 세로를 잘라 화면을 채운다', () => {
    const texture = fakeTexture(900, 1600);

    coverFit(texture as never, 16 / 9);

    expect(texture.repeat.x).toBe(1);
    expect(texture.repeat.y).toBeCloseTo(9 / 16 / (16 / 9));
  });

  it('크기를 모르면 건드리지 않는다', () => {
    const texture = fakeTexture();

    coverFit(texture as never, 16 / 9);

    expect(texture.needsUpdate).toBe(false);
  });
});

describe('loadScreenTexture', () => {
  it('읽으면 화면 비율로 채우고 sRGB 로 둔다', () => {
    const {three, texture} = fakeThree('load');
    const onFail = vi.fn();

    const result = loadScreenTexture(three, MEDIA, {aspect: () => 4 / 3, onFail});

    expect(result).toBe(texture);
    expect(texture.colorSpace).toBe('srgb');
    expect(texture.repeat.x).toBeCloseTo(0.75);
    expect(onFail).not.toHaveBeenCalled();
  });

  // 이미지를 지우면 바인딩은 남고 주소는 404 다 — 화면을 끄고, 경고는 이미지마다 한 번이다.
  it('못 읽으면 화면을 끄게 하고 같은 이미지의 경고는 한 번만 남긴다', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const onFail = vi.fn();
    const media = {...MEDIA, imageId: 'deleted-image'};

    loadScreenTexture(fakeThree('error').three, media, {aspect: () => 1, onFail});
    loadScreenTexture(fakeThree('error').three, media, {aspect: () => 1, onFail});

    expect(onFail).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('deleted-image');
  });
});

describe('mediaKey', () => {
  it('프로젝트와 이미지가 같으면 같은 키다', () => {
    expect(mediaKey(MEDIA)).toBe(mediaKey({...MEDIA, url: 'other'}));
    expect(mediaKey(MEDIA)).not.toBe(mediaKey({...MEDIA, imageId: 'i2'}));
  });
});
