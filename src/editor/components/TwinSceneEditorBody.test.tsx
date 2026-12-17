import {screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import {
  TWIN_CANVAS_DOUBLE_TEST_ID,
  createTwinCanvasDouble,
} from '@/canvas/canvas-double';
import TwinSceneEditorBody, {
  type TwinSceneEditorBodyProps,
} from '@/editor/components/TwinSceneEditorBody';
import {useTwinSceneEditorScreen} from '@/editor/useTwinSceneEditorScreen';
import {createFakeHost, fakeScene, renderWithHost} from '@/host/testing';
import {createTwinNode} from '@/lib/twin/document';

/** 캔버스의 대역. 받은 props 를 `canvas.props` 로 읽는다(jsdom 에는 WebGL 이 없다). */
const canvas = createTwinCanvasDouble();

/** 화면 훅이 낸 본문 값. 시험이 조각에 닿은 값과 견준다. */
const bodySeen = vi.fn<(body: TwinSceneEditorBodyProps) => void>();
const lastCanvas = () => canvas.props;
const lastBody = () => bodySeen.mock.lastCall?.[0];

type Change = (body: TwinSceneEditorBodyProps) => Partial<TwinSceneEditorBodyProps>;

/**
 * 본문에 넘길 값은 화면 훅에서 받고(조각마다의 값을 손으로 짓지 않는다) 시험이 볼 조각만 바꿔 넣는다.
 */
function Harness({change}: {change?: Change}) {
  // 폭을 주면 기기 저장소를 읽거나 쓰지 않는다.
  const editor = useTwinSceneEditorScreen('scene-1', {defaultSidebarWidth: 320});
  if (!editor.scene) {
    return null;
  }
  bodySeen(editor.body);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <TwinSceneEditorBody
        {...editor.body}
        Canvas={canvas.Canvas}
        {...change?.(editor.body)}
      />
    </div>
  );
}

const NODES = [
  createTwinNode(
    {kind: 'primitive', primitive: 'box', params: {}},
    {id: 'belt-1', name: '컨베이어 1'}
  ),
  createTwinNode(
    {kind: 'primitive', primitive: 'cylinder', params: {}},
    {id: 'lamp-1', name: '경광등', position: [3, 0, 1]}
  ),
];

async function renderBody(change?: Change, {writable = true} = {}) {
  bodySeen.mockClear();
  const host = createFakeHost({
    writable,
    scene: fakeScene({
      name: '1공장 조립 라인',
      document: {version: 2, units: 'meter', nodes: NODES},
    }),
  });
  const view = renderWithHost(<Harness change={change} />, host);
  // 받은 씬을 세션에 싣는 것은 그린 뒤다.
  await screen.findByText('컨베이어 1');
  return view;
}

describe('TwinSceneEditorBody', () => {
  it('받은 캔버스 값과 핸들을 넣어 준 캔버스에 넘기고 자리를 채우게 한다', async () => {
    await renderBody();

    expect(lastCanvas()).toMatchObject({
      ...lastBody()?.canvas,
      className: 'h-full w-full',
    });
    expect(lastCanvas()?.ref).toBe(lastBody()?.canvasRef);
    expect(lastCanvas()?.nodes).toHaveLength(2);
  });

  it('그리는 중이면 캔버스에 십자 커서를 준다', async () => {
    await renderBody(body => ({canvas: {...body.canvas, drawMode: true}}));

    expect(screen.getByTestId(TWIN_CANVAS_DOUBLE_TEST_ID)).toHaveClass(
      'cursor-crosshair'
    );
  });

  it('값이 있는 조각을 그린다(도구 막대 · 보기 메뉴 · 오브젝트 목록)', async () => {
    await renderBody();

    expect(screen.getByRole('button', {name: '실행 취소'})).toBeInTheDocument();
    expect(screen.getByRole('button', {name: '뷰'})).toBeInTheDocument();
    expect(screen.getByText('경광등')).toBeInTheDocument();
    // 고른 것이 없고 그리는 중이 아니다.
    expect(lastBody()).toMatchObject({selectionToolbar: null, wallDrawingBar: null});
    expect(screen.queryByRole('spinbutton', {name: '높이'})).toBeNull();
  });

  // 빈 씬에서도 도면을 가져오거나 벽을 그려 첫 노드를 만든다. 씬 도구가 고른 것에 묶이면 그럴 길이 없다.
  it('고른 것이 없어도 씬 도구 막대가 있다', async () => {
    await renderBody();

    expect(lastBody()?.sceneToolbar).not.toBeNull();
    expect(lastBody()?.selectionToolbar).toBeNull();
    const tools = screen.getByRole('toolbar', {name: '씬 도구'});
    expect(within(tools).getByRole('button', {name: '벽 그리기'})).toBeInTheDocument();
    expect(
      within(tools).getByRole('button', {name: 'DXF 가져오기'})
    ).toBeInTheDocument();
    expect(screen.queryByRole('toolbar', {name: '선택 도구'})).toBeNull();
  });

  it('고르면 선택 도구 막대가 씬 도구 막대 뒤에 같은 자리로 온다', async () => {
    await renderBody();
    const user = userEvent.setup();

    await user.click(screen.getByText('경광등'));

    const scene = screen.getByRole('toolbar', {name: '씬 도구'});
    const selection = screen.getByRole('toolbar', {name: '선택 도구'});
    expect(scene.parentElement).toBe(selection.parentElement);
    expect(scene.compareDocumentPosition(selection)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
  });

  it('벽 그리기 단추가 그리기를 켜고 벽 그리기 막대를 연다', async () => {
    await renderBody();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', {name: '벽 그리기'}));

    expect(lastBody()?.sceneToolbar?.drawing).toBe(true);
    expect(lastBody()?.canvas.drawMode).toBe(true);
    expect(screen.getByRole('spinbutton', {name: '높이'})).toBeInTheDocument();
  });

  it('쓸 수 없는 씬이면 두 도구 막대가 모두 없다', async () => {
    await renderBody(undefined, {writable: false});

    expect(lastBody()).toMatchObject({sceneToolbar: null, selectionToolbar: null});
    expect(screen.queryByRole('toolbar', {name: '씬 도구'})).toBeNull();
  });

  it('null 인 조각은 그리지 않는다', async () => {
    await renderBody(() => ({transformToolbar: null}));

    expect(screen.queryByRole('button', {name: '실행 취소'})).toBeNull();
    expect(screen.getByText('경광등')).toBeInTheDocument();
  });

  it('벽 그리기 막대를 받으면 그린다', async () => {
    await renderBody(() => ({
      wallDrawingBar: {
        height: 3,
        onHeightChange: () => {},
        thickness: 0.2,
        onThicknessChange: () => {},
        onUnderlayWidthChange: () => {},
      },
    }));

    expect(screen.getByRole('spinbutton', {name: '높이'})).toHaveValue(3);
  });

  it('펼친 노드의 칸을 nodeDetails 가 준 값으로 그린다', async () => {
    const nodeDetails = vi.fn<TwinSceneEditorBodyProps['nodeDetails']>();
    await renderBody(body => ({
      sceneTree: {...body.sceneTree, unfoldedIds: ['lamp-1']},
      nodeDetails: node => {
        nodeDetails(node);
        return {...body.nodeDetails(node), onDelete: undefined};
      },
    }));

    expect(nodeDetails).toHaveBeenCalledWith(expect.objectContaining({id: 'lamp-1'}));
    expect(nodeDetails).not.toHaveBeenCalledWith(
      expect.objectContaining({id: 'belt-1'})
    );
    expect(screen.getByRole('tab', {name: '속성'})).toBeInTheDocument();
  });

  it('떠나기 확인을 받은 값으로 열고 고른 것을 알린다', async () => {
    const onConfirm = vi.fn();
    await renderBody(() => ({
      leaveConfirm: {open: true, onConfirm, onCancel: () => {}},
    }));

    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('저장하지 않은 변경이 있습니다');
    await userEvent
      .setup()
      .click(within(dialog).getByRole('button', {name: '저장하지 않고 나가기'}));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
