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
 * 정점 배열의 체크섬. 리팩터링이 조작반의 생김새를 1 mm 도 바꾸지 않았음을 고정한다 — 카탈로그 썸네일과 이미
 * 배치된 씬이 그대로여야 한다. 생김새를 **일부러** 바꿀 때만 값을 새로 뽑는다. 지금 값은 페데스탈 · 키패드 턱 ·
 * 비상정지를 다시 그린 빌더에서 뽑았다.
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
    [{}, 7596, 'b19c67e0', 'b2ee6e9a'],
    [{width: 0.7, height: 1.5, tilt: 45}, 7596, 'c2661550', '9091b4b7'],
  ])('%o 는 예전과 같은 메시를 낸다', (params, count, positions, normals) => {
    const mesh = build(params as ParamValues);
    expect(mesh.positions.length).toBe(count);
    expect(checksum(mesh.positions)).toBe(positions);
    expect(checksum(mesh.normals)).toBe(normals);
    expect(mesh.groups).toEqual([
      {start: 0, count: 324, material: 'steel'},
      {start: 324, count: 144, material: 'chrome'},
      {start: 468, count: 468, material: 'housing'},
      {start: 936, count: 336, material: 'metal'},
      {start: 1272, count: 204, material: 'rubber'},
      {start: 1476, count: 132, material: 'housing'},
      {start: 1608, count: 108, material: 'rubber'},
      {start: 1716, count: 36, material: 'screen'},
      {start: 1752, count: 132, material: 'housing'},
      {start: 1884, count: 108, material: 'accent'},
      {start: 1992, count: 72, material: 'led'},
      {start: 2064, count: 144, material: 'warning'},
      {start: 2208, count: 324, material: 'signal'},
    ]);
  });
});
