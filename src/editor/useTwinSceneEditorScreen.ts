import {createElement, useCallback, useRef, useState} from 'react';

import type {TwinCanvasHandle} from '@/canvas/TwinCanvas';
import {useTwinModelUrls} from '@/canvas/useTwinModelUrls';
import {useTwinScreenMedia} from '@/canvas/useTwinScreenMedia';
import type {ScreenImageLibrarySlotProps} from '@/editor/components/BindingTargets';
import type {EditorHeaderActionsProps} from '@/editor/components/EditorHeaderActions';
import type {EditorSkeletonProps} from '@/editor/components/EditorSkeleton';
import type {SceneNodeDetailsProps} from '@/editor/components/SceneNodeDetails';
import type {TwinSceneEditorBodyProps} from '@/editor/components/TwinSceneEditorBody';
import {useBindingScreenImages} from '@/editor/hooks/useBindingScreenImages';
import {useEditorCamera} from '@/editor/hooks/useEditorCamera';
import {useEditorImports} from '@/editor/hooks/useEditorImports';
import {useFloorplanUnderlay} from '@/editor/hooks/useFloorplanUnderlay';
import {usePlacement} from '@/editor/hooks/usePlacement';
import {useSceneTree} from '@/editor/hooks/useSceneTree';
import {useTwinAssetCatalog} from '@/editor/hooks/useTwinAssetCatalog';
import {
  useTwinEditor,
  useTwinEditorState,
  type TwinEditor,
} from '@/editor/hooks/useTwinEditor';
import {useTwinEditorDirty} from '@/editor/hooks/useTwinEditorDirty';
import {useTwinEditorHotkeys} from '@/editor/hooks/useTwinEditorHotkeys';
import {useTwinLeaveGuard} from '@/editor/hooks/useTwinLeaveGuard';
import {useTwinModelLibrary} from '@/editor/hooks/useTwinModelLibrary';
import {
  useTwinSceneEditing,
  type TwinSceneSaved,
} from '@/editor/hooks/useTwinSceneEditing';
import {useWallDrawingTool} from '@/editor/hooks/useWallDrawingTool';
import ManagedScreenImageLibrary from '@/editor/ManagedScreenImageLibrary';
import {useEditorSidebarWidth} from '@/editor/useEditorSidebarWidth';
import type {TwinNode} from '@/lib/twin/document';
import type {QueryViewPhase} from '@/lib/view-phase';
import type {TwinSceneDetail} from '@/types/twin';

export interface TwinSceneEditorScreenOptions {
  /** 편집기를 나갈 때. 저장하지 않은 변경이 있으면 편집기가 먼저 묻는다. 없으면 나가기 단추가 없다. */
  onExit?(): void;
  /** 뷰어로 갈 때. 나가기와 같이 먼저 묻는다. 없으면 단추가 없다. */
  onOpenViewer?(): void;
  /** 바뀜 상태가 바뀔 때(배치 · 데이터 연결). 떠나기 확인 등 host 의 일에 쓴다. */
  onDirtyChange?(dirty: boolean): void;
  /** 저장이 끝날 때마다(문서 · 썸네일 · 바인딩). 보낸 노드 · 남긴 바인딩 · 새 버전을 받는다. */
  onSaved?(result: TwinSceneSaved): void;
  /**
   * 편집기 바깥에서 받은 파일(놓은 GLB · DXF). 새 파일을 받으면 그 가져오기 대화상자(`.glb` 는 모델, `.dxf` 는
   * 평면도)를 그 파일로 연다. 쓸 수 없거나 모델 묶음이 없으면(GLB) 무시한다.
   */
  importFile?: File | null;
  /**
   * 편집 세션(`useTwinEditor()` · `createTwinEditor()`). 주면 편집기가 그 세션을 쓰고, 없으면 마운트마다 자기
   * 세션을 만든다. 씬 id 가 바뀌면(또는 세션이 바뀌면) 받은 씬을 그 세션에 싣는다.
   */
  editor?: TwinEditor;
  /**
   * 단축키(삭제 · Esc · 보기)를 `window` 에 걸지 않으려면 `false`. 기본은 켠다. 한 페이지에 편집기를 여럿 그리면
   * 하나만 켠다 — 둘이 켜면 한 키가 두 편집기에 함께 적용된다.
   */
  hotkeys?: boolean;
  /**
   * 오른쪽 사이드바의 폭(px, controlled). 이것도 `defaultSidebarWidth` 도 주지 않으면 편집기가 폭을 브라우저에
   * 기억한다(`localStorage` 의 `cvp.twin.sidebarWidth`).
   */
  sidebarWidth?: number;
  /** 처음 폭(uncontrolled). 주면 기억한 폭을 읽거나 쓰지 않는다. */
  defaultSidebarWidth?: number;
  /** 구분선을 끄는 동안 폭이 바뀔 때마다. */
  onSidebarWidthChange?(width: number): void;
  /** 구분선에서 손을 뗄 때 마지막 폭으로 한 번. */
  onSidebarWidthCommit?(width: number): void;
}

/** 편집기 화면 하나의 상태. 틀(제목 줄 · 받기 전의 화면)은 부르는 쪽이 그리고 나머지는 펼쳐 넘긴다. */
export interface TwinSceneEditorScreen {
  /** 씬 받기의 단계. `ready` 가 아니면 본문을 그리지 않는다. */
  phase: QueryViewPhase;
  /** 받은 씬. `null` 이면 조회는 끝났는데 씬이 없다. */
  scene: TwinSceneDetail | null | undefined;
  /** 씬을 다시 받는다(받기 실패 뒤). */
  retry: () => void;
  /** 쓸 수 있는가(host 의 `useWritable`). */
  canAuthor: boolean;
  /** 이 화면이 쓰는 편집 세션(받은 것이거나 자기 것). */
  editor: TwinEditor;
  /**
   * 제목 줄의 단추. `<EditorHeaderActions {...screen.header} />`. 자기 단추를 그리는 화면은 `dirty` · `saving` ·
   * `onSave`(쓸 수 없는 씬이면 없다)를 읽는다. `onExit` · `onOpenViewer` 는 저장하지 않은 변경이 있으면 먼저 묻는다.
   */
  header: EditorHeaderActionsProps;
  /** 씬을 받는 동안의 골격. `<EditorSkeleton {...screen.skeleton} />`. */
  skeleton: EditorSkeletonProps;
  /** 본문. `<TwinSceneEditorBody {...screen.body} />`. */
  body: TwinSceneEditorBodyProps;
}

const renderScreenImageLibrary = (props: ScreenImageLibrarySlotProps) =>
  createElement(ManagedScreenImageLibrary, props);

/**
 * 편집기 화면의 조립 — `TwinSceneEditor` 가 하는 일에서 그리기를 뺀 것이다. 편집 세션과 L2 훅을 차례로 잇고 조각마다
 * 넘길 값을 계산해 돌려준다. 자기 제목 줄과 틀을 쓰는 화면은 이 훅과 `TwinSceneEditorBody` 로 `TwinSceneEditor` 와
 * 같은 화면을 낸다.
 *
 * ```tsx
 * const screen = useTwinSceneEditorScreen(sceneId, {onExit});
 * if (screen.phase !== 'ready' || !screen.scene) {
 *   return <MyFrame phase={screen.phase} onRetry={screen.retry} />;
 * }
 * return (
 *   <div className="flex h-full min-h-0 flex-col">
 *     <MyHeader title={screen.scene.name} actions={<EditorHeaderActions {...screen.header} />} />
 *     <TwinSceneEditorBody {...screen.body} />
 *   </div>
 * );
 * ```
 *
 * 씬을 받기 전에도 훅은 모두 불린다(빈 세션으로 돈다). `TwinHostProvider` 안에서 부른다.
 */
export function useTwinSceneEditorScreen(
  sceneId: string,
  {
    onExit,
    onOpenViewer,
    onDirtyChange,
    onSaved,
    importFile = null,
    editor: givenEditor,
    hotkeys = true,
    sidebarWidth,
    defaultSidebarWidth,
    onSidebarWidthChange,
    onSidebarWidthCommit,
  }: TwinSceneEditorScreenOptions = {}
): TwinSceneEditorScreen {
  // 세션을 받지 않으면 자기 것을 쓴다. 훅은 조건 없이 불러야 하므로 받은 경우에도 하나를 만들어 둔다.
  const ownEditor = useTwinEditor();
  const editor = givenEditor ?? ownEditor;
  const {actions} = editor;
  const {nodes, selectedIds, transformMode, snap, bindings} = useTwinEditorState(
    editor,
    state => ({
      nodes: state.nodes,
      selectedIds: state.selectedIds,
      transformMode: state.transformMode,
      snap: state.snap,
      bindings: state.bindings,
    })
  );

  // 캔버스의 핸들. 저장이 썸네일을 찍고 보기가 시점을 옮긴다.
  const canvasRef = useRef<TwinCanvasHandle | null>(null);
  const editing = useTwinSceneEditing(editor, sceneId, {canvasRef, onSaved});
  const {canAuthor} = editing;
  const dirty = useTwinEditorDirty(editor);
  const guard = useTwinLeaveGuard({dirty, onDirtyChange});
  const library = useTwinModelLibrary(editor, {onError: editing.showError});
  const placement = usePlacement(editor);
  const assetCatalog = useTwinAssetCatalog();
  const wall = useWallDrawingTool(editor);
  const underlay = useFloorplanUnderlay();
  // 평면도 이미지 단추가 숨은 파일 입력을 대신 누른다.
  const underlayInput = useRef<HTMLInputElement | null>(null);
  const camera = useEditorCamera(editor, {canvasRef, canAuthor, hotkeys});
  const tree = useSceneTree(editor);
  const imports = useEditorImports({
    importFile,
    canAuthor,
    modelsEnabled: library.enabled,
    // 가져온 직후 바로 놓는다. 라이브러리를 다시 찾아 누르게 하면 "가져왔는데 아무 일도 안 일어났다" 로 읽힌다.
    onModelImported: library.place,
    // 한 번에 넣어야 되돌리기 한 칸으로 임포트 전체가 사라진다.
    onFloorplanImported: actions.addNodes,
  });
  // 고른 영상을 그 자리에서 화면에 표시한다 — 어느 패널에 무엇을 걸었는지 보여야 한다.
  const screenMedia = useTwinScreenMedia(bindings);
  const modelUrls = useTwinModelUrls();
  // 화면 그림 목록은 노드의 데이터 연결을 펼쳐야 쓰인다. 펼친 노드가 처음 생길 때 읽기 시작하고, 다시 접어도 받은
  // 목록을 버리지 않는다.
  const [imagesWanted, setImagesWanted] = useState(false);
  if (!imagesWanted && tree.unfoldedIds.length > 0) {
    setImagesWanted(true);
  }
  const screenImages = useBindingScreenImages(renderScreenImageLibrary, {
    enabled: imagesWanted,
  });
  // Esc 는 그리는 중일 때만 소비한다 — 아니면 다이얼로그가 함께 닫혀 한 번의 Esc 로 둘을 잃는다.
  useTwinEditorHotkeys(editor, canAuthor && hotkeys, {onEscape: wall.escape});

  const sidebar = useEditorSidebarWidth({
    sidebarWidth,
    defaultSidebarWidth,
    onSidebarWidthChange,
    onSidebarWidthCommit,
  });

  // 같은 값이면 같은 함수다. 씬 트리가 이 함수로 펼친 노드의 칸을 다시 그릴지 정한다.
  const nodeDetails = useCallback(
    (node: TwinNode): SceneNodeDetailsProps => ({
      node,
      tab: tree.detailsTab,
      onTabChange: tree.setDetailsTab,
      summary: tree.bindingSummary.get(node.id),
      models: library.models,
      bindings,
      screenImages,
      readOnly: !canAuthor,
      onRename: actions.renameNode,
      onTransform: actions.commitTransform,
      onParams: actions.setNodeParams,
      onDelete: canAuthor ? tree.removeNode : undefined,
      onBindingsChange: actions.setBindings,
    }),
    [
      actions,
      bindings,
      canAuthor,
      library.models,
      screenImages,
      tree.bindingSummary,
      tree.detailsTab,
      tree.removeNode,
      tree.setDetailsTab,
    ]
  );

  return {
    phase: editing.phase,
    scene: editing.scene,
    retry: editing.retry,
    canAuthor,
    editor,
    header: {
      dirty,
      saving: editing.saving,
      onSave: canAuthor ? () => void editing.save() : undefined,
      onOpenViewer: onOpenViewer && (() => guard.leave(onOpenViewer)),
      onExit: onExit && (() => guard.leave(onExit)),
    },
    skeleton: {sidebarWidth: sidebar.width},
    body: {
      saveStatus: {
        error: editing.saveError,
        conflict: editing.conflict,
        onReload: () => void editing.reloadAfterConflict(),
        onOverwrite: () => void editing.save({overVersion: editing.conflict?.version}),
      },
      // 뒤의 값이 앞의 값을 덮는다. `TwinSceneEditor` 가 조각에 넘기던 차례 그대로다.
      assetBrowser: {
        ...assetCatalog,
        onPlace: canAuthor ? placement.placeAsset : undefined,
        placedBuilderIds: placement.placedEnvironment,
        models: library.models,
        canAuthor,
        onPlaceModel: library.place,
        onImportModel: () => imports.model.onOpenChange(true),
        onRenameModel: library.rename,
        onDeleteModel: library.remove,
        blockedDelete: library.blockedDelete,
        onDismissBlockedDelete: library.dismissBlocked,
      },
      canvasRef,
      canvas: {
        nodes,
        ...modelUrls,
        drawMode: wall.drawing,
        onDrawPick: wall.pick,
        drawPreview: wall.preview,
        underlay: underlay.underlay,
        selectedIds,
        transformMode,
        snap,
        readOnly: !canAuthor,
        onSelect: actions.selectNode,
        onTransformStart: actions.beginTransform,
        onTransformChange: actions.setNodeTransform,
        onTransformEnd: actions.commitTransform,
        screenMedia,
        activeCameraId: camera.activeCameraId,
        onActiveCameraChange: camera.setActiveCameraId,
        showCameraHelpers: true,
      },
      viewMenu: {
        nodes,
        activeCameraId: camera.activeCameraId,
        onActiveCameraChange: camera.setActiveCameraId,
        onPreset: camera.preset,
        onFit: camera.fit,
        hasSelection: selectedIds.length > 0,
        onAlignCameraToView: canAuthor ? camera.alignCameraToView : undefined,
        alignCameraDisabled: !camera.canAlignCamera,
      },
      transformToolbar: canAuthor
        ? {
            mode: transformMode,
            onModeChange: actions.setTransformMode,
            snap,
            onSnapChange: actions.toggleSnap,
            onUndo: editor.history.undo,
            onRedo: editor.history.redo,
          }
        : null,
      // 씬 도구는 고른 것과 상관없다. 빈 씬에서 도면을 가져오거나 벽을 그려 첫 노드를 만든다.
      sceneToolbar: canAuthor
        ? {
            onImportDxf: () => imports.floorplan.onOpenChange(true),
            drawing: wall.drawing,
            onDrawingChange: wall.onDrawingChange,
            underlayActive: underlay.underlay !== null,
            onUnderlayToggle: () =>
              underlay.underlay ? underlay.clear() : underlayInput.current?.click(),
          }
        : null,
      selectionToolbar:
        canAuthor && selectedIds.length > 0
          ? {
              onDuplicate: actions.duplicateSelected,
              onDropToFloor: actions.dropSelectedToFloor,
              onAlign: actions.alignSelected,
              onDelete: actions.removeSelected,
            }
          : null,
      wallDrawingBar:
        canAuthor && wall.drawing
          ? {
              height: wall.height,
              onHeightChange: wall.onHeightChange,
              thickness: wall.thickness,
              onThicknessChange: wall.onThicknessChange,
              underlayWidth: underlay.underlay?.width,
              onUnderlayWidthChange: underlay.setWidth,
            }
          : null,
      sidebar: {width: sidebar.width, onResizeStart: sidebar.startResize},
      sceneTree: {
        nodes,
        selectedIds,
        unfoldedIds: tree.unfoldedIds,
        bindingSummary: tree.bindingSummary,
        onSelect: actions.selectNode,
        onToggleUnfold: tree.toggleUnfold,
        onToggleVisible: tree.toggleVisible,
        onToggleLocked: tree.toggleLocked,
      },
      nodeDetails,
      underlayInput: {ref: underlayInput, onFile: underlay.pickFile},
      floorplanImport: imports.floorplan,
      modelImport: library.enabled ? imports.model : null,
      leaveConfirm: {
        open: guard.pending,
        onConfirm: guard.confirm,
        onCancel: guard.cancel,
      },
    },
  };
}
