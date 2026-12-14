import {builtinTwinAssets} from '@/core';
import {
  AssetBrowser,
  SceneNodeDetails,
  SceneTree,
  TransformToolbar,
  usePlacement,
  useSceneTree,
  useTwinEditor,
  useTwinEditorState,
} from '@/editor';
import {TwinCanvas} from '@/index';

import type {Meta, StoryObj} from '@storybook/react-vite';

/**
 * 직접 조립. 공개 진입점(`@cvprun/twin/editor` · 루트의 `TwinCanvas` · `core` 의 내장 카탈로그)만으로 host 없는
 * 편집기를 짠다. 저장 · 가져오기 · 모델이 없고, 놓기 · 고르기 · 끌어 옮기기 · 속성 · 데이터 연결 · 되돌리기만 있다.
 */
function ComposedEditor() {
  const editor = useTwinEditor();
  const {actions, history} = editor;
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
  const placement = usePlacement(editor);
  const tree = useSceneTree(editor);

  return (
    <div className="flex h-[40rem] border">
      <div className="relative min-w-0 flex-1">
        <TwinCanvas
          className="h-full w-full"
          nodes={nodes}
          selectedIds={selectedIds}
          onSelect={actions.selectNode}
          transformMode={transformMode}
          snap={snap}
          onTransformStart={actions.beginTransform}
          onTransformChange={actions.setNodeTransform}
          onTransformEnd={actions.commitTransform}
        />
        <div className="absolute left-2 top-2">
          <TransformToolbar
            mode={transformMode}
            onModeChange={actions.setTransformMode}
            snap={snap}
            onSnapChange={actions.toggleSnap}
            onUndo={history.undo}
            onRedo={history.redo}
          />
        </div>
      </div>
      <aside className="flex w-80 flex-col border-l">
        <div className="h-72 border-b">
          <AssetBrowser
            assets={builtinTwinAssets()}
            onPlace={placement.placeAsset}
            placedBuilderIds={placement.placedEnvironment}
          />
        </div>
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
          renderDetails={node => (
            <SceneNodeDetails
              node={node}
              tab={tree.detailsTab}
              onTabChange={tree.setDetailsTab}
              summary={tree.bindingSummary.get(node.id)}
              bindings={bindings}
              onRename={actions.renameNode}
              onTransform={actions.commitTransform}
              onParams={actions.setNodeParams}
              onDelete={tree.removeNode}
              onBindingsChange={actions.setBindings}
            />
          )}
        />
      </aside>
    </div>
  );
}

const meta = {
  title: 'editor/Composition',
  component: ComposedEditor,
} satisfies Meta<typeof ComposedEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
