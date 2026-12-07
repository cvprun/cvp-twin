import {afterEach, describe, expect, it, vi} from 'vitest';

import {
  isImmersiveArSupported,
  isImmersiveVrSupported,
  requestImmersiveSession,
  XR_SESSION_OPTIONS,
} from '@/lib/xr/session';

function installXr(value: unknown) {
  Object.defineProperty(navigator, 'xr', {
    value,
    configurable: true,
    writable: true,
  });
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'xr');
});

describe('isImmersiveVrSupported', () => {
  it('is false on a browser with no WebXR at all', async () => {
    await expect(isImmersiveVrSupported()).resolves.toBe(false);
  });

  it('passes the browser answer through', async () => {
    installXr({isSessionSupported: vi.fn(async () => true)});
    await expect(isImmersiveVrSupported()).resolves.toBe(true);

    installXr({isSessionSupported: vi.fn(async () => false)});
    await expect(isImmersiveVrSupported()).resolves.toBe(false);
  });

  it('asks about the immersive mode, not any session', async () => {
    const isSessionSupported = vi.fn(async () => true);
    installXr({isSessionSupported});
    await isImmersiveVrSupported();
    expect(isSessionSupported).toHaveBeenCalledWith('immersive-vr');
  });

  it('treats a refused question as unsupported', async () => {
    installXr({
      isSessionSupported: vi.fn(async () => {
        throw new Error('permissions policy');
      }),
    });
    await expect(isImmersiveVrSupported()).resolves.toBe(false);
  });
});

describe('isImmersiveArSupported', () => {
  it('asks about the passthrough mode', async () => {
    const isSessionSupported = vi.fn(async () => true);
    installXr({isSessionSupported});
    await expect(isImmersiveArSupported()).resolves.toBe(true);
    expect(isSessionSupported).toHaveBeenCalledWith('immersive-ar');
  });
});

describe('requestImmersiveSession', () => {
  it('is null without WebXR', async () => {
    await expect(requestImmersiveSession()).resolves.toBeNull();
  });

  it('asks for the floor and layers as optional features only', async () => {
    const session = {} as XRSession;
    const requestSession = vi.fn(async () => session);
    installXr({requestSession});

    await expect(requestImmersiveSession()).resolves.toBe(session);
    expect(requestSession).toHaveBeenCalledWith('immersive-vr', XR_SESSION_OPTIONS);
    expect(XR_SESSION_OPTIONS.requiredFeatures).toBeUndefined();
    expect(XR_SESSION_OPTIONS.optionalFeatures).toEqual(['local-floor', 'layers']);
  });

  it('opens the passthrough mode when asked', async () => {
    const requestSession = vi.fn(async () => ({}) as XRSession);
    installXr({requestSession});
    await requestImmersiveSession('immersive-ar');
    expect(requestSession).toHaveBeenCalledWith('immersive-ar', XR_SESSION_OPTIONS);
  });

  it('calls the browser before yielding, so a click handler keeps its activation', () => {
    const requestSession = vi.fn(() => new Promise<XRSession>(() => {}));
    installXr({requestSession});
    void requestImmersiveSession();
    // `await` 뒤가 아니라 호출 즉시 — 활성화 창은 핸들러가 돌아온 뒤에도 잠시
    // 남지만, 그 안에서 three 를 불러오는 쪽이 이 호출보다 앞에 서면 안 된다.
    expect(requestSession).toHaveBeenCalledTimes(1);
  });

  it('is null when the person cancels', async () => {
    installXr({
      requestSession: vi.fn(async () => {
        throw new Error('cancelled');
      }),
    });
    await expect(requestImmersiveSession()).resolves.toBeNull();
  });
});
