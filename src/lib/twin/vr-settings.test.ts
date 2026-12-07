import {afterEach, describe, expect, it, vi} from 'vitest';

import {
  clampEyeLift,
  clampTwinVrSettings,
  EYE_LIFT_MAX,
  EYE_LIFT_MIN,
  loadTwinVrSettings,
  saveTwinVrSettings,
  TWIN_VR_DEFAULTS,
} from '@/lib/twin/vr-settings';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('clampTwinVrSettings', () => {
  it('fills defaults for anything that is not an object', () => {
    expect(clampTwinVrSettings(null)).toEqual(TWIN_VR_DEFAULTS);
    expect(clampTwinVrSettings('x')).toEqual(TWIN_VR_DEFAULTS);
  });

  it('drops unknown keys and wrong types, rounds snap to 15° and clamps speed', () => {
    expect(
      clampTwinVrSettings({smooth: 'yes', snapDeg: 52, speed: 9, extra: 1})
    ).toEqual({smooth: false, snapDeg: 45, speed: 3, shadows: true, eyeLift: 0});
    expect(clampTwinVrSettings({snapDeg: 500, speed: 0.1, smooth: true})).toEqual({
      smooth: true,
      snapDeg: 90,
      speed: 0.5,
      shadows: true,
      eyeLift: 0,
    });
  });
});

describe('load/save', () => {
  it('round-trips through localStorage, storing only non-default keys', () => {
    saveTwinVrSettings({
      smooth: true,
      snapDeg: 30,
      speed: 1.4,
      shadows: true,
      eyeLift: 0,
    });
    expect(JSON.parse(localStorage.getItem('cvp.twin.vr') ?? '{}')).toEqual({
      smooth: true,
    });
    expect(loadTwinVrSettings()).toEqual({
      smooth: true,
      snapDeg: 30,
      speed: 1.4,
      shadows: true,
      eyeLift: 0,
    });
  });

  it('removes the entry when everything is default', () => {
    localStorage.setItem('cvp.twin.vr', '{"smooth":true}');
    saveTwinVrSettings({...TWIN_VR_DEFAULTS});
    expect(localStorage.getItem('cvp.twin.vr')).toBeNull();
  });

  it('falls back to defaults on corrupt or unavailable storage', () => {
    localStorage.setItem('cvp.twin.vr', '{not json');
    expect(loadTwinVrSettings()).toEqual(TWIN_VR_DEFAULTS);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(loadTwinVrSettings()).toEqual(TWIN_VR_DEFAULTS);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => saveTwinVrSettings({...TWIN_VR_DEFAULTS, smooth: true})).not.toThrow();
  });
});

describe('clampEyeLift', () => {
  it('한 칸(0.05 m) 단위로 맞추고 위아래를 자른다', () => {
    expect(clampEyeLift(0.13)).toBeCloseTo(0.15);
    expect(clampEyeLift(9)).toBeCloseTo(EYE_LIFT_MAX);
    expect(clampEyeLift(-9)).toBeCloseTo(EYE_LIFT_MIN);
  });

  it('보정값은 저장에서 살아남는다 — 기기마다 다른 값이다', () => {
    saveTwinVrSettings({...TWIN_VR_DEFAULTS, eyeLift: 0.2});
    expect(JSON.parse(localStorage.getItem('cvp.twin.vr') ?? '{}')).toEqual({
      eyeLift: 0.2,
    });
    expect(loadTwinVrSettings().eyeLift).toBeCloseTo(0.2);
  });
});
