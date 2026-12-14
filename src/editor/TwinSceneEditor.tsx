import {useCallback, useRef, type ReactNode} from 'react';

import {useTranslation} from 'react-i18next';

import TwinCanvas from '@/canvas/TwinCanvas';
import TwinViewMenu from '@/canvas/TwinViewMenu';
import {useTwinModelUrls} from '@/canvas/useTwinModelUrls';
import {useTwinScreenMedia} from '@/canvas/useTwinScreenMedia';
import AssetBrowser from '@/editor/components/AssetBrowser';
import type {ScreenImageLibrarySlotProps} from '@/editor/components/BindingTargets';
import EditorHeaderActions from '@/editor/components/EditorHeaderActions';
import EditorSidebar from '@/editor/components/EditorSidebar';
import EditorSkeleton from '@/editor/components/EditorSkeleton';
import FloorplanImportDialog from '@/editor/components/FloorplanImportDialog';
import LeaveConfirmDialog from '@/editor/components/LeaveConfirmDialog';
import ModelImportDialog from '@/editor/components/ModelImportDialog';
import SaveStatusBar from '@/editor/components/SaveStatusBar';
import SceneNodeDetails from '@/editor/components/SceneNodeDetails';
import SceneTree from '@/editor/components/SceneTree';
import SelectionToolbar from '@/editor/components/SelectionToolbar';
import TransformToolbar from '@/editor/components/TransformToolbar';
import UnderlayFileInput from '@/editor/components/UnderlayFileInput';
import WallDrawingBar from '@/editor/components/WallDrawingBar';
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
import {twinNs} from '@/i18n/useTwinI18n';
import type {TwinNode} from '@/lib/twin/document';
import SceneHeader from '@/scene/SceneHeader';
import {cn} from '@/ui/cn';
import LoadErrorPanel from '@/ui/LoadErrorPanel';

export interface TwinSceneEditorProps {
  /** 편집할 씬. host 의 `useScene` 이 읽는다. */
  sceneId: string;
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
  /** 제목 줄의 앞(빵부스러기 · 뒤로 가기 등 host 의 것). */
  headerStart?: ReactNode;
  /** 제목 줄의 끝(설정 단추 등 host 의 것). */
  headerEnd?: ReactNode;
  className?: string;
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

const renderScreenImageLibrary = (props: ScreenImageLibrarySlotProps) => (
  <ManagedScreenImageLibrary {...props} />
);

/**
 * 트윈 씬 편집기. 저작과 런타임을 갈라 둔 쪽의 "저작" 절반이다 — 현장에서 화면을 켜 두는 뷰어(`TwinViewer`)가 편집
 * 도구 전체를 내려받을 이유가 없다.
 *
 * 데이터는 L2 훅이 host 포트(`TwinHostProvider`)와 편집 세션(`TwinEditor`)을 잇고, 화면은 L1 조각의 조립이다.
 * `editor` 를 주지 않으면 마운트마다 자기 세션을 만들고, 언마운트하면 세션도 함께 사라진다. 그래서 한 페이지에
 * 편집기를 여럿 그릴 수 있다(단축키는 하나만 켠다).
 */
export default function TwinSceneEditor({
  sceneId,
  onExit,
  onOpenViewer,
  onDirtyChange,
  onSaved,
  importFile = null,
  headerStart,
  headerEnd,
  className,
  editor: givenEditor,
  hotkeys = true,
  sidebarWidth,
  defaultSidebarWidth,
  onSidebarWidthChange,
  onSidebarWidthCommit,
}: TwinSceneEditorProps) {
  const {t} = useTranslation(twinNs);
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

  const editing = useTwinSceneEditing(editor, sceneId, {onSaved});
  const {scene, canAuthor} = editing;
  const dirty = useTwinEditorDirty(editor);
  const guard = useTwinLeaveGuard({dirty, onDirtyChange});
  const library = useTwinModelLibrary(editor, {onError: editing.showError});
  const placement = usePlacement(editor);
  const assetCatalog = useTwinAssetCatalog();
  const wall = useWallDrawingTool(editor);
  const underlay = useFloorplanUnderlay();
  // 평면도 이미지 단추가 숨은 파일 입력을 대신 누른다.
  const underlayInput = useRef<HTMLInputElement | null>(null);
  const camera = useEditorCamera(editor, {canAuthor, hotkeys});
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
  const screenImages = useBindingScreenImages(renderScreenImageLibrary);
  // Esc 는 그리는 중일 때만 소비한다 — 아니면 다이얼로그가 함께 닫혀 한 번의 Esc 로 둘을 잃는다.
  useTwinEditorHotkeys(editor, canAuthor && hotkeys, {onEscape: wall.escape});

  const sidebar = useEditorSidebarWidth({
    sidebarWidth,
    defaultSidebarWidth,
    onSidebarWidthChange,
    onSidebarWidthCommit,
  });

  const renderNodeDetails = useCallback(
    (node: TwinNode) => (
      <SceneNodeDetails
        node={node}
        tab={tree.detailsTab}
        onTabChange={tree.setDetailsTab}
        summary={tree.bindingSummary.get(node.id)}
        models={library.models}
        bindings={bindings}
        screenImages={screenImages}
        readOnly={!canAuthor}
        onRename={actions.renameNode}
        onTransform={actions.commitTransform}
        onParams={actions.setNodeParams}
        onDelete={canAuthor ? tree.removeNode : undefined}
        onBindingsChange={actions.setBindings}
      />
    ),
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

  const frame = cn('flex h-full min-h-0 flex-col bg-background', className);
  if (editing.phase === 'loading') {
    return (
      <div className={frame}>
        <SceneHeader start={headerStart} end={headerEnd} />
        <EditorSkeleton sidebarWidth={sidebar.width} />
      </div>
    );
  }
  if (editing.phase === 'failed' || !scene) {
    // 받지 못했다(다시 시도) · 조회는 끝났는데 씬이 없다(지워졌거나 볼 수 없다).
    return (
      <div className={frame}>
        <SceneHeader start={headerStart} title="" end={headerEnd} />
        {editing.phase === 'failed' ? (
          <div className="p-6">
            <LoadErrorPanel onRetry={editing.retry} />
          </div>
        ) : (
          <div className="p-10 text-center text-sm text-muted-foreground">
            {t('editor.notFound')}
          </div>
        )}
      </div>
    );
  }

  return (
    // 받은 영역을 채운다. 부모가 높이를 준다.
    <div className={frame}>
      <SceneHeader
        start={headerStart}
        title={scene.name}
        end={headerEnd}
        actions={
          <EditorHeaderActions
            dirty={dirty}
            saving={editing.saving}
            onSave={canAuthor ? () => void editing.save() : undefined}
            onOpenViewer={onOpenViewer && (() => guard.leave(onOpenViewer))}
            onExit={onExit && (() => guard.leave(onExit))}
          />
        }
      />
      <SaveStatusBar
        error={editing.saveError}
        conflict={editing.conflict}
        onReload={() => void editing.reloadAfterConflict()}
        onOverwrite={() => void editing.save({overVersion: editing.conflict?.version})}
      />

      <div className="flex min-h-0 flex-1">
        <AssetBrowser
          {...assetCatalog}
          className="hidden w-64 shrink-0 border-r lg:block"
          onPlace={canAuthor ? placement.placeAsset : undefined}
          placedBuilderIds={placement.placedEnvironment}
          models={library.models}
          canAuthor={canAuthor}
          onPlaceModel={library.place}
          onImportModel={() => imports.model.onOpenChange(true)}
          onRenameModel={library.rename}
          onDeleteModel={library.remove}
          blockedDelete={library.blockedDelete}
          onDismissBlockedDelete={library.dismissBlocked}
        />

        <div className="relative min-w-0 flex-1">
          <TwinCanvas
            className={cn('h-full w-full', wall.drawing && 'cursor-crosshair')}
            nodes={nodes}
            {...modelUrls}
            drawMode={wall.drawing}
            onDrawPick={wall.pick}
            drawPreview={wall.preview}
            underlay={underlay.underlay}
            selectedIds={selectedIds}
            transformMode={transformMode}
            snap={snap}
            readOnly={!canAuthor}
            onSelect={actions.selectNode}
            onTransformStart={actions.beginTransform}
            onTransformChange={actions.setNodeTransform}
            onTransformEnd={actions.commitTransform}
            onCaptureReady={editing.onCaptureReady}
            screenMedia={screenMedia}
            activeCameraId={camera.activeCameraId}
            onActiveCameraChange={camera.setActiveCameraId}
            showCameraHelpers
            onViewReady={camera.onViewReady}
          />
          <TwinViewMenu
            className="absolute right-3 top-3"
            nodes={nodes}
            activeCameraId={camera.activeCameraId}
            onActiveCameraChange={camera.setActiveCameraId}
            onPreset={camera.preset}
            onFit={camera.fit}
            hasSelection={selectedIds.length > 0}
            onAlignCameraToView={canAuthor ? camera.alignCameraToView : undefined}
            alignCameraDisabled={!camera.canAlignCamera}
          />
          {canAuthor && (
            <TransformToolbar
              mode={transformMode}
              onModeChange={actions.setTransformMode}
              snap={snap}
              onSnapChange={actions.toggleSnap}
              onUndo={editor.history.undo}
              onRedo={editor.history.redo}
            />
          )}
          {canAuthor && selectedIds.length > 0 && (
            <SelectionToolbar
              onDuplicate={actions.duplicateSelected}
              onDropToFloor={actions.dropSelectedToFloor}
              onAlign={actions.alignSelected}
              onDelete={actions.removeSelected}
              onImportDxf={() => imports.floorplan.onOpenChange(true)}
              drawing={wall.drawing}
              onDrawingChange={wall.onDrawingChange}
              underlayActive={underlay.underlay !== null}
              onUnderlayToggle={() =>
                underlay.underlay ? underlay.clear() : underlayInput.current?.click()
              }
            />
          )}
          {canAuthor && wall.drawing && (
            <WallDrawingBar
              height={wall.height}
              onHeightChange={wall.onHeightChange}
              thickness={wall.thickness}
              onThicknessChange={wall.onThicknessChange}
              underlayWidth={underlay.underlay?.width}
              onUnderlayWidthChange={underlay.setWidth}
            />
          )}
        </div>

        <EditorSidebar width={sidebar.width} onResizeStart={sidebar.startResize}>
          <SceneTree
            className="min-h-0 flex-1"
            nodes={nodes}
            selectedIds={selectedIds}
            unfoldedIds={tree.unfoldedIds}
            bindingSummary={tree.bindingSummary}
            onSelect={actions.selectNode}
            onToggleUnfold={tree.toggleUnfold}
            onToggleVisible={tree.toggleVisible}
            onToggleLocked={tree.toggleLocked}
            renderDetails={renderNodeDetails}
          />
        </EditorSidebar>
      </div>

      <UnderlayFileInput ref={underlayInput} onFile={underlay.pickFile} />
      <FloorplanImportDialog {...imports.floorplan} />
      {library.enabled && <ModelImportDialog {...imports.model} />}
      <LeaveConfirmDialog
        open={guard.pending}
        onConfirm={guard.confirm}
        onCancel={guard.cancel}
      />
    </div>
  );
}
