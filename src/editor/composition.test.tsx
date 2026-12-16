import {act, render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import TwinCanvas, {
  type TwinCanvasComponent,
  type TwinCanvasProps,
} from '@/canvas/TwinCanvas';
import {createTwinNode} from '@/core';
import {
  AssetBrowser,
  NodeInspector,
  SceneTree,
  TransformToolbar,
  TwinSceneEditorBody,
  usePlacement,
  useSceneTree,
  useTwinEditor,
  useTwinEditorState,
  useTwinSceneEditorScreen,
  type AssetBrowserProps,
} from '@/editor';
import {createFakeHost, fakeScene, renderWithHost} from '@/host/testing';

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

/**
 * 본문에 넣는 캔버스의 대역. 모듈을 바꿔치지 않고 `Canvas` prop 으로 넣는다. 받은 props 를 알린다.
 */
const framedCanvas = vi.fn<(props: TwinCanvasProps) => void>();
const CanvasDouble: TwinCanvasComponent = props => {
  framedCanvas(props);
  return <div data-testid="canvas-double">{props.nodes.length}</div>;
};

/**
 * 화면 훅과 본문으로 짠 편집기. 제목 줄(씬 이름 · 바뀜 표시 · 저장 · 나가기)과 씬을 받기 전의 화면만 자기 것이고,
 * 나머지는 `TwinSceneEditor` 와 같다. 제목 줄의 단추는 `EditorHeaderActions` 를 쓰지 않고 `header` 의 값으로 그린다.
 */
function FramedEditor({sceneId, onExit}: {sceneId: string; onExit?(): void}) {
  // 폭을 주면 기기 저장소를 읽거나 쓰지 않는다.
  const editor = useTwinSceneEditorScreen(sceneId, {onExit, defaultSidebarWidth: 320});
  if (editor.phase !== 'ready' || !editor.scene) {
    return <p role="status">{editor.phase}</p>;
  }
  const {dirty, saving, onSave, onExit: leave} = editor.header;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header aria-label="내 제목 줄">
        <h1>{editor.scene.name}</h1>
        {dirty && <span>고친 것이 있음</span>}
        {leave && (
          <button type="button" onClick={leave}>
            목록으로
          </button>
        )}
        {onSave && (
          <button type="button" disabled={saving} onClick={onSave}>
            내 저장
          </button>
        )}
      </header>
      <TwinSceneEditorBody {...editor.body} Canvas={CanvasDouble} />
    </div>
  );
}

function sceneWithBelt() {
  return fakeScene({
    name: '1공장 조립 라인',
    version: 3,
    document: {
      version: 2,
      units: 'meter',
      nodes: [
        createTwinNode(
          {kind: 'primitive', primitive: 'box', params: {}},
          {id: 'belt-1', name: '컨베이어 1'}
        ),
      ],
    },
  });
}

/** 본문의 캔버스에서 `belt-1` 을 끌어 옮긴다(드래그 한 번). */
function dragBelt() {
  const props = framedCanvas.mock.lastCall?.[0];
  act(() => {
    props?.onTransformStart?.('belt-1');
    props?.onTransformEnd?.('belt-1', {
      position: [5, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    });
  });
}

async function renderFramed(
  seed: Parameters<typeof createFakeHost>[0] = {},
  onExit?: () => void
) {
  framedCanvas.mockClear();
  const host = createFakeHost({scene: sceneWithBelt(), ...seed});
  renderWithHost(<FramedEditor sceneId="scene-1" onExit={onExit} />, host);
  await waitFor(() =>
    expect(screen.getByTestId('canvas-double')).toHaveTextContent('1')
  );
  return {host, user: userEvent.setup()};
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

describe('화면 훅과 본문으로 짠 편집기', () => {
  it('씬을 받기 전에는 자기 틀을 그리고 본문을 그리지 않는다', () => {
    const host = createFakeHost(
      {},
      {
        useScene: () => ({
          data: undefined,
          isLoading: true,
          isError: false,
          error: null,
          refetch: async () => ({}),
        }),
      }
    );
    renderWithHost(<FramedEditor sceneId="scene-1" />, host);

    expect(screen.getByRole('status')).toHaveTextContent('loading');
    expect(screen.queryByTestId('canvas-double')).not.toBeInTheDocument();
  });

  it('자기 제목 줄에 씬 이름을 두고, 본문이 넣어 준 캔버스와 오브젝트 목록에 씬을 싣는다', async () => {
    await renderFramed();

    const header = screen.getByRole('banner', {name: '내 제목 줄'});
    expect(
      within(header).getByRole('heading', {name: '1공장 조립 라인'})
    ).toBeInTheDocument();
    expect(screen.getByText('컨베이어 1')).toBeInTheDocument();
    expect(framedCanvas.mock.lastCall?.[0]).toMatchObject({
      readOnly: false,
      showCameraHelpers: true,
    });
    // 라이브러리의 제목 줄 단추는 그리지 않았다.
    expect(screen.queryByRole('button', {name: '저장'})).not.toBeInTheDocument();
  });

  it('자기 저장 단추가 화면 훅의 값으로 저장하고, 저장하면 바뀜 표시가 걷힌다', async () => {
    const {host, user} = await renderFramed();
    expect(screen.queryByText('고친 것이 있음')).not.toBeInTheDocument();

    dragBelt();
    expect(screen.getByText('고친 것이 있음')).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: '내 저장'}));

    await waitFor(() => expect(host.state.scene?.version).toBe(4));
    await waitFor(() =>
      expect(screen.queryByText('고친 것이 있음')).not.toBeInTheDocument()
    );
  });

  it('바뀐 채 자기 나가기 단추를 누르면 본문의 확인이 먼저 묻는다', async () => {
    const onExit = vi.fn();
    const {user} = await renderFramed({}, onExit);

    dragBelt();
    await user.click(screen.getByRole('button', {name: '목록으로'}));
    const dialog = await screen.findByRole('alertdialog');
    expect(onExit).not.toHaveBeenCalled();

    await user.click(
      within(dialog).getByRole('button', {name: '저장하지 않고 나가기'})
    );
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('쓸 수 없는 씬이면 저장할 길을 주지 않고 도구 막대도 없다', async () => {
    await renderFramed({writable: false});

    expect(screen.queryByRole('button', {name: '내 저장'})).not.toBeInTheDocument();
    expect(screen.queryByRole('button', {name: '실행 취소'})).not.toBeInTheDocument();
    expect(framedCanvas.mock.lastCall?.[0]).toMatchObject({readOnly: true});
  });
});
