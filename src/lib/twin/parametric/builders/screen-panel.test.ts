import {describe, expect, it} from 'vitest';

import {defaultParams, resolveParams} from '@/lib/twin/parametric';
import {meshBounds} from '@/lib/twin/parametric/mesh';
import type {
  ParametricBuilder,
  ParamValues,
  ScreenRect,
  Vec3,
} from '@/lib/twin/parametric/types';

import displayPanel from '@/lib/twin/parametric/builders/display-panel';
import hmiPanel from '@/lib/twin/parametric/builders/hmi-panel';
import kiosk from '@/lib/twin/parametric/builders/kiosk';
import {
  ASPECT_OPTIONS,
  aspectRatio,
  panelPlace,
} from '@/lib/twin/parametric/builders/screen-panel';
import videoWall from '@/lib/twin/parametric/builders/video-wall';

const SCREEN_BUILDERS = [displayPanel, videoWall, kiosk, hmiPanel];

function build(builder: ParametricBuilder, overrides: ParamValues = {}) {
  return builder.build(
    resolveParams(builder, {...defaultParams(builder), ...overrides})
  );
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function normalOf(rect: ScreenRect): Vec3 {
  return cross(rect.right, rect.up);
}

function screensOf(builder: ParametricBuilder, overrides: ParamValues = {}) {
  const screens = build(builder, overrides).screens ?? [];
  expect(screens.length, `${builder.id} 화면 없음`).toBeGreaterThan(0);
  return screens;
}

describe('화면 패널 빌더 공통', () => {
  it.each(SCREEN_BUILDERS.map(builder => [builder.id, builder] as const))(
    '%s 의 화면 사각형이 규약을 지킨다',
    (_id, builder) => {
      const mesh = build(builder);
      const bounds = meshBounds(mesh);
      for (const rect of mesh.screens ?? []) {
        expect(rect.width).toBeGreaterThan(0);
        expect(rect.height).toBeGreaterThan(0);
        expect(Math.hypot(...rect.right)).toBeCloseTo(1, 5);
        expect(Math.hypot(...rect.up)).toBeCloseTo(1, 5);
        expect(Math.abs(dot(rect.right, rect.up))).toBeLessThan(1e-6);
        // 화면은 메시 안에 있다 — 사각형이 메시 밖에 뜨면 영상이 허공에 걸린다.
        for (let axis = 0; axis < 3; axis++) {
          const lo = bounds.min[axis] - 0.01;
          const hi = bounds.min[axis] + [bounds.w, bounds.h, bounds.d][axis] + 0.01;
          expect(rect.center[axis]).toBeGreaterThanOrEqual(lo);
          expect(rect.center[axis]).toBeLessThanOrEqual(hi);
        }
        expect(rect.center[1] - rect.height / 2).toBeGreaterThan(-0.01);
      }
    }
  );

  // 화면 상자는 `screen` 재질 하나로만 그려진다. 다른 재질로 새면 뷰어가 영상 밑의
  // 유리를 그리지 못한다.
  it.each(SCREEN_BUILDERS.map(builder => [builder.id, builder] as const))(
    '%s 는 screen 재질 그룹을 낸다',
    (_id, builder) => {
      const mesh = build(builder);
      expect(mesh.groups.some(group => group.material === 'screen')).toBe(true);
    }
  );

  it('비율 옵션이 전부 양수 높이/폭이다', () => {
    for (const option of ASPECT_OPTIONS) {
      expect(aspectRatio(option)).toBeGreaterThan(0);
    }
    expect(aspectRatio('portrait')).toBeGreaterThan(1);
    expect(aspectRatio('wide')).toBeLessThan(1);
  });

  it('panelPlace 는 젖힘·회전 없이 중심 기준 평행 이동이다', () => {
    const at = panelPlace({center: [1, 2, 3], width: 1, height: 1}, [0.5, -0.5, 0.25]);
    expect(at).toEqual([1.5, 1.5, 3.25]);
  });
});

describe('display-panel', () => {
  it('기본값은 정면(+Z)을 보는 16:9 화면이다', () => {
    const [rect] = screensOf(displayPanel);
    expect(rect.width).toBeCloseTo(1.6, 5);
    expect(rect.height).toBeCloseTo(0.9, 5);
    expect(normalOf(rect)[2]).toBeCloseTo(1, 5);
    expect(rect.center[1] - rect.height / 2).toBeCloseTo(1.6, 2);
  });

  // 양수 tilt = 화면이 위를 본다. 조작반과 같은 부호라 두 빌더의 값을 그대로 옮길 수 있다.
  it('tilt 의 부호가 화면 법선의 y 부호다', () => {
    expect(normalOf(screensOf(displayPanel, {tilt: 30})[0])[1]).toBeGreaterThan(0.4);
    expect(normalOf(screensOf(displayPanel, {tilt: -30})[0])[1]).toBeLessThan(-0.4);
  });

  it.each(['wall', 'stand', 'ceiling'])('%s 마운트가 바닥 위에 선다', mount => {
    const bounds = meshBounds(build(displayPanel, {mount}));
    expect(bounds.min[1]).toBeGreaterThan(-0.05);
  });

  it('스탠드는 바닥까지, 천장은 행거 길이만큼 위로 뻗는다', () => {
    const stand = meshBounds(build(displayPanel, {mount: 'stand'}));
    expect(stand.min[1]).toBeLessThan(0.01);
    const short = meshBounds(
      build(displayPanel, {mount: 'ceiling', hangerLength: 0.5})
    );
    const long = meshBounds(build(displayPanel, {mount: 'ceiling', hangerLength: 2}));
    expect(long.min[1] + long.h - (short.min[1] + short.h)).toBeCloseTo(1.5, 2);
  });

  it('세로 비율이면 높이가 폭보다 크다', () => {
    const [rect] = screensOf(displayPanel, {aspect: 'portrait'});
    expect(rect.height).toBeGreaterThan(rect.width);
  });
});

describe('video-wall', () => {
  it('타일 격자 전체가 한 장의 화면이다', () => {
    const screens = screensOf(videoWall, {columns: 4, rows: 3, tileWidth: 0.5});
    expect(screens).toHaveLength(1);
    expect(screens[0].width).toBeCloseTo(2, 5);
    expect(screens[0].height).toBeCloseTo(3 * 0.5 * aspectRatio('wide'), 5);
  });

  it('스탠드 마운트는 바닥에 서고 벽 마운트는 설치 높이 아래로 내려가지 않는다', () => {
    const stand = meshBounds(build(videoWall, {mount: 'stand', elevation: 1}));
    expect(stand.min[1]).toBeLessThan(0.01);
    const wall = meshBounds(build(videoWall, {mount: 'wall', elevation: 1}));
    expect(wall.min[1]).toBeGreaterThan(0.9);
  });
});

describe('kiosk', () => {
  it('세로 화면 하나, 양면이면 서로 반대를 보는 둘', () => {
    const single = screensOf(kiosk);
    expect(single).toHaveLength(1);
    expect(single[0].height).toBeGreaterThan(single[0].width);
    expect(normalOf(single[0])[2]).toBeCloseTo(1, 5);

    const both = screensOf(kiosk, {doubleSided: true});
    expect(both).toHaveLength(2);
    expect(normalOf(both[1])[2]).toBeCloseTo(-1, 5);
    // 뒷면 화면의 폭 방향이 뒤집혀 있어야 영상이 거울상으로 보이지 않는다.
    expect(both[1].right[0]).toBeCloseTo(-1, 5);
  });

  it('화면이 본체 높이 안에 들어간다', () => {
    for (const height of [1.2, 2.6]) {
      const [rect] = screensOf(kiosk, {height, width: 1.2});
      expect(rect.center[1] + rect.height / 2).toBeLessThan(height);
    }
  });
});

describe('hmi-panel', () => {
  it('기본 화면은 4:3 이고 위를 향해 젖혀 있다', () => {
    const [rect] = screensOf(hmiPanel);
    expect(rect.height / rect.width).toBeCloseTo(0.75, 5);
    const normal = normalOf(rect);
    expect(normal[1]).toBeGreaterThan(0.3);
    expect(normal[2]).toBeGreaterThan(0.9);
  });

  it('페데스탈 높이를 따라 화면이 올라간다', () => {
    const low = screensOf(hmiPanel, {height: 0.8})[0];
    const high = screensOf(hmiPanel, {height: 1.8})[0];
    expect(high.center[1] - low.center[1]).toBeCloseTo(1, 2);
  });
});
