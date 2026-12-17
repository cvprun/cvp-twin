import {useLayoutEffect, useRef, useState, type RefObject} from 'react';

import {useTranslation} from 'react-i18next';

import type {TwinEditor} from '@/editor/hooks/useTwinEditor';
import {
  useHostFunctions,
  useReplaceBindings,
  useSaveDocument,
  useWritable,
} from '@/host/hooks';
import {twinNs} from '@/i18n/useTwinI18n';
import {
  parseTwinDocument,
  serializeTwinDocument,
  type TwinNode,
} from '@/lib/twin/document';
import {bindingsReadyToSave, liveBindings} from '@/lib/twin/editor-bindings';
import type {QueryViewPhase} from '@/lib/view-phase';
import {useScenePhase} from '@/scene/useScenePhase';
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

/** 캔버스 핸들(`TwinCanvasHandle`) 중 저장이 쓰는 것. */
export interface SceneEditingCanvasHandle {
  /** 지금 화면을 찍은 썸네일(data URL). 찍을 수 없으면 `null`. */
  capture(): string | null;
}

export interface TwinSceneEditingOptions {
  /**
   * 캔버스의 `ref`. 저장할 때 `current` 로 썸네일을 찍는다. 없거나 캔버스가 서기 전이면 썸네일 없이 저장한다.
   */
  canvasRef?: RefObject<SceneEditingCanvasHandle | null>;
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
   * 저장. 문서는 세션이 읽은 버전(`expectedVersion`)을 들고 가고, 그사이에 남이 저장했으면 거절된다 — 그때는
   * `conflict` 를 남긴다. `overVersion` 은 "덮어쓰기" 가 지금 서버 버전을 기대값으로 다시 보내는 것이다. 저장이 도는
   * 동안 다시 부르면 아무것도 하지 않는다.
   */
  save: (options?: {overVersion?: number}) => Promise<void>;
  /** 저장이 도는 중이다. 검사를 지난 뒤부터 문서 · 썸네일 · 바인딩이 모두 끝날 때까지 참이다. */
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
  {canvasRef, onSaved}: TwinSceneEditingOptions = {}
): TwinSceneEditing {
  const {t} = useTranslation(twinNs);
  const {errorText, saveConflict, saveThumbnail} = useHostFunctions();
  const canAuthor = useWritable(sceneId);
  // 받기 전 · 실패는 "없는 씬"이 아니다.
  const {phase, scene, retry, reload} = useScenePhase(sceneId);
  const saveDocument = useSaveDocument();
  const replaceBindings = useReplaceBindings();

  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{version: number} | null>(null);
  // 저장 전체(검사 뒤 문서 → 썸네일 → 바인딩)의 진행. host 의 `isPending` 은 문서 요청 하나만 알고, 단계 사이에는
  // 거짓이다. ref 는 같은 렌더에서 두 번 불린 저장을 막고, state 는 화면에 알린다.
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  // 세션의 문서가 나온 버전. 저장의 기대 버전은 이것이다. host 의 `useScene` 이 뒤에서 다시 읽혀 버전이 올라도
  // 세션의 문서는 그대로이므로, 그 버전을 보내면 남의 저장을 충돌 없이 덮는다. host 가 저장 뒤 자기 캐시의 버전을
  // 올리는지에도 기대지 않는다.
  const baseVersionRef = useRef<number | null>(null);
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
      baseVersionRef.current = current.version;
    }
  }, [loadedSceneId, editor]);

  const save = async ({overVersion}: {overVersion?: number} = {}) => {
    if (!scene || savingRef.current) {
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
    savingRef.current = true;
    setSaving(true);
    try {
      let saved: TwinDocumentSaved;
      try {
        saved = await saveDocument.mutateAsync({
          sceneId,
          expectedVersion: overVersion ?? baseVersionRef.current ?? scene.version,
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
      // 문서는 저장됐다. 뒤의 썸네일 · 바인딩이 실패해도 다음 저장은 이 버전에서 이어진다.
      baseVersionRef.current = saved.version;

      // 썸네일 실패가 저장을 막지 않는다. 배치는 사용자가 방금 한 일이고, 미리보기 이미지는 다음 저장에 다시
      // 찍히면 충분하다. 문서 뒤에 올린다 — 문서가 거절되면 그림만 바뀐 씬이 남지 않게.
      // 썸네일 묶음이 없는 host 는 찍지 않는다.
      const dataUrl = saveThumbnail ? canvasRef?.current?.capture() : null;
      if (saveThumbnail && dataUrl) {
        await saveThumbnail(sceneId, dataUrl).catch(() => null);
      }

      // 씬에 더 이상 없는 노드의 바인딩은 여기서 떨군다(저장이 그 정리를 겸하는 유일한 지점이다).
      const live = liveBindings(editing.nodes, editing.bindings);
      const sent = {nodes: editing.nodes, bindings: editing.bindings};
      if (editing.bindingsDirty || live.length !== editing.bindings.length) {
        await replaceBindings.mutateAsync({sceneId, bindings: live});
        editor.actions.markSaved({...sent, savedBindings: live});
      } else {
        editor.actions.markSaved(sent);
      }
      onSavedRef.current?.({
        sceneId,
        version: saved.version,
        nodes: editing.nodes,
        bindings: live,
      });
    } catch (error) {
      setSaveError(errorText(error));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const reloadAfterConflict = async () => {
    setConflict(null);
    const data = await reload();
    if (data) {
      loadInto(editor, data);
      baseVersionRef.current = data.version;
    }
  };

  return {
    phase,
    scene,
    canAuthor,
    retry,
    save,
    saving,
    saveError,
    showError: setSaveError,
    conflict,
    reloadAfterConflict,
  };
}
