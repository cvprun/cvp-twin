import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, describe, expect, it, vi} from 'vitest';

import TwinViewer, {type TwinViewerProps} from '@/viewer/TwinViewer';
import type {TwinCanvasProps} from '@/canvas/TwinCanvas';
import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost, fakeScene, type FakeTwinHostSeed} from '@/host/fake-host';
import type {TwinHost} from '@/host/host';
import type {
  TwinBinding,
  TwinRecording,
  TwinScenario,
  TwinValueReading,
} from '@/types/twin';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({t: (key: string) => key}),
}));
// 시험 준비(`src/test/setup.ts`)가 문구 묶음을 등록하며 이 모듈을 먼저 읽어 둔다. 위의 목이 닿지 않으므로 따로 둔다.
vi.mock('@/i18n/useTwinI18n', () => ({
  twinNs: 'cvpTwin',
  useTwinI18n: () => ({t: (key: string) => key}),
}));

/**
 * 캔버스가 목이라 포인터 락 · 선택은 이 손잡이로 직접 알리고, 뷰어가 계산한 표시는 대역이 받은 props 로 읽는다.
 * `replay` 는 되감기가 읽는 타임라인의 길이다.
 */
type CanvasProbe = Partial<TwinCanvasProps>;
const {canvas, replay} = vi.hoisted(() => ({
  canvas: {props: null as CanvasProbe | null},
  replay: {durationMs: 0},
}));

vi.mock('@/canvas/TwinCanvas', () => ({
  default: (props: CanvasProbe) => {
    canvas.props = props;
    return null;
  },
}));
// 되감기는 조각을 읽는다 — 빈 타임라인으로 답한다.
vi.mock('@/lib/twin/recording-client', () => ({
  loadTimeline: async () => ({samples: [], durationMs: replay.durationMs}),
}));

afterEach(() => {
  replay.durationMs = 0;
  vi.unstubAllGlobals();
});

function binding(overrides: Partial<TwinBinding> = {}): TwinBinding {
  return {
    id: 'b1',
    nodeId: 'n1',
    slot: 'temp',
    kind: 'value',
    key: 'n1.temp',
    target: {initial: 80, input: {kind: 'number', min: 0, max: 100}},
    rules: {warnAbove: 70, alarmAbove: 90},
    ...overrides,
  } as TwinBinding;
}

const toggle = binding({
  id: 'b2',
  slot: 'door',
  key: 'n1.door',
  target: {initial: false, input: {kind: 'toggle'}},
  rules: {},
});

const RECORDING: TwinRecording = {
  id: 'r1',
  name: '11/17 09:00',
  ended_at: '2026-11-17T00:10:00Z',
  segment_count: 1,
};

function scene(bindings: TwinBinding[]) {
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
    bindings,
  });
}

/** 지금 받은 값. 시각을 주지 않은 채널은 한 번도 쓰지 않은 것이다. */
function now(
  value: number | boolean | string,
  at: string | null = new Date().toISOString()
) {
  return {value, at} as TwinValueReading;
}

/** host 의 값 쓰기 대역. 받은 것을 적기만 하고 값은 바꾸지 않는다. 쓰기는 묶여 나가므로 닿기를 기다려 본다. */
function spyWriteValues() {
  return vi.fn<TwinHost['writeValues']>(async () => ({rejected: []}));
}

/**
 * 뷰어를 가짜 host 안에서 그리고 캔버스가 붙을 때까지 기다린다. 캔버스는 목이라 화면에 남는 것이 없으므로, 목이
 * props 를 받은 것으로 마운트를 확인한다. 쓰기 권한은 기본이 없음이다(원본의 viewer).
 */
async function renderViewer(
  seed: FakeTwinHostSeed,
  overrides: Partial<TwinHost> = {},
  props: Partial<TwinViewerProps> = {}
) {
  canvas.props = null;
  const host = createFakeHost({writable: false, ...seed}, overrides);
  const view = render(
    <TwinHostProvider host={host}>
      <TwinViewer sceneId="scene-1" onOpenEditor={vi.fn()} {...props} />
    </TwinHostProvider>
  );
  await waitFor(() => expect(canvas.props).not.toBeNull());
  return {...view, host};
}

/** 모델 묶음의 목록 읽기를 세는 host 조각. `stable` 은 `models.stableContentUrl` 이다. */
function countedModels(stable: boolean | undefined) {
  const base = createFakeHost(stable === undefined ? {} : {stableContentUrl: stable});
  const useModels = vi.fn(base.models!.useModels);
  return {useModels, models: {...base.models!, useModels}};
}

/** 읽기 상태만 다른 host(캔버스가 그려지지 않는 상태의 시험). */
function renderWith(useScene: TwinHost['useScene']) {
  render(
    <TwinHostProvider host={createFakeHost({}, {useScene})}>
      <TwinViewer sceneId="scene-1" />
    </TwinHostProvider>
  );
}

describe('TwinViewer', () => {
  it('씬을 받기 전에는 캔버스 자리에 옅은 빛 상자를 그린다', () => {
    renderWith(() => ({
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
      refetch: async () => ({}),
    }));

    expect(screen.getByTestId('twin-scene-skeleton')).toBeInTheDocument();
    // 기다림 문구는 숨은 상태 문구 하나뿐이다.
    expect(screen.getByText('common.loading')).toHaveClass('sr-only');
    expect(screen.queryByText('editor.notFound')).not.toBeInTheDocument();
  });

  // 읽기 실패는 "없는 씬" 이 아니다 — 다시 시도를 묻는다.
  it('읽기에 실패하면 찾을 수 없음 대신 원인 패널을 그린다', () => {
    const refetch = vi.fn(async () => ({}));
    renderWith(() => ({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('down'),
      refetch,
    }));

    expect(screen.getByRole('alert')).toHaveTextContent('common.loadError.title');
    expect(screen.queryByText('editor.notFound')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', {name: 'common.retry'}));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('씬이 없으면 찾을 수 없다고 말한다', () => {
    render(
      <TwinHostProvider host={createFakeHost({scene: null})}>
        <TwinViewer sceneId="scene-1" />
      </TwinHostProvider>
    );

    expect(screen.getByText('editor.notFound')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('씬 이름과 라이브 배지를 보이고, 제목 줄의 앞 · 끝에 host 의 것을 둔다', async () => {
    await renderViewer(
      {scene: scene([binding()])},
      {},
      {headerStart: <a href="#back">back</a>, headerEnd: <span>settings</span>}
    );

    expect(screen.getByRole('heading', {name: 'Line A'})).toBeInTheDocument();
    expect(screen.getByText('viewer.modes.live')).toBeInTheDocument();
    expect(screen.getByRole('link', {name: 'back'})).toBeInTheDocument();
    expect(screen.getByText('settings')).toBeInTheDocument();
  });

  it('캔버스의 GLB 주소는 host 의 함수다', async () => {
    const assetModelUrl = (slug: string) => `glb://${slug}`;
    await renderViewer({scene: scene([])}, {assetModelUrl});

    expect(canvas.props?.assetModelUrl).toBe(assetModelUrl);
    expect(canvas.props?.modelContentUrl).toBeTypeOf('function');
  });

  it('값을 받기 전에는 연결 중이고 처음 값을 그린다', async () => {
    await renderViewer(
      {scene: scene([binding()])},
      {useValues: () => ({data: undefined, isLoading: true, isError: false})}
    );

    expect(screen.getByText('viewer.status.connecting')).toBeInTheDocument();
    // 처음 값 80 은 경고(70 위)다.
    expect(screen.getByText('viewer.alarms')).toBeInTheDocument();
  });

  it('서버 값을 받으면 동작 중이고, 규칙대로 알람을 보인다', async () => {
    await renderViewer({scene: scene([binding()]), values: {'n1.temp': now(50)}});

    expect(screen.getByText('viewer.status.ready')).toBeInTheDocument();
    expect(screen.queryByText('viewer.alarms')).toBeNull();
  });

  // 끊긴 값을 알람 색으로 두면 지금도 알람인 것처럼 읽힌다.
  it('끊긴 채널은 알람 대신 끊김 목록에 오른다', async () => {
    await renderViewer({
      scene: scene([
        binding({target: {initial: 95, staleAfterSec: 5}} as Partial<TwinBinding>),
      ]),
      values: {'n1.temp': now(95, null)},
    });

    await waitFor(() =>
      expect(screen.getByText('viewer.staleList')).toBeInTheDocument()
    );
    expect(screen.queryByText('viewer.alarms')).toBeNull();
    expect(screen.getByText('viewer.issues.stale')).toBeInTheDocument();
    expect(screen.getByText('viewer.status.degraded')).toBeInTheDocument();
  });

  it('바깥에서 값이 바뀌면 따라 그린다', async () => {
    const {host} = await renderViewer({
      scene: scene([binding()]),
      values: {'n1.temp': now(50)},
    });
    expect(screen.queryByText('viewer.alarms')).toBeNull();

    act(() => host.setValues({'n1.temp': now(95)}));

    expect(await screen.findByText('viewer.alarms')).toBeInTheDocument();
  });

  it('바인딩이 없으면 대기 상태다', async () => {
    await renderViewer({scene: scene([])});

    expect(screen.getByText('viewer.status.idle')).toBeInTheDocument();
  });

  // 뷰어는 현장에 켜 두는 화면이라, 짐벌이 붙으면 지나가던 사람이 설비를 옮긴다.
  it('View 메뉴를 보이고 카메라가 없는 씬에서도 오류가 나지 않는다', async () => {
    await renderViewer({scene: scene([])});

    expect(screen.getByRole('button', {name: 'view.menu'})).toBeInTheDocument();
    expect(screen.queryByTestId('twin-view-active-camera')).not.toBeInTheDocument();
  });

  it('쓸 수 없으면 편집 버튼을 보이지 않는다', async () => {
    await renderViewer({scene: scene([binding()])});

    expect(screen.queryByText('viewer.edit')).not.toBeInTheDocument();
  });

  it('쓸 수 있으면 편집 버튼을 보이고, 누르면 onOpenEditor 를 부른다', async () => {
    const onOpenEditor = vi.fn();
    await renderViewer({scene: scene([binding()]), writable: true}, {}, {onOpenEditor});

    await userEvent.click(screen.getByText('viewer.edit'));

    expect(onOpenEditor).toHaveBeenCalledTimes(1);
  });

  it('onOpenEditor 가 없으면 쓸 수 있어도 편집 버튼이 없다', async () => {
    await renderViewer(
      {scene: scene([binding()]), writable: true},
      {},
      {onOpenEditor: undefined}
    );

    expect(screen.queryByText('viewer.edit')).not.toBeInTheDocument();
  });

  // 기록은 현장 값을 남기는 일이라 저작과 같은 선이다.
  it('쓸 수 없으면 기록 버튼을 보이지 않는다', async () => {
    await renderViewer({scene: scene([binding()])});

    expect(screen.queryByText('record.start')).not.toBeInTheDocument();
  });

  it('쓸 수 있으면 기록 버튼을 보이고, 누르면 기록을 만든다', async () => {
    const {host} = await renderViewer({scene: scene([binding()]), writable: true});

    await userEvent.click(screen.getByText('record.start'));

    await waitFor(() => expect(host.state.recordings).toHaveLength(1));
    expect(screen.getByText('record.stop')).toBeInTheDocument();
  });

  // 값을 쓰면 모든 화면이 바뀌므로 쓰기는 쓸 수 있을 때만이다.
  it('쓸 수 없으면 값 패널을 보기만 한다', async () => {
    await renderViewer({
      scene: scene([binding(), toggle]),
      values: {'n1.door': now(true)},
    });

    await userEvent.click(screen.getByRole('button', {name: 'values.toggle'}));

    expect(screen.getByRole('switch', {name: 'Oven · door'})).toBeChecked();
    expect(screen.getByRole('switch', {name: 'Oven · door'})).toBeDisabled();
    expect(screen.getByText('values.readOnly')).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'values.reset'})).toBeNull();
  });

  it('값을 바꾸면 채널 키로 쓰고, 처음 값으로는 받은 채널만 되돌린다', async () => {
    const writeValues = spyWriteValues();
    await renderViewer(
      {
        scene: scene([binding(), toggle]),
        writable: true,
        values: {'n1.temp': now(50, null), 'n1.door': now(false)},
      },
      {writeValues}
    );

    await userEvent.click(screen.getByRole('button', {name: 'values.toggle'}));
    await userEvent.click(screen.getByRole('switch', {name: 'Oven · door'}));
    await waitFor(() =>
      expect(writeValues).toHaveBeenLastCalledWith('scene-1', {'n1.door': true})
    );

    await userEvent.click(screen.getByRole('button', {name: 'values.reset'}));
    await waitFor(() =>
      expect(writeValues).toHaveBeenLastCalledWith('scene-1', {'n1.door': null})
    );
  });

  it('가짜 host 에 쓴 값이 스위치에 곧바로 보인다', async () => {
    const {host} = await renderViewer({
      scene: scene([binding(), toggle]),
      writable: true,
      values: {'n1.door': now(false)},
    });

    await userEvent.click(screen.getByRole('button', {name: 'values.toggle'}));
    await userEvent.click(screen.getByRole('switch', {name: 'Oven · door'}));

    expect(screen.getByRole('switch', {name: 'Oven · door'})).toBeChecked();
    await waitFor(() => expect(host.state.values['n1.door'].value).toBe(true));
    expect(screen.getByRole('switch', {name: 'Oven · door'})).toBeChecked();
  });

  it('쓰기가 실패하면 값 패널에 까닭을 보인다', async () => {
    await renderViewer(
      {scene: scene([binding(), toggle]), writable: true},
      {
        writeValues: async () => {
          throw new Error('forbidden');
        },
      }
    );

    await userEvent.click(screen.getByRole('button', {name: 'values.toggle'}));
    await userEvent.click(screen.getByRole('switch', {name: 'Oven · door'}));
    expect(
      await within(screen.getByRole('region', {name: 'values.title'})).findByRole(
        'alert'
      )
    ).toHaveTextContent('values.writeFailed');
    expect(screen.getByRole('switch', {name: 'Oven · door'})).not.toBeChecked();
  });

  it('되감기 · What-if 이 아니면 값 단추가 있고, 값 바인딩이 없으면 없다', async () => {
    const {unmount} = await renderViewer({scene: scene([binding()])});
    expect(screen.getByRole('button', {name: 'values.toggle'})).toBeInTheDocument();
    unmount();

    await renderViewer({scene: scene([])});
    expect(screen.queryByRole('button', {name: 'values.toggle'})).toBeNull();
  });

  // 각본이 움직일 채널이 없으면 열어도 고를 것이 없다 — 누르기 전에 이유를 단다.
  it('값 바인딩이 없으면 What-if 단추가 꺼져 있다', async () => {
    await renderViewer({scene: scene([]), writable: true});

    expect(screen.getByRole('button', {name: 'simulation.enter'})).toBeDisabled();
  });

  it('각본이 없으면 쓸 수 없는 사람은 What-if 를 열 수 없다', async () => {
    await renderViewer({scene: scene([binding()])});

    expect(screen.getByRole('button', {name: 'simulation.enter'})).toBeDisabled();
  });

  it('쓸 수 있으면 값 바인딩이 있을 때 What-if 를 열고, 각본을 만들면 그 각본으로 돈다', async () => {
    const {host} = await renderViewer({scene: scene([binding()]), writable: true});

    await userEvent.click(screen.getByRole('button', {name: 'simulation.enter'}));
    const dialog = await screen.findByRole('dialog', {name: 'scenario.title'});
    await userEvent.type(within(dialog).getByLabelText('scenario.name'), 'Shift');
    await userEvent.click(within(dialog).getByRole('button', {name: 'common.save'}));

    await waitFor(() => expect(host.state.scenarios).toHaveLength(1));
    expect(host.state.scenarios[0].name).toBe('Shift');
    expect(await screen.findByText('viewer.modes.simulated')).toBeInTheDocument();
  });

  // 기록 수에 한도가 있으면 기다리지 않고 비울 수 있어야 한다.
  it('쓸 수 있으면 되감기에서 고른 기록을 지우고 실시간으로 돌아온다', async () => {
    const {host} = await renderViewer({
      scene: scene([binding()]),
      writable: true,
      recordings: [RECORDING],
    });

    await userEvent.click(screen.getByText('replay.enter'));
    await userEvent.click(screen.getByRole('button', {name: 'replay.delete'}));
    const dialog = await screen.findByRole('dialog', {name: 'replay.deleteTitle'});
    await userEvent.click(within(dialog).getByRole('button', {name: 'common.delete'}));

    await waitFor(() => expect(host.state.recordings).toHaveLength(0));
    await waitFor(() =>
      expect(screen.queryByRole('button', {name: 'replay.delete'})).toBeNull()
    );
    expect(screen.getByText('viewer.modes.live')).toBeInTheDocument();
  });

  it('쓸 수 없으면 되감기에서 기록을 지울 수 없다', async () => {
    await renderViewer({scene: scene([binding()]), recordings: [RECORDING]});

    await userEvent.click(screen.getByText('replay.enter'));

    expect(screen.getByText('viewer.modes.recorded')).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'replay.delete'})).toBeNull();
  });

  // 뷰어는 토스트를 띄우지 않는다 — 이유는 화면 위 띠에 남는다.
  it('기록을 시작하지 못하면 host 의 문구로 띠에 알린다', async () => {
    const base = createFakeHost();
    await renderViewer(
      {scene: scene([binding()]), writable: true},
      {
        recordings: {
          ...base.recordings!,
          useCreateRecording: () => ({
            mutate: () => {},
            mutateAsync: () => Promise.reject(new Error('recording limit reached')),
            isPending: false,
          }),
        },
      }
    );

    await userEvent.click(screen.getByText('record.start'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'recording limit reached'
    );
  });

  describe('선택 묶음이 없을 때', () => {
    it('시나리오 묶음이 없으면 What-if 단추가 없다', async () => {
      await renderViewer(
        {scene: scene([binding()]), writable: true},
        {scenarios: undefined}
      );

      expect(screen.queryByRole('button', {name: 'simulation.enter'})).toBeNull();
      expect(screen.getByRole('button', {name: 'values.toggle'})).toBeInTheDocument();
    });

    it('녹화 묶음이 없으면 기록 · 되감기 단추가 없다', async () => {
      await renderViewer(
        {scene: scene([binding()]), writable: true, recordings: [RECORDING]},
        {recordings: undefined}
      );

      expect(screen.queryByText('record.start')).toBeNull();
      expect(screen.queryByText('replay.enter')).toBeNull();
    });
  });

  it('현장 들어가기 메뉴 — 사람이 없는 씬에서는 원점만, 1인칭 진입 시 View 메뉴가 숨는다', async () => {
    await renderViewer({scene: scene([])});
    expect(screen.getByRole('button', {name: 'view.menu'})).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', {name: 'immersive.menu'}));
    expect(
      screen.getByRole('menuitemradio', {name: 'immersive.origin'})
    ).toHaveAttribute('aria-checked', 'true');
    expect(screen.getAllByRole('menuitemradio')).toHaveLength(1);
    // 헤드셋이 없는 jsdom 에서는 VR 항목이 비활성이다.
    expect(screen.getByRole('menuitem', {name: 'immersive.enterVr'})).toHaveAttribute(
      'aria-disabled',
      'true'
    );

    await userEvent.click(screen.getByText('immersive.enterDesktop'));
    expect(screen.queryByRole('button', {name: 'view.menu'})).not.toBeInTheDocument();
    expect(screen.getByTestId('twin-immersive-badge')).toHaveTextContent(
      'immersive.originBadge'
    );
    // 캔버스가 목이라 락이 잡히지 않으므로 시작 안내가 남아 있다.
    expect(screen.getByText('immersive.overlay.start')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', {name: 'immersive.exit'}));
    expect(screen.getByRole('button', {name: 'view.menu'})).toBeInTheDocument();
    expect(screen.queryByTestId('twin-immersive-overlay')).not.toBeInTheDocument();
  });

  it('1인칭에서 포인터 락이 잡히면 시작 안내를 거두고, 풀리면 멈춤 안내를 보인다', async () => {
    await renderViewer({scene: scene([])});

    await userEvent.click(screen.getByRole('button', {name: 'immersive.menu'}));
    await userEvent.click(screen.getByText('immersive.enterDesktop'));
    expect(screen.getByText('immersive.overlay.start')).toBeInTheDocument();

    act(() => {
      canvas.props?.onImmersiveLockChange?.(true);
    });
    expect(screen.queryByTestId('twin-immersive-overlay')).not.toBeInTheDocument();
    // 락 중에도 상태 오버레이는 그대로 남는다.
    expect(screen.getByText('viewer.modes.live')).toBeInTheDocument();

    act(() => {
      canvas.props?.onImmersiveLockChange?.(false);
    });
    expect(screen.getByTestId('twin-immersive-overlay')).toBeInTheDocument();
  });

  it('VR 헤드셋으로 들어가기 — 항목 핸들러 안에서 세션을 동기로 청하고, 세션이 끝나면 돌아온다', async () => {
    const listeners = new Map<string, () => void>();
    const session = {
      addEventListener: (type: string, handler: () => void) =>
        listeners.set(type, handler),
      removeEventListener: () => {},
      end: vi.fn(async () => listeners.get('end')?.()),
    };
    let resolveSession: (value: unknown) => void = () => {};
    const requestSession = vi.fn(
      () => new Promise(resolve => (resolveSession = resolve))
    );
    Object.defineProperty(navigator, 'xr', {
      configurable: true,
      value: {
        isSessionSupported: vi.fn(async () => true),
        requestSession,
      },
    });
    try {
      await renderViewer({scene: scene([])});
      await userEvent.click(screen.getByRole('button', {name: 'immersive.menu'}));
      const item = await screen.findByRole('menuitem', {name: 'immersive.enterVr'});
      await userEvent.click(item);
      expect(requestSession).toHaveBeenCalledWith('immersive-vr', expect.anything());
      await act(async () => {
        resolveSession(session);
      });
      expect(screen.getByTestId('twin-immersive-badge')).toBeInTheDocument();
      // 데스크톱 오버레이는 VR 에 없다.
      expect(screen.queryByTestId('twin-immersive-overlay')).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', {name: 'immersive.exit'}));
      expect(screen.queryByTestId('twin-immersive-badge')).not.toBeInTheDocument();
    } finally {
      Reflect.deleteProperty(navigator, 'xr');
    }
  });

  describe('회귀 기준선', () => {
    const SCENARIO: TwinScenario = {
      id: 's1',
      name: 'Shift',
      description: '',
      spec: {
        version: 1,
        durationMs: 60_000,
        seed: 1,
        initial: {'n1::temp': 50},
        events: [],
      } as TwinScenario['spec'],
    };

    /** 시나리오 묶음은 가짜 host 의 것이고 `useUpdateScenario` 만 바꾼 host 묶음. */
    function scenariosWith(update: (vars: unknown) => Promise<unknown>) {
      const base = createFakeHost({scenarios: [SCENARIO]});
      return {
        ...base.scenarios!,
        useUpdateScenario: () => ({
          mutate: vi.fn(),
          mutateAsync: update,
          isPending: false,
        }),
      } as TwinHost['scenarios'];
    }

    it('각본 고치기 단추로 연 대화상자를 저장하면 고친 각본을 그 id 로 보낸다', async () => {
      const update = vi.fn(async () => SCENARIO);
      await renderViewer(
        {scene: scene([binding()]), writable: true, scenarios: [SCENARIO]},
        {scenarios: scenariosWith(update)}
      );

      await userEvent.click(screen.getByRole('button', {name: 'simulation.enter'}));
      expect(screen.getByText('viewer.modes.simulated')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', {name: 'scenario.edit'}));
      const dialog = await screen.findByRole('dialog', {name: 'scenario.title'});
      const name = within(dialog).getByLabelText('scenario.name');
      expect(name).toHaveValue('Shift');
      await userEvent.clear(name);
      await userEvent.type(name, 'Night');
      await userEvent.click(within(dialog).getByRole('button', {name: 'common.save'}));

      await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
      expect(update).toHaveBeenCalledWith({
        scenarioId: 's1',
        input: {name: 'Night', spec: SCENARIO.spec},
      });
      await waitFor(() =>
        expect(screen.queryByRole('dialog', {name: 'scenario.title'})).toBeNull()
      );
    });

    it('각본을 지우면 확인을 거쳐 지우고 실시간으로 돌아온다', async () => {
      const {host} = await renderViewer({
        scene: scene([binding()]),
        writable: true,
        scenarios: [SCENARIO],
      });

      await userEvent.click(screen.getByRole('button', {name: 'simulation.enter'}));
      await userEvent.click(screen.getByRole('button', {name: 'scenario.delete'}));
      const dialog = await screen.findByRole('dialog', {name: 'scenario.deleteTitle'});
      expect(host.state.scenarios).toHaveLength(1);
      await userEvent.click(
        within(dialog).getByRole('button', {name: 'common.delete'})
      );

      await waitFor(() => expect(host.state.scenarios).toHaveLength(0));
      await waitFor(() =>
        expect(screen.queryByRole('button', {name: 'scenario.delete'})).toBeNull()
      );
      expect(screen.getByText('viewer.modes.live')).toBeInTheDocument();
    });

    // 캔버스에 선택 강조를 넘기지 않는다. 고른 노드는 옆 칸의 읽기로만 보인다.
    it('상태 덮개나 캔버스에서 노드를 고르면 옆 칸에 그 노드의 읽기를 보이고, 닫기로 걷는다', async () => {
      await renderViewer({scene: scene([binding()]), values: {'n1.temp': now(95)}});
      expect(screen.queryByRole('region', {name: 'Oven'})).toBeNull();

      await userEvent.click(screen.getByRole('button', {name: /Oven/}));

      const panel = screen.getByRole('region', {name: 'Oven'});
      expect(within(panel).getByText('temp')).toBeInTheDocument();
      expect(within(panel).getByText('95')).toBeInTheDocument();
      expect(canvas.props?.selectedIds).toBeUndefined();

      await userEvent.click(within(panel).getByRole('button', {name: 'viewer.close'}));
      expect(screen.queryByRole('region', {name: 'Oven'})).toBeNull();

      act(() => canvas.props?.onSelect?.('n1', false));
      expect(screen.getByRole('region', {name: 'Oven'})).toBeInTheDocument();
      act(() => canvas.props?.onSelect?.(null, false));
      expect(screen.queryByRole('region', {name: 'Oven'})).toBeNull();
    });

    it('알림 띠의 닫기 단추가 띠를 걷는다', async () => {
      const base = createFakeHost();
      await renderViewer(
        {scene: scene([binding()]), writable: true},
        {
          recordings: {
            ...base.recordings!,
            useCreateRecording: () => ({
              mutate: () => {},
              mutateAsync: () => Promise.reject(new Error('recording limit reached')),
              isPending: false,
            }),
          },
        }
      );
      await userEvent.click(screen.getByText('record.start'));
      const alert = await screen.findByRole('alert');

      await userEvent.click(within(alert).getByRole('button', {name: 'common.close'}));

      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('값으로 노드의 상태 발광과 움직임을 계산해 캔버스에 넘긴다', async () => {
      const node = (id: string, builderId: string) => ({
        id,
        name: id,
        source: {kind: 'parametric', builderId, params: {}},
      });
      const channel = (
        nodeId: string,
        slot: string,
        rules: Record<string, number>,
        target: Record<string, unknown> = {initial: 0}
      ) =>
        ({
          id: `${nodeId}-${slot}`,
          nodeId,
          slot,
          kind: 'value',
          key: `${nodeId}.${slot}`,
          target,
          rules,
        }) as TwinBinding;
      const gauge = {min: 0, max: 10};
      await renderViewer({
        scene: fakeScene({
          document: {
            version: 2,
            units: 'meter',
            nodes: [
              node('belt-1', 'conveyor-belt'),
              node('agv-1', 'agv-cart'),
              node('agv-2', 'agv-cart'),
              node('arm-1', 'cobot-arm'),
              node('oven-1', 'machine-cabinet'),
              node('fan-1', 'machine-cabinet'),
              node('tank-1', 'machine-cabinet'),
              node('idle-1', 'machine-cabinet'),
            ],
          } as never,
          bindings: [
            channel('belt-1', 'speed', {min: 0, max: 100, alarmAbove: 95}),
            channel('agv-1', 'position', gauge),
            channel('agv-2', 'position', gauge),
            channel('arm-1', 'j1', {}),
            channel('oven-1', 'temp', {warnAbove: 70}),
            channel('oven-1', 'pressure', {alarmAbove: 90}),
            channel('fan-1', 'temp', {warnAbove: 70}),
            channel(
              'tank-1',
              'level',
              {alarmAbove: 90},
              {initial: 95, staleAfterSec: 5}
            ),
          ],
        }),
        values: {
          'belt-1.speed': now(50),
          'agv-1.position': now(0.25),
          'agv-2.position': now(0),
          'arm-1.j1': now(45.3),
          'oven-1.temp': now(80),
          'oven-1.pressure': now(95),
          'fan-1.temp': now(80),
          'tank-1.level': now(95, null),
        },
      });

      // 끊긴 채널은 마지막 값(알람)이 아니라 모름(발광 없음)이다.
      await waitFor(() => expect(canvas.props?.statusEmissive?.['tank-1']).toBe(0));
      expect(canvas.props?.statusEmissive).toEqual({
        'belt-1': 0x16a34a,
        'agv-1': 0,
        'agv-2': 0,
        'arm-1': 0,
        'oven-1': 0xef4444,
        'fan-1': 0xf59e0b,
        'tank-1': 0,
      });
      expect(canvas.props?.animation).toEqual({
        'belt-1': {flow: 1},
        'agv-1': {flow: 0, travel: 2.5},
        // 값이 0 이어도 travel 을 물린 노드는 기록이 있다(순찰과 갈린다).
        'agv-2': {flow: 0, travel: 0},
        'arm-1': {params: {j1: 45.5}, flow: 0},
      });
    });

    it('되감기의 재생 · 반복 · 배속 단추가 재생 상태를 바꾼다', async () => {
      replay.durationMs = 60_000;
      await renderViewer({scene: scene([binding()]), recordings: [RECORDING]});

      await userEvent.click(screen.getByText('replay.enter'));
      expect(await screen.findByText('0:00 / 1:00')).toBeInTheDocument();
      expect(screen.getByRole('button', {name: 'replay.loop'})).toHaveAttribute(
        'aria-pressed',
        'false'
      );

      await userEvent.click(screen.getByRole('button', {name: 'replay.loop'}));
      expect(screen.getByRole('button', {name: 'replay.loop'})).toHaveAttribute(
        'aria-pressed',
        'true'
      );

      await userEvent.click(screen.getByRole('combobox', {name: 'replay.speed'}));
      await userEvent.click(await screen.findByRole('option', {name: '2×'}));
      expect(screen.getByRole('combobox', {name: 'replay.speed'})).toHaveTextContent(
        '2×'
      );

      // 재생 중의 프레임은 굴리지 않는다(위치는 0 에 머문다).
      vi.stubGlobal(
        'requestAnimationFrame',
        vi.fn(() => 1)
      );
      vi.stubGlobal('cancelAnimationFrame', vi.fn());
      await userEvent.click(screen.getByRole('button', {name: 'replay.play'}));
      expect(screen.getByRole('button', {name: 'replay.pause'})).toBeInTheDocument();
      expect(requestAnimationFrame).toHaveBeenCalled();

      await userEvent.click(screen.getByRole('button', {name: 'replay.pause'}));
      expect(screen.getByRole('button', {name: 'replay.play'})).toBeInTheDocument();
    });
  });
});

describe('TwinViewer — 모델 목록', () => {
  it('주소가 목록과 무관하다고 알린 host 에서는 모델 목록을 한 번도 읽지 않는다', async () => {
    const {useModels, models} = countedModels(true);

    await renderViewer({scene: scene([])}, {models});

    expect(useModels).not.toHaveBeenCalled();
    expect(canvas.props?.modelContentUrl).toBeTypeOf('function');
  });

  it('알리지 않은 host 에서는 모델 목록을 읽는다(목록이 바뀌면 주소를 다시 묻는다)', async () => {
    const {useModels, models} = countedModels(undefined);

    await renderViewer({scene: scene([])}, {models});

    expect(useModels).toHaveBeenCalled();
  });
});
