import {act, renderHook, waitFor} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';

import type {TwinNode} from '@/lib/twin/document';
import {TWIN_VR_DEFAULTS, type TwinVrSettings} from '@/lib/twin/vr-settings';
import {useTwinSite, type TwinSiteOptions} from '@/viewer/hooks/useTwinSite';

const PERSON = {
  id: 'p1',
  name: '작업자',
  visible: true,
  source: {kind: 'parametric', builderId: 'supervisor', params: {}},
} as TwinNode;

afterEach(() => {
  Reflect.deleteProperty(navigator, 'xr');
  vi.restoreAllMocks();
});

/** 캔버스는 기본으로 잇지 않는다(`ref` 가 `null`, 리그가 없다). */
function renderSite(options: Partial<TwinSiteOptions> = {}) {
  return renderHook(() =>
    useTwinSite({nodes: [], bindings: [], canvasRef: {current: null}, ...options})
  );
}

/** 헤드셋이 있는 브라우저. 세션 요청은 시험이 풀 때까지 기다린다. */
function stubXr() {
  let resolveSession: (session: unknown) => void = () => {};
  const requestSession = vi.fn(
    () => new Promise(resolve => (resolveSession = resolve))
  );
  Object.defineProperty(navigator, 'xr', {
    configurable: true,
    value: {isSessionSupported: vi.fn(async () => true), requestSession},
  });
  return {requestSession, resolve: (session: unknown) => resolveSession(session)};
}

const SESSION = Object.assign(new EventTarget(), {end: async () => {}});

describe('useTwinSite', () => {
  it('VR 은 들어가기 처리기 안에서 await 앞에 세션을 청하고, 세션이 열리면 몰입한다', async () => {
    const xr = stubXr();
    const onEnter = vi.fn();
    const {result} = renderSite({onEnter});
    await waitFor(() => expect(result.current.menu.xrSupported).toBe(true));

    act(() => {
      result.current.enter('vr');
      // 같은 처리기 안에서 곧바로 청했다(사용자 활성화가 살아 있는 동안).
      expect(xr.requestSession).toHaveBeenCalledWith('immersive-vr', expect.anything());
    });
    expect(onEnter).toHaveBeenCalledTimes(1);
    expect(result.current.immersive).toBeNull();

    await act(async () => xr.resolve(SESSION));
    expect(result.current.immersive).toEqual({
      mode: 'vr',
      avatarId: null,
      follow: false,
    });
    expect(result.current.canvas.xrSession).toBe(SESSION);
    // 데스크톱 덮개는 VR 에 없다.
    expect(result.current.overlay).toBeNull();

    act(() => result.current.canvas.onImmersiveExit());
    expect(result.current.immersive).toBeNull();
    expect(result.current.canvas.xrSession).toBeNull();
  });

  it('VR 세션을 열지 못하면 그대로 남는다', async () => {
    const xr = stubXr();
    const {result} = renderSite();
    await waitFor(() => expect(result.current.menu.xrSupported).toBe(true));

    act(() => result.current.enter('vr'));
    await act(async () => xr.resolve(null));

    expect(result.current.immersive).toBeNull();
  });

  it('데스크톱 1인칭은 락 전에 시작, 락이 풀리면 일시정지 덮개를 내고 나가면 비운다', () => {
    const {result} = renderSite({nodes: [PERSON]});
    expect(result.current.menu.spawnChoice).toBe('p1');

    act(() => result.current.enter('desktop'));
    expect(result.current.immersive).toEqual({
      mode: 'desktop',
      avatarId: 'p1',
      follow: false,
    });
    expect(result.current.overlay?.phase).toBe('start');

    act(() => result.current.canvas.onImmersiveLockChange(true));
    expect(result.current.overlay).toBeNull();
    act(() => result.current.canvas.onImmersiveLockChange(false));
    expect(result.current.overlay?.phase).toBe('paused');

    // 캔버스의 리그가 없으면 곧바로 비운다.
    act(() => result.current.leave());
    expect(result.current.immersive).toBeNull();
    expect(result.current.overlay).toBeNull();
  });

  it('리그가 있으면 나가기 · 다시 잡기를 리그에 맡긴다', () => {
    const api = {leave: vi.fn(), requestPointerLock: vi.fn()};
    const {result} = renderSite({canvasRef: {current: {immersive: api}}});
    act(() => result.current.enter('desktop'));

    act(() => result.current.overlay?.onResume());
    act(() => result.current.menu.onExit());

    expect(api.requestPointerLock).toHaveBeenCalledTimes(1);
    expect(api.leave).toHaveBeenCalledTimes(1);
    expect(result.current.immersive).not.toBeNull();
  });

  it('캔버스는 있으나 리그가 서기 전이면 다시 잡기는 아무 일도 없고 나가기는 곧바로 비운다', () => {
    const {result} = renderSite({canvasRef: {current: {immersive: null}}});
    act(() => result.current.enter('desktop'));

    act(() => result.current.overlay?.onResume());
    expect(result.current.overlay?.phase).toBe('start');
    act(() => result.current.menu.onExit());

    expect(result.current.immersive).toBeNull();
  });

  it('시작 위치 · 따라가기를 고르고, 손목 패널의 따라가기는 몰입 상태도 바꾼다', () => {
    const {result} = renderSite({nodes: [PERSON]});

    act(() => result.current.menu.onSpawnChoice(null));
    act(() => result.current.menu.onFollowChange(true));
    act(() => result.current.enter('desktop'));
    expect(result.current.immersive).toEqual({
      mode: 'desktop',
      avatarId: null,
      follow: true,
    });

    act(() => result.current.canvas.onImmersiveFollowChange(false));
    expect(result.current.immersive?.follow).toBe(false);
    expect(result.current.menu.follow).toBe(false);
  });

  it('VR 설정은 uncontrolled 면 안에서 바꾸고 알리며, 저장소를 만지지 않는다', () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem');
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const onVrSettingsChange = vi.fn();
    const {result} = renderSite({onVrSettingsChange});
    expect(result.current.canvas.vrSettings).toEqual(TWIN_VR_DEFAULTS);

    act(() => result.current.canvas.onVrSettingsChange({smooth: true}));

    const next = {...TWIN_VR_DEFAULTS, smooth: true};
    expect(result.current.canvas.vrSettings).toEqual(next);
    expect(onVrSettingsChange).toHaveBeenCalledWith(next);
    expect(getItem).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
  });

  it('VR 설정이 controlled 면 받은 값을 그대로 쓰고 바뀐 설정 전체를 알린다', () => {
    const given: TwinVrSettings = {...TWIN_VR_DEFAULTS, speed: 2};
    const onVrSettingsChange = vi.fn();
    const {result} = renderSite({vrSettings: given, onVrSettingsChange});

    act(() => result.current.canvas.onVrSettingsChange({eyeLift: 0.1}));

    expect(onVrSettingsChange).toHaveBeenCalledWith({...given, eyeLift: 0.1});
    expect(result.current.canvas.vrSettings).toBe(given);
  });
});
