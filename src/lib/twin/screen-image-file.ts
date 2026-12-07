/**
 * 화면 이미지를 올리기 전에 브라우저가 거르는 것. Worker 도 같은 것을 다시 본다(형식은 바이트로) — 여기서 먼저
 * 거르는 이유는 10 MiB 를 다 보낸 뒤에야 거절당하지 않게 하려는 것이다. 가로 · 세로는 Worker 가 읽지 않으므로
 * 여기서 읽어 함께 보낸다.
 */
import {
  TWIN_SCREEN_IMAGE_MAX_BYTES,
  TWIN_SCREEN_IMAGE_MAX_SIDE,
  TWIN_SCREEN_IMAGE_TYPES,
} from '@/types/twin';

export type ScreenImageRejection = 'type' | 'tooLarge' | 'unreadable' | 'tooWide';

export type ScreenImageInspection =
  | {ok: true; name: string; width: number; height: number}
  | {ok: false; reason: ScreenImageRejection};

/** 파일 이름에서 확장자를 뗀 표시 이름. 비면 `image`. */
export function screenImageName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '').trim();
  return base.length > 0 ? base.slice(0, 200) : 'image';
}

/** 그림의 가로 · 세로. 디코드하지 못하면 null. */
async function readSize(file: Blob): Promise<{width: number; height: number} | null> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      const size = {width: bitmap.width, height: bitmap.height};
      bitmap.close();
      return size;
    } catch {
      return null;
    }
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise(resolve => {
      const image = new Image();
      image.onload = () =>
        resolve({width: image.naturalWidth, height: image.naturalHeight});
      image.onerror = () => resolve(null);
      image.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 형식 → 크기 → 디코드 → 가로 · 세로 순으로 본다. 앞에서 걸리면 파일을 읽지 않는다. */
export async function inspectScreenImage(file: File): Promise<ScreenImageInspection> {
  if (!(TWIN_SCREEN_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return {ok: false, reason: 'type'};
  }
  if (file.size > TWIN_SCREEN_IMAGE_MAX_BYTES) {
    return {ok: false, reason: 'tooLarge'};
  }
  const size = await readSize(file);
  if (!size || size.width <= 0 || size.height <= 0) {
    return {ok: false, reason: 'unreadable'};
  }
  if (
    size.width > TWIN_SCREEN_IMAGE_MAX_SIDE ||
    size.height > TWIN_SCREEN_IMAGE_MAX_SIDE
  ) {
    return {ok: false, reason: 'tooWide'};
  }
  return {ok: true, name: screenImageName(file.name), ...size};
}
