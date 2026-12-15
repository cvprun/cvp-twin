import {useMemo} from 'react';

import {
  useScreenImageLibrary,
  type ScreenImageLibraryOptions,
} from '@/editor/hooks/useScreenImageLibrary';
import type {QueryViewPhase} from '@/lib/view-phase';
import type {TwinScreenImage} from '@/types/twin';

/** 바인딩의 화면 이미지 칸이 받는 값(`BindingPanel` 의 `screenImages`). */
export interface BindingScreenImageSource<R> {
  images: readonly TwinScreenImage[] | undefined;
  phase: QueryViewPhase;
  /** 받은 그대로의 라이브러리 창 슬롯. */
  renderLibrary: R;
}

/**
 * host 의 화면 그림 목록을 바인딩 칸이 받는 값으로 묶는다. host 에 화면 그림 묶음이 없으면 `undefined` 다 — 그
 * 화면의 바인딩에는 화면 이미지 종류가 없다(D7). 라이브러리 창(`renderLibrary`)은 그리는 쪽이 정한다. 모듈 상수를
 * 넘기면 목록이 바뀔 때만 새 값이다.
 *
 * 목록은 노드의 데이터 연결을 펼쳐야 쓰인다. 그 전에는 `{enabled: false}` 로 읽기를 미룬다. 그동안에도 값은
 * 돌려준다(`images` 는 `undefined`, `phase` 는 `loading`). `undefined` 는 묶음이 없을 때만이다.
 */
export function useBindingScreenImages<R>(
  renderLibrary: R,
  options?: ScreenImageLibraryOptions
): BindingScreenImageSource<R> | undefined {
  const library = useScreenImageLibrary(options);
  const images = library?.images;
  const phase = library?.phase;
  return useMemo(
    () => (phase === undefined ? undefined : {images, phase, renderLibrary}),
    [images, phase, renderLibrary]
  );
}
