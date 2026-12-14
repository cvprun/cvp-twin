import {act, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it} from 'vitest';

import {createFakeHost, fakeScene, renderWithHost} from '@/host/testing';
import {
  TwinStatusOverlay,
  ValuesPanel,
  ViewerSkeleton,
  useTwinReadings,
  useTwinValueControls,
  useTwinViewerScene,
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
