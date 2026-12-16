import {screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import type {TwinCanvasComponent, TwinCanvasProps} from '@/canvas/TwinCanvas';
import {createFakeHost, fakeScene, renderWithHost} from '@/host/testing';
import TwinViewerBody, {
  type TwinViewerBodyProps,
} from '@/viewer/components/TwinViewerBody';
import {useTwinViewerScreen} from '@/viewer/useTwinViewerScreen';

/** 캔버스의 대역. 받은 props 를 알린다. */
const canvasSeen = vi.fn<(props: TwinCanvasProps) => void>();
const CanvasDouble: TwinCanvasComponent = props => {
  canvasSeen(props);
  return <div data-testid="canvas-double" />;
};

/** 화면 훅이 낸 본문 값. 시험이 조각에 닿은 값과 견준다. */
const bodySeen = vi.fn<(body: TwinViewerBodyProps) => void>();
const lastCanvas = () => canvasSeen.mock.lastCall?.[0];
const lastBody = () => bodySeen.mock.lastCall?.[0];

/**
 * 본문에 넘길 값은 화면 훅에서 받고(조각마다의 값을 손으로 짓지 않는다) 시험이 볼 조각만 바꿔 넣는다.
 */
function Harness({change}: {change?: Partial<TwinViewerBodyProps>}) {
  const viewer = useTwinViewerScreen('scene-1');
  if (!viewer.scene) {
    return null;
  }
  bodySeen(viewer.body);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <TwinViewerBody {...viewer.body} Canvas={CanvasDouble} {...change} />
    </div>
  );
}

function renderBody(change?: Partial<TwinViewerBodyProps>) {
  canvasSeen.mockClear();
  bodySeen.mockClear();
  const host = createFakeHost({
    scene: fakeScene({
      name: 'Line A',
      document: {
        version: 2,
        units: 'meter',
        nodes: [
          {
            id: 'n1',
            name: 'Oven',
            source: {kind: 'parametric', builderId: 'machine-cabinet', params: {}},
          },
        ],
      } as never,
      bindings: [
        {
          id: 'b1',
          nodeId: 'n1',
          slot: 'door',
          kind: 'value',
          key: 'n1.door',
          target: {initial: false, input: {kind: 'toggle'}},
          rules: {},
        },
      ],
    }),
  });
  return renderWithHost(<Harness change={change} />, host);
}

describe('TwinViewerBody', () => {
  it('받은 캔버스 값과 핸들을 넣어 준 캔버스에 넘기고 자리를 채우게 한다', () => {
    renderBody();

    expect(screen.getByTestId('canvas-double')).toBeInTheDocument();
    expect(lastCanvas()).toMatchObject({
      ...lastBody()?.canvas,
      className: 'h-full w-full',
    });
    expect(lastCanvas()?.ref).toBe(lastBody()?.canvasRef);
  });

  it('값이 있는 조각을 그린다(보기 메뉴 · 현장 들어가기 · 상태 덮개)', () => {
    renderBody();

    expect(screen.getByRole('button', {name: '뷰'})).toBeInTheDocument();
    expect(screen.getByRole('button', {name: '현장 들어가기'})).toBeInTheDocument();
    expect(screen.getByText('실시간')).toBeInTheDocument();
  });

  it('null 인 조각은 그리지 않는다', () => {
    renderBody({viewMenu: null});

    expect(screen.queryByRole('button', {name: '뷰'})).toBeNull();
    // 값 패널 · 되감기 막대 · 1인칭 덮개는 처음에 없다.
    expect(lastBody()).toMatchObject({
      valuesPanel: null,
      replayBar: null,
      immersiveOverlay: null,
    });
    expect(screen.queryByRole('region', {name: '채널 값'})).toBeNull();
    expect(screen.queryByRole('button', {name: '되감기 끝내기'})).toBeNull();
  });

  it('값 패널을 받으면 오른쪽 칸에 그린다', () => {
    renderBody({
      valuesPanel: {
        entries: [],
        channels: {},
        staleKeys: new Set(),
        onChange: () => {},
        onReset: () => {},
        pending: false,
        error: null,
        formatTime: () => '',
        toISOString: () => '',
      },
    });

    expect(screen.getByRole('region', {name: '채널 값'})).toBeInTheDocument();
  });

  it('알림이 있으면 본문의 맨 위에 띠로 그린다', () => {
    renderBody({notice: {message: '기록을 시작하지 못했습니다.'}});

    expect(screen.getByRole('alert')).toHaveTextContent('기록을 시작하지 못했습니다.');
  });
});
