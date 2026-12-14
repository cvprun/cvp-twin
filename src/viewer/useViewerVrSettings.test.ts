import {act, renderHook} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';

import {TWIN_VR_DEFAULTS} from '@/lib/twin/vr-settings';
import {useViewerVrSettings} from '@/viewer/useViewerVrSettings';

const KEY = 'cvp.twin.vr';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('useViewerVrSettings', () => {
  it('설정을 받지 않으면 기기에 남긴 설정으로 시작하고, 기본값과 다른 키만 남긴다', () => {
    localStorage.setItem(KEY, JSON.stringify({smooth: true}));
    const onVrSettingsChange = vi.fn();
    const {result} = renderHook(() => useViewerVrSettings({onVrSettingsChange}));

    expect(result.current.vrSettings).toBeUndefined();
    expect(result.current.defaultVrSettings).toEqual({
      ...TWIN_VR_DEFAULTS,
      smooth: true,
    });

    const next = {...TWIN_VR_DEFAULTS, smooth: true, speed: 2};
    act(() => result.current.onVrSettingsChange(next));
    expect(localStorage.getItem(KEY)).toBe(JSON.stringify({smooth: true, speed: 2}));
    expect(onVrSettingsChange).toHaveBeenCalledWith(next);

    // 모두 기본값이면 키를 지운다.
    act(() => result.current.onVrSettingsChange(TWIN_VR_DEFAULTS));
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('설정을 받으면 저장소를 읽지도 쓰지도 않는다', () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem');
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const given = {...TWIN_VR_DEFAULTS, snapDeg: 45};
    const {result} = renderHook(() => useViewerVrSettings({vrSettings: given}));

    act(() => result.current.onVrSettingsChange({...given, snapDeg: 60}));

    expect(result.current.vrSettings).toBe(given);
    expect(getItem).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
  });
});
