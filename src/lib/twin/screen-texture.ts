/**
 * 화면 노드에 거는 이미지 텍스처(`TwinCanvas` 의 화면 효과가 쓴다). WebGL 없이 시험할 수 있게 three 를 인자로
 * 받는다 — 캔버스는 지연 로드한 three 를 넘긴다.
 */
import type * as TThree from 'three';

import type {TwinScreenMedia} from '@/lib/twin/screen-media';

export type {TwinScreenMedia} from '@/lib/twin/screen-media';

/** 같은 이미지인지 가르는 키. 바뀌면 텍스처를 새로 읽는다. 캔버스 하나는 한 host 의 이미지만 그린다. */
export function mediaKey(media: TwinScreenMedia): string {
  return media.imageId;
}

/**
 * 이미지를 화면 비율에 맞춰 채운다(cover). 화면 평면의 UV 는 그대로 두고 텍스처의 반복 · 위치만 고친다 — 남는
 * 쪽을 가운데 기준으로 잘라 낸다.
 */
export function coverFit(texture: TThree.Texture, screenAspect: number): void {
  const image = texture.image as {width?: number; height?: number} | undefined;
  if (!image?.width || !image.height || !(screenAspect > 0)) {
    return;
  }
  const imageAspect = image.width / image.height;
  if (imageAspect > screenAspect) {
    texture.repeat.set(screenAspect / imageAspect, 1);
  } else {
    texture.repeat.set(1, imageAspect / screenAspect);
  }
  texture.offset.set((1 - texture.repeat.x) / 2, (1 - texture.repeat.y) / 2);
  texture.needsUpdate = true;
}

/** 못 읽은 화면 이미지. 같은 이미지의 경고를 한 번만 남긴다(화면 여럿 · 다시 그리기마다 쌓이지 않게). */
const warned = new Set<string>();

/**
 * 화면 이미지를 텍스처로 읽는다. 다 읽으면 `aspect()` 의 비율로 채우고, 못 읽으면(지운 이미지의 404 · 깨진 파일)
 * 경고를 한 번 남기고 `onFail` 로 화면을 끄게 한다. 바인딩은 남아 있으므로 같은 이미지를 다시 올리지 않는 한
 * 꺼진 채다.
 */
export function loadScreenTexture(
  three: Pick<typeof TThree, 'TextureLoader' | 'SRGBColorSpace'>,
  media: TwinScreenMedia,
  handlers: {aspect: () => number | undefined; onFail: () => void}
): TThree.Texture {
  const texture = new three.TextureLoader().load(
    media.url,
    loaded => {
      const aspect = handlers.aspect();
      if (aspect !== undefined) {
        coverFit(loaded, aspect);
      }
    },
    undefined,
    () => {
      if (!warned.has(media.imageId)) {
        warned.add(media.imageId);
        console.warn(`twin screen image failed to load: ${media.imageId}`);
      }
      handlers.onFail();
    }
  );
  // 이미지는 sRGB 다. 지정하지 않으면 선형으로 읽어 화면이 뿌옇게 보인다.
  texture.colorSpace = three.SRGBColorSpace;
  return texture;
}
