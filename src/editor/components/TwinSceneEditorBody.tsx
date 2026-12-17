import {useCallback, type Ref} from 'react';

import TwinCanvas, {
  type TwinCanvasComponent,
  type TwinCanvasHandle,
  type TwinCanvasProps,
} from '@/canvas/TwinCanvas';
import TwinViewMenu, {type TwinViewMenuProps} from '@/canvas/TwinViewMenu';
import AssetBrowser, {type AssetBrowserProps} from '@/editor/components/AssetBrowser';
import EditorSidebar, {
  type EditorSidebarProps,
} from '@/editor/components/EditorSidebar';
import FloorplanImportDialog, {
  type FloorplanImportDialogProps,
} from '@/editor/components/FloorplanImportDialog';
import LeaveConfirmDialog, {
  type LeaveConfirmDialogProps,
} from '@/editor/components/LeaveConfirmDialog';
import ModelImportDialog, {
  type ModelImportDialogProps,
} from '@/editor/components/ModelImportDialog';
import SaveStatusBar, {
  type SaveStatusBarProps,
} from '@/editor/components/SaveStatusBar';
import SceneToolbar, {type SceneToolbarProps} from '@/editor/components/SceneToolbar';
import SceneNodeDetails, {
  type SceneNodeDetailsProps,
} from '@/editor/components/SceneNodeDetails';
import SceneTree, {type SceneTreeProps} from '@/editor/components/SceneTree';
import SelectionToolbar, {
  type SelectionToolbarProps,
} from '@/editor/components/SelectionToolbar';
import TransformToolbar, {
  type TransformToolbarProps,
} from '@/editor/components/TransformToolbar';
import UnderlayFileInput, {
  type UnderlayFileInputProps,
} from '@/editor/components/UnderlayFileInput';
import WallDrawingBar, {
  type WallDrawingBarProps,
} from '@/editor/components/WallDrawingBar';
import type {TwinNode} from '@/lib/twin/document';
import {cn} from '@/ui/cn';

/**
 * 편집기 본문에 넘길 값. 조각마다의 props 를 그대로 든다. `useTwinSceneEditorScreen` 이 만들고
 * `<TwinSceneEditorBody {...screen.body} />` 로 펼쳐 넘긴다. `null` 인 조각은 그리지 않는다.
 */
export interface TwinSceneEditorBodyProps {
  /** 저장 실패 · 충돌의 띠. */
  saveStatus: SaveStatusBarProps;
  /** 왼쪽의 카탈로그 · 모델 탭. */
  assetBrowser: Omit<AssetBrowserProps, 'className'>;
  /** 캔버스의 핸들. 저장이 썸네일을 찍고 보기가 시점을 옮긴다. */
  canvasRef: Ref<TwinCanvasHandle>;
  canvas: Omit<TwinCanvasProps, 'ref' | 'className'>;
  viewMenu: Omit<TwinViewMenuProps, 'className'>;
  /** 옮기기 · 돌리기 도구 막대. 쓸 수 없는 씬이면 없다. */
  transformToolbar: TransformToolbarProps | null;
  /** 씬의 도구 막대(도면 가져오기 · 벽 그리기 · 평면도). 쓸 수 없는 씬이면 없다. 고른 것과 상관없이 있다. */
  sceneToolbar: SceneToolbarProps | null;
  /** 고른 노드의 도구 막대. 쓸 수 없거나 고른 것이 없으면 없다. */
  selectionToolbar: SelectionToolbarProps | null;
  /** 벽 그리기의 막대. 그리는 중에만 있다. */
  wallDrawingBar: WallDrawingBarProps | null;
  /** 오른쪽 사이드바의 폭과 구분선. */
  sidebar: Omit<EditorSidebarProps, 'children'>;
  sceneTree: Omit<SceneTreeProps, 'className' | 'renderDetails'>;
  /** 펼친 노드의 속성 · 데이터 연결(`SceneNodeDetails`)에 넘길 값. 같은 값이면 같은 함수여야 한다. */
  nodeDetails: (node: TwinNode) => SceneNodeDetailsProps;
  /** 평면도 이미지를 고르는 숨은 입력. 도구 막대의 단추가 `ref` 로 대신 누른다. */
  underlayInput: UnderlayFileInputProps;
  floorplanImport: FloorplanImportDialogProps;
  /** 모델 가져오기 대화상자. 모델 묶음이 없는 host 면 없다. */
  modelImport: ModelImportDialogProps | null;
  /** 저장하지 않은 채 떠날 때의 확인. 화면이 `onExit` · `onOpenViewer` 를 주지 않았으면 열리지 않는다. */
  leaveConfirm: LeaveConfirmDialogProps;
  /**
   * 캔버스 컴포넌트. 기본은 `TwinCanvas` 다. 시험에서 대역으로 바꾸거나(jsdom 에는 WebGL 이 없다) 캔버스를 늦게
   * 받거나 감쌀 때 준다. `TwinCanvasProps` 를 받고 `ref` 로 `TwinCanvasHandle` 을 내야 한다.
   */
  Canvas?: TwinCanvasComponent;
}

/**
 * 편집기의 본문 — 저장 띠 · 카탈로그 · 캔버스와 도구 막대 · 사이드바의 씬 트리 · 대화상자. `TwinSceneEditor` 에서
 * 제목 줄과 씬을 받기 전의 틀을 뺀 나머지다. 자기 제목 줄과 틀을 쓰는 화면이 조립을 베끼지 않고 이것을 그린다.
 *
 * 형제 여럿을 낸다(띠 · 가운데 줄 · 대화상자). 부모는 높이가 있는 세로 flex 여야 한다
 * (`flex h-full min-h-0 flex-col`). 무엇을 그릴지는 받은 값이 정하고, 이 조각은 자리만 잡는다.
 */
export default function TwinSceneEditorBody({
  saveStatus,
  assetBrowser,
  canvasRef,
  canvas,
  viewMenu,
  transformToolbar,
  sceneToolbar,
  selectionToolbar,
  wallDrawingBar,
  sidebar,
  sceneTree,
  nodeDetails,
  underlayInput,
  floorplanImport,
  modelImport,
  leaveConfirm,
  Canvas = TwinCanvas,
}: TwinSceneEditorBodyProps) {
  const renderDetails = useCallback(
    (node: TwinNode) => <SceneNodeDetails {...nodeDetails(node)} />,
    [nodeDetails]
  );

  return (
    <>
      <SaveStatusBar {...saveStatus} />

      <div className="flex min-h-0 flex-1">
        <AssetBrowser
          className="hidden w-64 shrink-0 border-r lg:block"
          {...assetBrowser}
        />

        <div className="relative min-w-0 flex-1">
          <Canvas
            ref={canvasRef}
            // 그리는 중에는 십자 커서다.
            className={cn('h-full w-full', canvas.drawMode && 'cursor-crosshair')}
            {...canvas}
          />
          <TwinViewMenu className="absolute right-3 top-3" {...viewMenu} />
          {transformToolbar && <TransformToolbar {...transformToolbar} />}
          {(sceneToolbar || selectionToolbar) && (
            // 왼쪽 아래 자리 하나에 씬 도구 → 선택 도구의 차례로 놓는다. 좁으면 줄을 바꾸고 캔버스 밖으로 나가지
            // 않는다. 빈 곳은 캔버스의 끌기 · 고르기를 막지 않는다.
            <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-end gap-2">
              {sceneToolbar && (
                <SceneToolbar className="pointer-events-auto" {...sceneToolbar} />
              )}
              {selectionToolbar && (
                <SelectionToolbar
                  className="pointer-events-auto"
                  {...selectionToolbar}
                />
              )}
            </div>
          )}
          {wallDrawingBar && <WallDrawingBar {...wallDrawingBar} />}
        </div>

        <EditorSidebar {...sidebar}>
          <SceneTree
            className="min-h-0 flex-1"
            {...sceneTree}
            renderDetails={renderDetails}
          />
        </EditorSidebar>
      </div>

      <UnderlayFileInput {...underlayInput} />
      <FloorplanImportDialog {...floorplanImport} />
      {modelImport && <ModelImportDialog {...modelImport} />}
      <LeaveConfirmDialog {...leaveConfirm} />
    </>
  );
}
