import {act, render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import TwinCanvas, {type TwinCanvasProps} from '@/canvas/TwinCanvas';
import {
  AssetBrowser,
  NodeInspector,
  SceneTree,
  TransformToolbar,
  usePlacement,
  useSceneTree,
  useTwinEditor,
  useTwinEditorState,
  type AssetBrowserProps,
} from '@/editor';

/**
 * 공개 진입점(`@/editor`)만으로 host 없는 작은 편집기를 짠다. 편집 세션 · L2 훅 · L1 조각이 직접 조립에 충분한지
 * 본다. 캔버스는 대역이고 받은 props 를 `canvas.props` 에 남긴다(jsdom 에는 WebGL 이 없다).
 */
const canvas = vi.hoisted(() => ({
  props: null as Partial<TwinCanvasProps> | null,
}));

vi.mock('@/canvas/TwinCanvas', () => ({
  default: (props: Partial<TwinCanvasProps>) => {
    canvas.props = props;
    return null;
  },
}));

type CatalogAsset = NonNullable<AssetBrowserProps['assets']>[number];

/** 내장 카탈로그의 벨트 컨베이어와 같은 꼴(파라메트릭이면 `name` 은 빌더의 문구 키다). */
const CONVEYOR: CatalogAsset = {
  slug: 'conveyor-belt',
  name: 'conveyorBelt',
  category: 'conveyor',
  tags: ['conveyor'],
  author: 'CVP',
  source_url: 'https://example.test',
  license: 'generated',
  is_parametric: true,
  builder_id: 'conveyor-belt',
  params_schema: {},
  has_model: false,
  thumbnail_version: null,
  bbox: {w: 6, h: 1, d: 1},
  anim_slots: [],
  updated_at: '2026-12-14T00:00:00Z',
};
const CATALOG = [CONVEYOR];

/** 카탈로그 · 변형 도구 막대 · 캔버스 · 오브젝트 목록(펼친 행의 속성 칸)을 한 세션에 잇는다. */
function MiniEditor() {
  const editor = useTwinEditor();
  const {actions, history} = editor;
  const {nodes, selectedIds, transformMode, snap} = useTwinEditorState(
    editor,
    state => ({
      nodes: state.nodes,
      selectedIds: state.selectedIds,
      transformMode: state.transformMode,
      snap: state.snap,
    })
  );
  const placement = usePlacement(editor);
  const tree = useSceneTree(editor);

  return (
    <>
      <section aria-label="카탈로그">
        <AssetBrowser
          assets={CATALOG}
          onPlace={placement.placeAsset}
          placedBuilderIds={placement.placedEnvironment}
        />
      </section>
      <TransformToolbar
        mode={transformMode}
        onModeChange={actions.setTransformMode}
        snap={snap}
        onSnapChange={actions.toggleSnap}
        onUndo={history.undo}
        onRedo={history.redo}
      />
      <TwinCanvas
        nodes={nodes}
        selectedIds={selectedIds}
        onSelect={actions.selectNode}
        transformMode={transformMode}
        snap={snap}
      />
      <section aria-label="오브젝트">
        <SceneTree
          nodes={nodes}
          selectedIds={selectedIds}
          unfoldedIds={tree.unfoldedIds}
          bindingSummary={tree.bindingSummary}
          onSelect={actions.selectNode}
          onToggleUnfold={tree.toggleUnfold}
          onToggleVisible={tree.toggleVisible}
          onToggleLocked={tree.toggleLocked}
          renderDetails={node => (
            <NodeInspector
              node={node}
              onRename={name => actions.renameNode(node.id, name)}
              onDelete={() => tree.removeNode(node.id)}
            />
          )}
        />
      </section>
    </>
  );
}

/** 카탈로그의 그 카드를 눌러 놓는다. 놓은 노드도 목록에 같은 이름의 행이 생기므로 카탈로그 안에서 찾는다. */
async function place(user: ReturnType<typeof userEvent.setup>) {
  const catalog = screen.getByRole('region', {name: '카탈로그'});
  await user.click(within(catalog).getByRole('button', {name: /벨트 컨베이어/}));
}

function canvasNames(): string[] {
  return (canvas.props?.nodes ?? []).map(node => node.name);
}

describe('공개 진입점으로 짠 편집기', () => {
  it('카탈로그에서 놓고, 캔버스에서 고르면 그 행의 속성 칸이 열리고, 되돌리기가 한 칸씩 걷는다', async () => {
    const user = userEvent.setup();
    render(<MiniEditor />);
    expect(canvasNames()).toEqual([]);

    await place(user);
    await place(user);

    expect(canvasNames()).toEqual(['벨트 컨베이어', '벨트 컨베이어']);
    const [first, second] = canvas.props?.nodes ?? [];
    expect(first.id).not.toBe(second.id);

    act(() => canvas.props?.onSelect?.(first.id, false));

    expect(canvas.props?.selectedIds).toEqual([first.id]);
    const list = screen.getByRole('region', {name: '오브젝트'});
    expect(within(list).getByLabelText('이름')).toHaveValue('벨트 컨베이어');

    await user.click(screen.getByRole('button', {name: '실행 취소'}));
    expect(canvasNames()).toEqual(['벨트 컨베이어']);
    expect(canvas.props?.nodes?.[0].id).toBe(first.id);

    await user.click(screen.getByRole('button', {name: '다시 실행'}));
    expect(canvasNames()).toHaveLength(2);
  });

  it('속성 칸의 삭제는 그 노드만 지우고 되돌리기 한 칸이다', async () => {
    const user = userEvent.setup();
    render(<MiniEditor />);
    await place(user);
    const [placed] = canvas.props?.nodes ?? [];
    act(() => canvas.props?.onSelect?.(placed.id, false));

    const list = screen.getByRole('region', {name: '오브젝트'});
    await user.click(within(list).getByRole('button', {name: '삭제'}));
    expect(canvasNames()).toEqual([]);

    await user.click(screen.getByRole('button', {name: '실행 취소'}));
    expect(canvasNames()).toEqual(['벨트 컨베이어']);
  });

  it('도구 막대가 세션의 변형 모드 · 스냅을 바꾸고 캔버스가 그 값을 받는다', async () => {
    const user = userEvent.setup();
    render(<MiniEditor />);
    const snapBefore = canvas.props?.snap;

    await user.click(screen.getByRole('button', {name: '회전'}));
    expect(canvas.props?.transformMode).toBe('rotate');

    await user.click(screen.getByRole('button', {name: /스냅/}));
    expect(canvas.props?.snap).toBe(!snapBefore);
  });
});
