import {screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import type {TwinCanvasComponent, TwinCanvasProps} from '@/canvas/TwinCanvas';
import TwinSceneEditorBody, {
  type TwinSceneEditorBodyProps,
} from '@/editor/components/TwinSceneEditorBody';
import {useTwinSceneEditorScreen} from '@/editor/useTwinSceneEditorScreen';
import {createFakeHost, fakeScene, renderWithHost} from '@/host/testing';
import {createTwinNode} from '@/lib/twin/document';

/** 캔버스의 대역. 받은 props 를 알린다(jsdom 에는 WebGL 이 없다). */
const canvasSeen = vi.fn<(props: TwinCanvasProps) => void>();
const CanvasDouble: TwinCanvasComponent = props => {
  canvasSeen(props);
  return <div data-testid="canvas-double" className={props.className} />;
};

/** 화면 훅이 낸 본문 값. 시험이 조각에 닿은 값과 견준다. */
const bodySeen = vi.fn<(body: TwinSceneEditorBodyProps) => void>();
const lastCanvas = () => canvasSeen.mock.lastCall?.[0];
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
        Canvas={CanvasDouble}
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

async function renderBody(change?: Change) {
  canvasSeen.mockClear();
  bodySeen.mockClear();
  const host = createFakeHost({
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

    expect(screen.getByTestId('canvas-double')).toHaveClass('cursor-crosshair');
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
