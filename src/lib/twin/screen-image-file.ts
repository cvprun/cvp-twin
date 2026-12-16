/**
 * 화면 이미지를 올리기 전에 브라우저가 거르는 것. 받는 쪽(host 의 저장소)도 같은 것을 다시 본다 — 여기서 먼저
 * 거르는 이유는 파일을 다 보낸 뒤에야 거절당하지 않게 하려는 것이다. 가로 · 세로는 여기서 읽어 함께 보낸다.
 */
import {resolveTwinLimits, type TwinLimits} from '@/lib/twin/limits';
import {TWIN_SCREEN_IMAGE_TYPES} from '@/types/twin';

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

/**
 * 형식 → 크기 → 디코드 → 가로 · 세로 순으로 본다. 앞에서 걸리면 파일을 읽지 않는다. `limits` 는 크기와 변의
 * 상한이다. host 가 포트의 `limits` 로 준 값을 넘긴다. 없으면 기본값(10 MiB · 16384 px)이다.
 */
export async function inspectScreenImage(
  file: File,
  limits?: Pick<Partial<TwinLimits>, 'screenImageMaxBytes' | 'screenImageMaxSide'>
): Promise<ScreenImageInspection> {
  const {screenImageMaxBytes, screenImageMaxSide} = resolveTwinLimits(limits);
  if (!(TWIN_SCREEN_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return {ok: false, reason: 'type'};
  }
  if (file.size > screenImageMaxBytes) {
    return {ok: false, reason: 'tooLarge'};
  }
  const size = await readSize(file);
  if (!size || size.width <= 0 || size.height <= 0) {
    return {ok: false, reason: 'unreadable'};
  }
  if (size.width > screenImageMaxSide || size.height > screenImageMaxSide) {
    return {ok: false, reason: 'tooWide'};
  }
  return {ok: true, name: screenImageName(file.name), ...size};
}
