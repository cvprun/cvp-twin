import {useHostFunctions, useModelContentUrl} from '@/host/hooks';

/** 캔버스가 모델을 읽을 주소 함수(`TwinCanvas` 의 `assetModelUrl` · `modelContentUrl`). */
export interface TwinModelUrls {
  /** 카탈로그 에셋(GLB)의 주소. */
  assetModelUrl: (slug: string) => string | null;
  /** 올린 모델의 주소. 모델 목록이 바뀌면 새 함수다 — 캔버스가 자리 표시였던 노드의 주소를 다시 묻는다. */
  modelContentUrl: (model: {modelId: string; key: string}) => string | null;
}

/** host 의 주소 함수를 캔버스에 넘길 꼴로 꺼낸다. `<TwinCanvas {...modelUrls} … />` 로 펼쳐 넘긴다. */
export function useTwinModelUrls(): TwinModelUrls {
  const {assetModelUrl} = useHostFunctions();
  const modelContentUrl = useModelContentUrl();
  return {assetModelUrl, modelContentUrl};
}
