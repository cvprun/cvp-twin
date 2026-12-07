import {describe, expect, it} from 'vitest';

import {defaultParams, resolveParams} from '@/lib/twin/parametric';
import type {ParamValues} from '@/lib/twin/parametric/types';

import hmiPanel from '@/lib/twin/parametric/builders/hmi-panel';

function build(overrides: ParamValues = {}) {
  return hmiPanel.build(
    resolveParams(hmiPanel, {...defaultParams(hmiPanel), ...overrides})
  );
}

/**
 * 정점 배열의 체크섬. 버튼을 `control()` 로 옮길 때와 다시 `box()` 로 되돌릴 때(좀비 슈터 제거)
 * 조작반의 생김새가 1 mm 도 달라지지 않았음을 고정한다 — 카탈로그 썸네일과 이미 배치된 씬이 그대로여야 한다.
 * 값은 처음 옮기기 **전** 빌더에서 뽑았다.
 */
function checksum(values: Float32Array): string {
  let h = 2166136261;
  for (let i = 0; i < values.length; i++) {
    h ^= Math.round(values[i] * 1e6) & 0xffffffff;
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

describe('hmi-panel 정점 동결', () => {
  it.each([
    [{}, 1980, '32242967', '495d2283'],
    [{width: 0.7, height: 1.5, tilt: 45}, 1980, 'cbcf7091', '349a5cf5'],
  ])('%o 는 예전과 같은 메시를 낸다', (params, count, positions, normals) => {
    const mesh = build(params as ParamValues);
    expect(mesh.positions.length).toBe(count);
    expect(checksum(mesh.positions)).toBe(positions);
    expect(checksum(mesh.normals)).toBe(normals);
    expect(mesh.groups).toEqual([
      {start: 0, count: 36, material: 'metal'},
      {start: 36, count: 300, material: 'frame'},
      {start: 336, count: 36, material: 'metal'},
      {start: 372, count: 36, material: 'screen'},
      {start: 408, count: 108, material: 'accent'},
      {start: 516, count: 144, material: 'warning'},
    ]);
  });
});
