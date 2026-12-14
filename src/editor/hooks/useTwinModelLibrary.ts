import {useCallback, useState} from 'react';

import type {TwinEditor} from '@/editor/hooks/useTwinEditor';
import {
  useDeleteModel,
  useHostFeatures,
  useHostFunctions,
  useModels,
  useUpdateModel,
} from '@/host/hooks';
import {modelNodePlacement} from '@/lib/twin/placement';
import type {TwinModel} from '@/types/twin';

export interface TwinModelLibraryOptions {
  /** 지우기의 실패 문구(host 의 `errorText`). 편집기는 저장 실패와 같은 띠에 보인다. */
  onError?: (message: string) => void;
}

export interface TwinModelLibrary {
  /**
   * host 가 올린 GLB. 모델 묶음이 없는 host 는 `undefined` 다(그 화면에는 올린 모델 탭이 없다). 받는 중이면 빈
   * 목록이다. 씬 문서는 이름을 들고 있지 않으므로(라이브러리에서 이름을 바꾸면 배치된 노드 전부가 함께 바뀌어야
   * 한다) 속성 칸도 이 목록을 읽는다.
   */
  models: readonly TwinModel[] | undefined;
  /** host 에 모델 묶음이 있다. */
  enabled: boolean;
  /** 모델을 씬에 놓는다. 단위 배율 · 바닥 높이는 `modelNodePlacement` 가 정한다. */
  place: (model: TwinModel, scale?: number) => void;
  rename: (model: TwinModel, name: string) => void;
  /**
   * 모델을 지운다. 씬에 놓여 있으면 host 가 씬 수와 함께 거절하고(`models.modelInUse`), `blockedDelete` 가 그 수를
   * 들고 다시 묻는다(그다음은 `force`). 세고 나서 지우는 사이에 남이 배치할 수 있어 거절이 최종 판정이다. 던지지
   * 않는다(실패는 `onError`).
   */
  remove: (model: TwinModel, force: boolean) => Promise<void>;
  /** 서버가 "씬이 쓰고 있다"고 거절한 결과. 라이브러리가 개수를 들고 다시 묻는다. */
  blockedDelete: {model: TwinModel; count: number} | null;
  dismissBlocked: () => void;
}

/** 받는 중의 빈 목록. 렌더마다 같은 값이라 목록을 받는 조각의 memo 가 풀리지 않는다. */
const NO_MODELS: readonly TwinModel[] = [];

/** host 의 모델 묶음(`models`)을 편집 세션에 잇는다. 놓기는 세션에, 이름 바꾸기 · 지우기는 host 에 간다. */
export function useTwinModelLibrary(
  editor: TwinEditor,
  {onError}: TwinModelLibraryOptions = {}
): TwinModelLibrary {
  const features = useHostFeatures();
  const {errorText, modelInUse} = useHostFunctions();
  const {data} = useModels();
  const updateModel = useUpdateModel();
  const deleteModel = useDeleteModel();
  const [blockedDelete, setBlockedDelete] = useState<{
    model: TwinModel;
    count: number;
  } | null>(null);

  const {actions} = editor;
  const place = useCallback(
    (model: TwinModel, scale = 1) => {
      const {source, overrides} = modelNodePlacement(model, scale);
      actions.addNode(source, overrides);
    },
    [actions]
  );

  const remove = useCallback(
    async (model: TwinModel, force: boolean) => {
      try {
        await deleteModel.mutateAsync({modelId: model.id, force});
      } catch (error) {
        const inUse = force ? null : modelInUse?.(error);
        if (inUse) {
          setBlockedDelete({model, count: inUse.scenes});
          return;
        }
        onError?.(errorText(error));
      }
    },
    [deleteModel, errorText, modelInUse, onError]
  );

  return {
    // 모델 묶음이 없는 host 는 올린 GLB 가 없다 — 목록을 넘기지 않아 탭이 없다. 받는 중이면 빈 목록이다.
    models: features.models ? (data ?? NO_MODELS) : undefined,
    enabled: features.models,
    place,
    rename: (model, name) => updateModel.mutate({modelId: model.id, name}),
    remove,
    blockedDelete,
    dismissBlocked: () => setBlockedDelete(null),
  };
}
