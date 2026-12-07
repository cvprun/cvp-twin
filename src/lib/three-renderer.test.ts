import {describe, expect, it, vi} from 'vitest';

import {
  configureRenderer,
  driveControls,
  type ConfigurableRenderer,
} from '@/lib/three-renderer';

// jsdom 에 WebGL 컨텍스트가 없어 컴포넌트를 렌더링해서는 렌더러 설정을 볼 수 없다.
// 값 세 개를 얹는 일이라 스텁으로 확인한다.
describe('configureRenderer', () => {
  const THREE = {
    PCFSoftShadowMap: 2,
    ACESFilmicToneMapping: 4,
    SRGBColorSpace: 'srgb',
  } as unknown as Parameters<typeof configureRenderer>[0];

  function renderer(): ConfigurableRenderer {
    return {
      shadowMap: {enabled: false, type: 0},
      toneMapping: 0,
      toneMappingExposure: 0,
      outputColorSpace: '',
    };
  }

  it('기본값은 그림자·톤매핑을 켜지 않는다', () => {
    const r = renderer();
    configureRenderer(THREE, r, {});
    expect(r.shadowMap.enabled).toBe(false);
    expect(r.toneMapping).toBe(0);
    expect(r.outputColorSpace).toBe('srgb');
  });

  it('그림자를 켜면 소프트 섀도 맵이 선다', () => {
    const r = renderer();
    configureRenderer(THREE, r, {shadows: true});
    expect(r.shadowMap.enabled).toBe(true);
    expect(r.shadowMap.type).toBe(2);
  });

  it('aces 는 필름 톤 커브와 노출 1 을 건다', () => {
    const r = renderer();
    configureRenderer(THREE, r, {toneMapping: 'aces'});
    expect(r.toneMapping).toBe(4);
    expect(r.toneMappingExposure).toBe(1);
  });
});

describe('driveControls', () => {
  function controls(enabled: boolean) {
    return {enabled, update: vi.fn()};
  }

  it('켜져 있으면 갱신한다', () => {
    const c = controls(true);
    driveControls(c);
    expect(c.update).toHaveBeenCalledTimes(1);
  });

  // three 의 `OrbitControls.update()` 에는 `enabled` 가드가 없다. 조건 없이 부르면
  // 1인칭 리그가 세운 카메라를 매 프레임 궤도 자리로 되돌려, 포인터 락만 잡히고
  // 화면은 진입 전 그대로인 것처럼 보인다.
  it('꺼져 있으면 갱신하지 않는다', () => {
    const c = controls(false);
    driveControls(c);
    expect(c.update).not.toHaveBeenCalled();
  });

  it('컨트롤이 없어도 예외를 던지지 않는다', () => {
    expect(() => driveControls(undefined)).not.toThrow();
  });
});
