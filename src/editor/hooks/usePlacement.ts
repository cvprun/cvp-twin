import {useCallback, useMemo} from 'react';

import {useTranslation} from 'react-i18next';

import {useTwinEditorState, type TwinEditor} from '@/editor/hooks/useTwinEditor';
import {twinNs} from '@/i18n/useTwinI18n';
import {placedEnvironmentBuilderIds} from '@/lib/twin/environment';
import {assetNodeSource} from '@/lib/twin/placement';
import type {TwinAsset} from '@/types/twin';

export interface TwinPlacement {
  /** 카탈로그 에셋을 씬에 놓는다. 파라메트릭이면 빌더의 기본값으로, 이름은 지금 언어로 적는다. */
  placeAsset: (asset: TwinAsset) => void;
  /**
   * 이미 선 환경(하늘·지면·원경)의 빌더 id. 카탈로그에서 막는다 — 둘째 하늘은 조용히 무시되므로, 놓을 수 있는
   * 것처럼 보이지 않는 편이 정직하다.
   */
  placedEnvironment: ReadonlySet<string>;
}

/** 카탈로그에서 놓기. `AssetBrowser` 의 `onPlace` · `placedBuilderIds` 로 넘긴다. */
export function usePlacement(editor: TwinEditor): TwinPlacement {
  const {t} = useTranslation(twinNs);
  const nodes = useTwinEditorState(editor, state => state.nodes);
  const placedEnvironment = useMemo(() => placedEnvironmentBuilderIds(nodes), [nodes]);

  const {actions} = editor;
  const placeAsset = useCallback(
    (asset: TwinAsset) => {
      const source = assetNodeSource(asset);
      // 파라메트릭 에셋의 `name` 은 빌더의 문구 키다(카탈로그가 언어마다 따로 두지 않는다). 노드에는 지금 언어의
      // 이름을 적는다.
      const name = asset.is_parametric
        ? t(`parametric.${asset.name}` as never)
        : asset.name;
      actions.addNode(source, {name});
    },
    [actions, t]
  );

  return {placeAsset, placedEnvironment};
}
