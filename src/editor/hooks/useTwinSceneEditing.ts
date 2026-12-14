import {useCallback, useLayoutEffect, useRef, useState} from 'react';

import {useTranslation} from 'react-i18next';

import type {TwinEditor} from '@/editor/hooks/useTwinEditor';
import {
  useHostFunctions,
  useReplaceBindings,
  useSaveDocument,
  useScene,
  useWritable,
} from '@/host/hooks';
import {twinNs} from '@/i18n/useTwinI18n';
import {
  parseTwinDocument,
  serializeTwinDocument,
  type TwinNode,
} from '@/lib/twin/document';
import {bindingsReadyToSave, liveBindings} from '@/lib/twin/editor-bindings';
import {resolveQueryPhase, type QueryViewPhase} from '@/lib/view-phase';
import type {TwinBindingInput} from '@/schemas/twin';
import type {TwinDocumentSaved, TwinSceneDetail} from '@/types/twin';

/** 저장이 끝난 결과(`onSaved`). 보낸 문서의 노드와 남긴 바인딩이다. */
export interface TwinSceneSaved {
  sceneId: string;
  /** 저장한 문서의 새 버전. */
  version: number;
  nodes: readonly TwinNode[];
  bindings: readonly TwinBindingInput[];
}

export interface TwinSceneEditingOptions {
  /** 저장이 끝날 때마다(문서 · 썸네일 · 바인딩 모두) 부른다. 충돌 · 실패면 부르지 않는다. */
  onSaved?: (result: TwinSceneSaved) => void;
}

export interface TwinSceneEditing {
  /** 씬 받기의 단계. 받아 둔 씬이 있으면 다시 받기가 실패해도 `ready` 다. */
  phase: QueryViewPhase;
  /** 받은 씬. `null` 이면 조회는 끝났는데 씬이 없다(지워졌거나 볼 수 없다). */
  scene: TwinSceneDetail | null | undefined;
  /** 씬은 팀이 함께 보는 현장 배치도라 저작은 쓸 수 있을 때만이다. */
  canAuthor: boolean;
  /** 씬을 다시 받는다(받기 실패 뒤). */
  retry: () => void;
  /**
   * 저장. 문서는 읽은 버전(`expectedVersion`)을 들고 가고, 그사이에 남이 저장했으면 거절된다 — 그때는 `conflict`
   * 를 남긴다. `overVersion` 은 "덮어쓰기" 가 지금 서버 버전을 기대값으로 다시 보내는 것이다.
   */
  save: (options?: {overVersion?: number}) => Promise<void>;
  saving: boolean;
  /** 저장(또는 `showError` 로 받은 일)의 실패 문구. 다음 저장을 시작하면 걷힌다. */
  saveError: string | null;
  /** 편집기의 다른 일(모델 지우기 등)이 실패를 같은 띠에 보인다. */
  showError: (message: string) => void;
  /**
   * 저장이 충돌로 거절됐다(host 의 `saveConflict`) — 그사이에 다른 탭 · 사람이 저장했다. 지금 서버의 버전을 들고
   * "다시 불러오기(내 변경을 버린다) / 덮어쓰기(그 저장을 버린다)" 를 묻는다.
   */
  conflict: {version: number} | null;
  /** 충돌 뒤 "다시 불러오기" — 내 변경을 버리고 서버의 지금 씬으로 바꾼다. */
  reloadAfterConflict: () => Promise<void>;
  /** 캔버스의 `onCaptureReady`. 저장할 때 이 함수로 썸네일을 찍는다. */
  onCaptureReady: (capture: (() => string | null) | null) => void;
}

/** 받은 씬으로 편집 상태(노드 · 바인딩)를 모두 덮는다. */
function loadInto(editor: TwinEditor, detail: TwinSceneDetail) {
  editor.actions.loadScene({
    nodes: parseTwinDocument(detail.document),
    bindings: detail.bindings.map(
      ({id: _id, ...binding}) => binding as TwinBindingInput
    ),
  });
}

/**
 * 씬 하나를 편집 세션에 잇는다. host 에서 씬을 받아 세션에 싣고(씬 id 가 바뀔 때 한 번), 저장(검사 → 문서 →
 * 썸네일 → 바인딩) · 충돌 · 다시 불러오기를 맡는다.
 */
export function useTwinSceneEditing(
  editor: TwinEditor,
  sceneId: string,
  {onSaved}: TwinSceneEditingOptions = {}
): TwinSceneEditing {
  const {t} = useTranslation(twinNs);
  const {errorText, saveConflict, saveThumbnail} = useHostFunctions();
  const canAuthor = useWritable(sceneId);
  const sceneQuery = useScene(sceneId);
  const {data: scene} = sceneQuery;
  // 받기 전 · 실패는 "없는 씬"이 아니다.
  const phase = resolveQueryPhase({
    isLoading: sceneQuery.isLoading,
    isError: sceneQuery.isError,
    hasData: scene !== undefined,
  });
  const saveDocument = useSaveDocument();
  const replaceBindings = useReplaceBindings();

  const captureRef = useRef<(() => string | null) | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{version: number} | null>(null);
  const onSavedRef = useRef(onSaved);
  useLayoutEffect(() => {
    onSavedRef.current = onSaved;
  });

  // 로드한 씬 id 를 들고 있다가, 다른 씬으로 바뀔 때만 문서를 밀어 넣는다.
  // 매 렌더에 넣으면 편집 중인 배치가 서버 응답으로 되돌아간다.
  const [loadedSceneId, setLoadedSceneId] = useState<string | null>(null);
  if (scene && scene.id !== loadedSceneId) {
    setLoadedSceneId(scene.id);
  }
  // 세션은 바깥 스토어(zustand)라 렌더 중에 고치면 구독한 화면이 렌더 도중 바뀐다(React 경고). 씬이 바뀐 직후 그리기
  // 전에 한 번 싣는다 — 저장 뒤 캐시가 갱신돼도 다시 싣지 않아 되돌리기 기록이 남는다. 세션이 바뀌면 새 세션에
  // 다시 싣는다.
  const sceneRef = useRef(scene);
  useLayoutEffect(() => {
    sceneRef.current = scene;
  });
  useLayoutEffect(() => {
    const current = sceneRef.current;
    if (current && current.id === loadedSceneId) {
      loadInto(editor, current);
    }
  }, [loadedSceneId, editor]);

  const save = async ({overVersion}: {overVersion?: number} = {}) => {
    if (!scene) {
      return;
    }
    setSaveError(null);
    setConflict(null);
    // 처리기 안이라 렌더 때의 값이 아니라 세션의 지금 값을 읽는다.
    const editing = editor.store.getState();
    // host 가 바인딩을 통째로 거절할 것이면 문서만 저장되고 연결이 빠지지 않게 먼저 막는다.
    if (!bindingsReadyToSave(editing.nodes, editing.bindings)) {
      setSaveError(t('editor.bindingsIncomplete'));
      return;
    }
    try {
      let saved: TwinDocumentSaved;
      try {
        saved = await saveDocument.mutateAsync({
          sceneId,
          expectedVersion: overVersion ?? scene.version,
          document: serializeTwinDocument(editing.nodes),
        });
      } catch (error) {
        const conflicted = saveConflict(error);
        if (conflicted) {
          setConflict(conflicted);
          return;
        }
        throw error;
      }

      // 썸네일 실패가 저장을 막지 않는다. 배치는 사용자가 방금 한 일이고, 미리보기 이미지는 다음 저장에 다시
      // 찍히면 충분하다. 문서 뒤에 올린다 — 문서가 거절되면 그림만 바뀐 씬이 남지 않게.
      // 썸네일 묶음이 없는 host 는 찍지 않는다.
      const dataUrl = saveThumbnail ? captureRef.current?.() : null;
      if (saveThumbnail && dataUrl) {
        await saveThumbnail(sceneId, dataUrl).catch(() => null);
      }

      // 씬에 더 이상 없는 노드의 바인딩은 여기서 떨군다(저장이 그 정리를 겸하는 유일한 지점이다).
      const live = liveBindings(editing.nodes, editing.bindings);
      if (editing.bindingsDirty || live.length !== editing.bindings.length) {
        await replaceBindings.mutateAsync({sceneId, bindings: live});
        editor.actions.markSaved({bindings: live});
      } else {
        editor.actions.markSaved();
      }
      onSavedRef.current?.({
        sceneId,
        version: saved.version,
        nodes: editing.nodes,
        bindings: live,
      });
    } catch (error) {
      setSaveError(errorText(error));
    }
  };

  const reloadAfterConflict = async () => {
    setConflict(null);
    const {data} = await sceneQuery.refetch();
    if (data) {
      loadInto(editor, data);
    }
  };

  const onCaptureReady = useCallback((capture: (() => string | null) | null) => {
    captureRef.current = capture;
  }, []);

  return {
    phase,
    scene,
    canAuthor,
    retry: () => void sceneQuery.refetch(),
    save,
    saving: saveDocument.isPending,
    saveError,
    showError: setSaveError,
    conflict,
    reloadAfterConflict,
    onCaptureReady,
  };
}
