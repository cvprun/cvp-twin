import {describe, expect, it} from 'vitest';

import type {Vec3} from '@/lib/modeler/types';

import {
  TWIN_DEFAULT_FOV,
  easeInOut,
  fitView,
  frameDistance,
  interpolateView,
  presetView,
} from '@/lib/twin/view-presets';

import type {CameraView} from '@/lib/twin/view-camera';

function expectVec(actual: Vec3, expected: Vec3, digits = 6) {
  actual.forEach((v, i) => expect(v).toBeCloseTo(expected[i], digits));
}

describe('frameDistance', () => {
  it('종횡비 1 에서는 thumbnailCamera 와 같은 수식이다', () => {
    const radius = 2;
    const expected = (radius / Math.sin((45 * Math.PI) / 360)) * 1.08;
    expect(frameDistance(radius, 45, 1)).toBeCloseTo(expected);
  });

  it('세로로 긴 뷰포트(aspect < 1)에서는 더 멀어진다', () => {
    expect(frameDistance(2, 45, 0.5)).toBeGreaterThan(frameDistance(2, 45, 1));
  });

  it('가로로 긴 뷰포트에서는 세로 화각이 결정한다', () => {
    expect(frameDistance(2, 45, 2)).toBeCloseTo(frameDistance(2, 45, 1));
  });

  it('반지름 0 에서도 유한하다', () => {
    expect(Number.isFinite(frameDistance(0, 45, 1))).toBe(true);
  });
});

describe('presetView', () => {
  const center: Vec3 = [1, 2, 3];

  it('top 은 중심 바로 위에서 약간 비껴 본다', () => {
    const view = presetView('top', false, center, 10);
    expect(view.eye[0]).toBe(1);
    expect(view.eye[1]).toBeCloseTo(12);
    expect(view.eye[2]).toBeCloseTo(3 + 1.2);
    expectVec(view.target, center);
    expectVec(view.up, [0, 1, 0]);
    expect(view.fov).toBe(TWIN_DEFAULT_FOV);
  });

  it('opposite 는 부호를 뒤집는다', () => {
    expect(presetView('top', true, center, 10).eye[1]).toBeCloseTo(-8);
    expect(presetView('front', true, center, 10).eye[2]).toBeCloseTo(-7);
    expect(presetView('side', true, center, 10).eye[0]).toBeCloseTo(-9);
  });

  it('front 는 +Z, side 는 +X 에서 본다', () => {
    expectVec(presetView('front', false, center, 10).eye, [1, 2, 13]);
    expectVec(presetView('side', false, center, 10).eye, [11, 2, 3]);
  });
});

describe('fitView', () => {
  it('보는 방향을 유지한 채 거리만 맞춘다', () => {
    const view = fitView([0, 0, -1], [0, 0, 0], 5);
    expectVec(view.eye, [0, 0, 5]);
    expectVec(view.target, [0, 0, 0]);
  });

  it('방향이 없으면 기본 3/4 뷰 방향을 쓴다', () => {
    const view = fitView([0, 0, 0], [0, 0, 0], 5);
    expect(view.eye[0]).toBeGreaterThan(0);
    expect(view.eye[1]).toBeGreaterThan(0);
    expect(view.eye[2]).toBeGreaterThan(0);
    expect(Math.hypot(...view.eye)).toBeCloseTo(5);
  });
});

describe('interpolateView', () => {
  const a: CameraView = {eye: [0, 0, 0], target: [1, 0, 0], up: [0, 1, 0], fov: 45};
  const b: CameraView = {eye: [10, 0, 0], target: [1, 5, 0], up: [1, 0, 0], fov: 25};

  it('양 끝은 입력과 같다', () => {
    expect(interpolateView(a, b, 0)).toEqual(a);
    const end = interpolateView(a, b, 1);
    expectVec(end.eye, b.eye);
    expectVec(end.target, b.target);
    expectVec(end.up, b.up);
    expect(end.fov).toBe(b.fov);
  });

  it('중간의 up 은 단위 길이다', () => {
    const mid = interpolateView(a, b, 0.5);
    expect(Math.hypot(...mid.up)).toBeCloseTo(1);
    expect(mid.fov).toBeCloseTo(35);
  });

  it('반대 방향 up 을 섞어 0 이 되면 도착 up 을 쓴다', () => {
    const flipped: CameraView = {...b, up: [0, -1, 0]};
    expectVec(interpolateView(a, flipped, 0.5).up, [0, -1, 0]);
  });

  it('easeInOut 은 0·1 을 고정하고 중간이 0.5 다', () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBeCloseTo(0.5);
    expect(easeInOut(2)).toBe(1);
  });
});
