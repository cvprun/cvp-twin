import * as THREE from 'three';
import {describe, expect, it} from 'vitest';

import {
  THUMBNAIL_MIME,
  THUMBNAIL_QUALITY,
  THUMBNAIL_SIZE,
  thumbnailCamera,
} from '@/lib/twin/asset-thumbnail';
import {THUMBNAIL_STYLE} from '@/lib/twin/thumbnail-style';

const RAD2DEG = 180 / Math.PI;

function lengthOf(v: readonly [number, number, number]): number {
  return Math.hypot(v[0], v[1], v[2]);
}

/** 오프셋에서 방위(수평 회전)와 고도(수평면에서의 올려본각)를 되뽑는다. */
function anglesOf(v: readonly [number, number, number]) {
  const horizontal = Math.hypot(v[0], v[2]);
  return {
    azimuth: Math.atan2(v[0], v[2]) * RAD2DEG,
    elevation: Math.atan2(v[1], horizontal) * RAD2DEG,
  };
}

describe('thumbnailCamera', () => {
  // 정면·평면도로 굽으면 컨베이어와 가드레일이 똑같은 가로 막대가 되어
  // 카드만 보고 구별할 수 없다. 3/4 뷰가 이 기능의 요점이다.
  it('frames every asset from the same three-quarter angle', () => {
    for (const bbox of [
      {w: 1, h: 1, d: 1},
      {w: 6.12, h: 0.965, d: 0.76}, // 벨트 컨베이어
      {w: 0.982, h: 5, d: 0.6}, // 기둥
      {w: 4, h: 0.016, d: 3}, // 바닥 구역
    ]) {
      const {azimuth, elevation} = anglesOf(thumbnailCamera(bbox).offset);
      expect(azimuth).toBeCloseTo(45, 6);
      expect(elevation).toBeCloseTo(30, 6);
    }
  });

  // 같은 입력이 같은 그림을 내야 재생성 전후를 비교할 수 있다.
  it('is deterministic', () => {
    const bbox = {w: 2.4, h: 4.84, d: 2.4};
    expect(thumbnailCamera(bbox)).toEqual(thumbnailCamera(bbox));
  });

  // 거리가 크기를 따라가지 않으면 큰 설비는 잘리고 작은 설비는 점이 된다.
  it('scales the distance with the bounding diagonal', () => {
    const small = thumbnailCamera({w: 1, h: 1, d: 1});
    const large = thumbnailCamera({w: 2, h: 2, d: 2});
    expect(large.distance / small.distance).toBeCloseTo(2, 6);
  });

  it('keeps the offset length equal to the reported distance', () => {
    const view = thumbnailCamera({w: 3, h: 1.5, d: 0.8});
    expect(lengthOf(view.offset)).toBeCloseTo(view.distance, 9);
  });

  // 화각 안에 반지름이 들어와야 실루엣이 잘리지 않는다. 여백까지 감안하면
  // 거리는 radius / sin(fov/2) 보다 커야 한다.
  it('pulls back far enough to fit the bounding sphere', () => {
    const bbox = {w: 4, h: 3, d: 2};
    const view = thumbnailCamera(bbox);
    const radius = Math.hypot(bbox.w, bbox.h, bbox.d) / 2;
    const halfFov = ((view.fov / 2) * Math.PI) / 180;
    expect(view.distance).toBeGreaterThan(radius / Math.sin(halfFov));
  });

  // 크기가 0 이면 카메라가 대상 위에 겹쳐 검은 그림이 나온다. 빈 지오메트리나
  // bbox 를 못 잰 행이 실제로 들어온다.
  it('never puts the camera on top of a degenerate asset', () => {
    for (const bbox of [{}, {w: 0, h: 0, d: 0}, {w: -1, h: Number.NaN, d: undefined}]) {
      expect(thumbnailCamera(bbox).distance).toBeGreaterThan(0);
    }
  });
});

describe('thumbnailCamera — the box stays in the frame', () => {
  /** Projects the eight corners of a box centred on the origin and returns the largest |NDC| coordinate. */
  function widestCorner(bbox: {w: number; h: number; d: number}): number {
    const view = thumbnailCamera(bbox);
    const {near, far} = THUMBNAIL_STYLE.camera;
    const camera = new THREE.PerspectiveCamera(view.fov, 1, near, far);
    camera.position.set(...view.offset);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    let widest = 0;
    for (const x of [-bbox.w / 2, bbox.w / 2]) {
      for (const y of [-bbox.h / 2, bbox.h / 2]) {
        for (const z of [-bbox.d / 2, bbox.d / 2]) {
          const corner = new THREE.Vector3(x, y, z).project(camera);
          widest = Math.max(widest, Math.abs(corner.x), Math.abs(corner.y));
        }
      }
    }
    return widest;
  }

  it.each([
    ['a cube', {w: 1, h: 1, d: 1}],
    ['a flat slab', {w: 20, h: 0.1, d: 12}],
    ['a long conveyor', {w: 30, h: 1, d: 0.8}],
    ['a tall tower', {w: 0.5, h: 12, d: 0.5}],
    ['an empty asset', {w: 0, h: 0, d: 0}],
  ])('keeps every corner of %s inside the frame', (_name, bbox) => {
    expect(widestCorner(bbox)).toBeLessThanOrEqual(1);
  });
});

describe('output settings', () => {
  // 워커가 image/webp 만 받는다. 여기서 다른 형식을 구우면 업로드가 415 로 막힌다.
  it('bakes webp at a size the upload route accepts', () => {
    expect(THUMBNAIL_MIME).toBe('image/webp');
    expect(THUMBNAIL_SIZE).toBe(256);
    expect(THUMBNAIL_QUALITY).toBeGreaterThan(0.8);
    expect(THUMBNAIL_QUALITY).toBeLessThanOrEqual(1);
  });
});
