/**
 * 카탈로그 에셋 · 올린 모델을 씬에 놓을 때의 노드 출처와 덮어쓸 칸. 이름의 언어별 문구는 화면이 고른다(이 모듈은 i18n 을
 * 모른다). React · three 를 쓰지 않아 `core` 에서 낸다.
 */
import type {TwinNode, TwinNodeSource} from '@/lib/twin/document';
import {defaultParams, getParametricBuilder} from '@/lib/twin/parametric';
import type {TwinAsset, TwinModel} from '@/types/twin';

/** 새 노드의 출처와 기본값 위에 덮어쓸 칸. `createTwinNode(source, overrides)` 에 그대로 넘긴다. */
export interface TwinNodePlacement {
  source: TwinNodeSource;
  overrides: Partial<TwinNode>;
}

/**
 * 카탈로그 에셋의 노드 출처. 파라메트릭 에셋은 빌더(`builder_id`, 없으면 `slug`)의 기본 파라미터로 시작한다. 모르는
 * 빌더면 빈 파라미터다. 그 밖의 에셋은 GLB(`{kind: 'asset', slug}`)다.
 */
export function assetNodeSource(
  asset: Pick<TwinAsset, 'slug' | 'is_parametric' | 'builder_id'>
): TwinNodeSource {
  if (!asset.is_parametric) {
    return {kind: 'asset', slug: asset.slug};
  }
  const builderId = asset.builder_id ?? asset.slug;
  const builder = getParametricBuilder(builderId);
  return {kind: 'parametric', builderId, params: builder ? defaultParams(builder) : {}};
}

/**
 * 올린 모델을 놓는 자리. 단위 배율은 파일을 바꾸지 않고 노드 `scale` 로 푼다. mm 로 저장된 CAD 산출물이 흔한데, 원본을
 * 건드리면 사용자가 내보낸 파일과 서버에 있는 파일이 달라진다. 원점이 방 한가운데인 모델도 바닥에 앉도록 발자국의
 * `minY` 만큼 올린다(가져올 때 재 둔 덕분에 파일을 받기 전에 할 수 있다).
 */
export function modelNodePlacement(
  model: Pick<TwinModel, 'id' | 'name' | 'file_name' | 'bbox'>,
  scale = 1
): TwinNodePlacement {
  return {
    // `key` 는 원본 문서 형식의 칸이다. 내려받기는 모델 id 로 하므로 파일 이름만 남긴다.
    source: {kind: 'model', modelId: model.id, key: model.file_name},
    overrides: {
      name: model.name,
      scale: [scale, scale, scale],
      position: [0, -(model.bbox.minY ?? 0) * scale, 0],
    },
  };
}
