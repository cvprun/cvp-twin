import {act, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import type {TwinCanvasComponent, TwinCanvasProps} from '@/index';
import {createFakeHost, fakeScene, renderWithHost} from '@/host/testing';
import {
  TwinStatusOverlay,
  TwinViewerBody,
  ValuesPanel,
  ViewerHeaderActions,
  ViewerSkeleton,
  useTwinReadings,
  useTwinValueControls,
  useTwinViewerScene,
  useTwinViewerScreen,
} from '@/viewer';

/**
 * 공개 진입점(`@/viewer`)만으로 값 패널과 상태 덮개를 짠다. 데이터 훅(L2)이 host 를 잇고, 화면 조각(L1)은 그 값을
 * props 로 받는다. host 는 시험용 가짜(`@/host/testing`)다.
 */
function MiniViewer({sceneId}: {sceneId: string}) {
  const scene = useTwinViewerScene(sceneId);
  const values = useTwinValueControls(sceneId, {
    nodes: scene.nodes,
    bindings: scene.bindings,
  });
  const {live} = values;
  const {readings} = useTwinReadings(scene.nodes, scene.bindings, {
    values: live.values,
    staleKeys: live.staleKeys,
  });

  if (!scene.scene) {
    return <ViewerSkeleton />;
  }
  return (
    <>
      <section aria-label="상태">
        <TwinStatusOverlay
          mode={live.mode}
          status={live.status}
          readings={readings}
          updatedAt={live.updatedAt}
          issues={live.issues}
          formatTime={scene.formatTime}
          toISOString={scene.toISOString}
        />
      </section>
      <section aria-label="값">
        <ValuesPanel
          {...values.panel}
          readOnly={!scene.canAuthor}
          formatTime={scene.formatTime}
          toISOString={scene.toISOString}
        />
      </section>
    </>
  );
}

/** 캔버스의 대역. jsdom 에는 WebGL 이 없으므로 받은 노드 수만 적는다. 본문의 `Canvas` prop 으로 넣는다. */
const canvasSeen = vi.fn<(props: TwinCanvasProps) => void>();
const CanvasDouble: TwinCanvasComponent = props => {
  canvasSeen(props);
  return <div data-testid="canvas-double">{props.nodes.length}</div>;
};

/**
 * 화면 훅과 본문으로 짠 뷰어. 제목 줄과 씬을 받기 전의 화면만 자기 것이고, 나머지는 `TwinViewer` 와 같다.
 */
function FramedViewer({
  sceneId,
  onOpenEditor,
}: {
  sceneId: string;
  onOpenEditor(): void;
}) {
  const viewer = useTwinViewerScreen(sceneId, {onOpenEditor});
  if (viewer.phase !== 'ready' || !viewer.scene) {
    return <p role="status">{viewer.phase}</p>;
  }
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header aria-label="내 제목 줄">
        <h1>{viewer.scene.name}</h1>
        <ViewerHeaderActions {...viewer.header} />
      </header>
      <TwinViewerBody {...viewer.body} Canvas={CanvasDouble} />
    </div>
  );
}

function sceneWithOven() {
  return fakeScene({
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
        slot: 'temp',
        kind: 'value',
        key: 'n1.temp',
        target: {initial: 80, input: {kind: 'number', min: 0, max: 100}},
        rules: {warnAbove: 70, alarmAbove: 90},
      },
      {
        id: 'b2',
        nodeId: 'n1',
        slot: 'door',
        kind: 'value',
        key: 'n1.door',
        target: {initial: false, input: {kind: 'toggle'}},
        rules: {},
      },
    ],
  });
}

describe('공개 진입점으로 짠 뷰어', () => {
  it('씬을 받는 중이면 골격만 그린다', () => {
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
    renderWithHost(<MiniViewer sceneId="scene-1" />, host);

    expect(screen.getByTestId('twin-scene-skeleton')).toBeInTheDocument();
    expect(screen.queryByRole('region', {name: '값'})).not.toBeInTheDocument();
  });

  it('바인딩마다 값 패널의 줄을 그리고, 규칙을 넘은 읽기를 덮개에 펼친다', async () => {
    const host = createFakeHost({scene: sceneWithOven(), writable: true});
    renderWithHost(<MiniViewer sceneId="scene-1" />, host);

    const values = await screen.findByRole('region', {name: '값'});
    expect(within(values).getByText('n1.temp')).toBeInTheDocument();
    expect(within(values).getByText('n1.door')).toBeInTheDocument();
    // 처음 값 80 은 경고(70 초과)다.
    const status = screen.getByRole('region', {name: '상태'});
    expect(within(status).getByText('주의 (1)')).toBeInTheDocument();
    expect(within(status).getByRole('button', {name: /Oven/})).toBeInTheDocument();

    act(() => host.setValues({'n1.temp': {value: 50, at: new Date().toISOString()}}));

    await waitFor(() =>
      expect(within(status).queryByText(/주의/)).not.toBeInTheDocument()
    );
  });

  it('값 패널에서 바꾼 값을 host 에 쓴다', async () => {
    const host = createFakeHost({scene: sceneWithOven(), writable: true});
    renderWithHost(<MiniViewer sceneId="scene-1" />, host);
    const user = userEvent.setup();

    const values = await screen.findByRole('region', {name: '값'});
    await user.click(within(values).getByRole('switch'));

    await waitFor(() => expect(host.state.values['n1.door']?.value).toBe(true));
  });

  it('쓸 수 없는 씬이면 값 패널이 보기만 한다', async () => {
    const host = createFakeHost({scene: sceneWithOven(), writable: false});
    renderWithHost(<MiniViewer sceneId="scene-1" />, host);

    const values = await screen.findByRole('region', {name: '값'});
    expect(within(values).getByRole('switch')).toBeDisabled();
  });
});

describe('화면 훅과 본문으로 짠 뷰어', () => {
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
    renderWithHost(<FramedViewer sceneId="scene-1" onOpenEditor={vi.fn()} />, host);

    expect(screen.getByRole('status')).toHaveTextContent('loading');
    expect(screen.queryByTestId('canvas-double')).not.toBeInTheDocument();
  });

  it('자기 제목 줄에 뷰어의 단추를 두고, 본문이 넣어 준 캔버스에 씬을 넘긴다', async () => {
    const onOpenEditor = vi.fn();
    const host = createFakeHost({scene: sceneWithOven(), writable: true});
    renderWithHost(
      <FramedViewer sceneId="scene-1" onOpenEditor={onOpenEditor} />,
      host
    );
    const user = userEvent.setup();

    const header = await screen.findByRole('banner', {name: '내 제목 줄'});
    expect(within(header).getByRole('heading', {name: 'Line A'})).toBeInTheDocument();
    expect(screen.getByTestId('canvas-double')).toHaveTextContent('1');
    expect(canvasSeen.mock.lastCall?.[0]).toMatchObject({readOnly: true, xr: true});

    await user.click(within(header).getByRole('button', {name: '배치 편집'}));
    expect(onOpenEditor).toHaveBeenCalledTimes(1);
  });

  it('제목 줄의 값 단추가 본문의 값 패널을 열고, 바꾼 값이 host 에 닿는다', async () => {
    const host = createFakeHost({scene: sceneWithOven(), writable: true});
    renderWithHost(<FramedViewer sceneId="scene-1" onOpenEditor={vi.fn()} />, host);
    const user = userEvent.setup();

    const header = await screen.findByRole('banner', {name: '내 제목 줄'});
    expect(screen.queryByRole('region', {name: '채널 값'})).not.toBeInTheDocument();
    await user.click(within(header).getByRole('button', {name: '채널 값'}));

    const values = screen.getByRole('region', {name: '채널 값'});
    await user.click(within(values).getByRole('switch'));
    expect(within(values).getByRole('switch')).toBeChecked();
    await waitFor(() => expect(host.state.values['n1.door']?.value).toBe(true));
  });

  it('쓸 수 없는 씬이면 편집기로 가는 단추를 내지 않는다', async () => {
    const host = createFakeHost({scene: sceneWithOven(), writable: false});
    renderWithHost(<FramedViewer sceneId="scene-1" onOpenEditor={vi.fn()} />, host);

    const header = await screen.findByRole('banner', {name: '내 제목 줄'});
    expect(within(header).queryByRole('button', {name: '배치 편집'})).toBeNull();
  });
});
