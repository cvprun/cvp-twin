import {useEffect, useState} from 'react';

/** 바닥에 깐 평면도 이미지(캔버스의 `underlay`). */
export interface FloorplanUnderlayImage {
  /** object URL. 걷거나 편집기를 떠나면 푼다. */
  url: string;
  /** 가로(m). */
  width: number;
  /** 세로(m). 폭과 그림의 비율로 정한다. */
  depth: number;
  opacity: number;
}

export interface FloorplanUnderlay {
  underlay: FloorplanUnderlayImage | null;
  /** 고른 그림을 깐다. 폭 20 m 로 시작하고 세로는 그림의 비율을 따른다. */
  pickFile: (file: File) => void;
  /** 폭만 받고 세로는 비율로 따라간다 — 두 칸을 따로 맞추게 하면 평면도가 늘어난 채로 남는다. */
  setWidth: (width: number) => void;
  clear: () => void;
}

const START_WIDTH = 20;
const OPACITY = 0.6;

/**
 * 벽을 따라 그릴 평면도 그림. 그림은 object URL 이라 세션이 끝나면 사라진다(문서에 남지 않는다). 걷을 때와 이 훅을
 * 쓰는 화면이 사라질 때 URL 을 푼다. 파일 고르기(숨은 입력 `UnderlayFileInput`)는 그리는 쪽이 하고 `pickFile` 로
 * 넘긴다.
 */
export function useFloorplanUnderlay(): FloorplanUnderlay {
  const [underlay, setUnderlay] = useState<FloorplanUnderlayImage | null>(null);
  /** 그림의 가로/세로 비. 폭만 받고 세로는 이 값으로 따라간다. */
  const [ratio, setRatio] = useState(1);

  // 깐 그림의 URL 은 그 그림이 걷히거나(다른 URL 로 바뀌거나) 화면이 사라질 때 푼다.
  const url = underlay?.url;
  useEffect(() => {
    if (!url) {
      return;
    }
    return () => URL.revokeObjectURL(url);
  }, [url]);

  return {
    underlay,
    pickFile: file => {
      const objectUrl = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        const next = image.width / Math.max(1, image.height);
        setRatio(next);
        setUnderlay({
          url: objectUrl,
          width: START_WIDTH,
          depth: START_WIDTH / next,
          opacity: OPACITY,
        });
      };
      image.onerror = () => URL.revokeObjectURL(objectUrl);
      image.src = objectUrl;
    },
    setWidth: width =>
      setUnderlay(current => current && {...current, width, depth: width / ratio}),
    clear: () => setUnderlay(null),
  };
}
