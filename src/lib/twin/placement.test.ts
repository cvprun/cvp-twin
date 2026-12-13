import {describe, expect, it} from 'vitest';

import {defaultParams, getParametricBuilder} from '@/lib/twin/parametric';
import {assetNodeSource, modelNodePlacement} from '@/lib/twin/placement';

describe('assetNodeSource', () => {
  it('파라메트릭 에셋은 빌더의 기본 파라미터로 시작한다', () => {
    const builder = getParametricBuilder('conveyor-belt');
    expect(builder).toBeDefined();
    expect(
      assetNodeSource({slug: 'conveyor-belt', is_parametric: true, builder_id: null})
    ).toEqual({
      kind: 'parametric',
      builderId: 'conveyor-belt',
      params: defaultParams(builder!),
    });
  });

  it('builder_id 가 있으면 slug 대신 그 빌더를 쓴다', () => {
    const source = assetNodeSource({
      slug: 'line-belt',
      is_parametric: true,
      builder_id: 'conveyor-belt',
    });
    expect(source).toMatchObject({kind: 'parametric', builderId: 'conveyor-belt'});
  });

  it('모르는 빌더면 빈 파라미터다', () => {
    expect(
      assetNodeSource({slug: 'no-such-builder', is_parametric: true, builder_id: null})
    ).toEqual({kind: 'parametric', builderId: 'no-such-builder', params: {}});
  });

  it('파라메트릭이 아닌 에셋은 slug 로 GLB 를 가리킨다', () => {
    expect(
      assetNodeSource({
        slug: 'kenney-press',
        is_parametric: false,
        builder_id: 'robot-arm',
      })
    ).toEqual({kind: 'asset', slug: 'kenney-press'});
  });
});

describe('modelNodePlacement', () => {
  const model = {
    id: 'm1',
    name: '조립 셀',
    file_name: 'cell.glb',
    bbox: {w: 4, h: 3, d: 2, minY: -1.5},
  };

  it('모델 id 와 파일 이름을 출처로, 모델 이름을 노드 이름으로 둔다', () => {
    expect(modelNodePlacement(model)).toEqual({
      source: {kind: 'model', modelId: 'm1', key: 'cell.glb'},
      overrides: {name: '조립 셀', scale: [1, 1, 1], position: [0, 1.5, 0]},
    });
  });

  it('단위 배율은 노드 scale 이고 바닥 높이도 배율을 따른다', () => {
    expect(modelNodePlacement(model, 2).overrides).toEqual({
      name: '조립 셀',
      scale: [2, 2, 2],
      position: [0, 3, 0],
    });
  });

  it('발자국에 minY 가 없으면 바닥 높이는 0 이다', () => {
    const {position} = modelNodePlacement(
      {...model, bbox: {w: 1, h: 1, d: 1}},
      2
    ).overrides;
    expect(position?.[1]).toBeCloseTo(0);
  });
});
