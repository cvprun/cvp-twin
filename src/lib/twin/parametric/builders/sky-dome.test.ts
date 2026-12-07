import {describe, expect, it} from 'vitest';

import {sunDirection} from '@/lib/twin/environment/presets';
import {defaultParams} from '@/lib/twin/parametric';
import skyDome from '@/lib/twin/parametric/builders/sky-dome';
import {meshBounds} from '@/lib/twin/parametric/mesh';

function build(params: Record<string, number | string | boolean> = {}) {
  return skyDome.build({...defaultParams(skyDome), ...params});
}

/** 태양 표시(마름모)의 중심 — 원점에서 가장 먼 정점 쪽 무게중심으로 잡는다. */
function highestPoint(positions: Float32Array): [number, number, number] {
  let best: [number, number, number] = [0, -Infinity, 0];
  for (let i = 0; i < positions.length; i += 3) {
    if (positions[i + 1] > best[1]) {
      best = [positions[i], positions[i + 1], positions[i + 2]];
    }
  }
  return best;
}

describe('sky-dome', () => {
  it('환경 명세를 파라미터 그대로 싣는다', () => {
    const mesh = build({preset: 'sunset', sunElevation: 20, haze: 0.6, shadows: false});

    expect(mesh.environment?.sky).toEqual({
      preset: 'sunset',
      sunElevation: 20,
      sunAzimuth: 135,
      haze: 0.6,
      exposure: 1,
      shadows: false,
    });
  });

  // 기즈모는 편집 도구다. 현장에 태양 화살표가 보이면 안 된다.
  it('기즈모로 표시된다', () => {
    expect(build().environment?.gizmo).toBe(true);
  });

  it('모르는 프리셋은 맑음으로 되돌아간다', () => {
    expect(build({preset: 'nope'}).environment?.sky?.preset).toBe('clear');
  });

  // 슬라이더를 돌렸는데 화살표가 그대로면, 빛이 어디서 오는지 볼 방법이 없다.
  it('태양 표시가 고도·방위를 따라 움직인다', () => {
    const east = highestPoint(build({sunAzimuth: 90}).positions);
    const west = highestPoint(build({sunAzimuth: 270}).positions);
    expect(east[0]).toBeGreaterThan(0);
    expect(west[0]).toBeLessThan(0);

    const low = highestPoint(build({sunElevation: 10}).positions);
    const high = highestPoint(build({sunElevation: 85}).positions);
    expect(high[1]).toBeGreaterThan(low[1]);
  });

  it('태양 표시가 sunDirection 이 가리키는 자리에 선다', () => {
    const elevation = 30;
    const azimuth = 45;
    const dir = sunDirection(elevation, azimuth);
    const tip = highestPoint(
      build({sunElevation: elevation, sunAzimuth: azimuth}).positions
    );
    // 팔 길이만큼 떨어진 방향이 같으면 된다(구슬 반지름만큼의 오차는 허용).
    const horizontal = Math.hypot(tip[0], tip[2]);
    expect(tip[0] / horizontal).toBeCloseTo(dir[0] / Math.hypot(dir[0], dir[2]), 2);
    expect(tip[2] / horizontal).toBeCloseTo(dir[2] / Math.hypot(dir[0], dir[2]), 2);
  });

  // 카탈로그 규약 — 바닥 아래로 내려가면 에디터 스냅·바닥 정렬이 어긋난다.
  it('태양이 가장 낮을 때도 바닥 위에 선다', () => {
    expect(meshBounds(build({sunElevation: 5})).min[1]).toBeGreaterThan(-0.05);
  });
});
