import {describe, expect, it} from 'vitest';

import {isMediaBinding, screenMediaPlan} from '@/lib/twin/screen-media';

describe('screenMediaPlan', () => {
  it('screen_image 바인딩만 노드별로 고른다', () => {
    const plan = screenMediaPlan([
      {nodeId: 'n1', slot: 'screen', kind: 'screen_image', target: {imageId: 'i1'}},
      {nodeId: 'n2', slot: 'state', kind: 'value', target: {initial: 1}},
      {nodeId: 'n3', slot: 'screen', kind: 'screen_image', target: {imageId: ''}},
    ]);

    expect(plan).toEqual({n1: 'i1'});
  });

  // 배열 순서는 저장 경로에 따라 바뀔 수 있다. 같은 바인딩 묶음이면 같은 이미지여야 한다.
  it('한 노드에 여럿이면 슬롯 이름 순으로 첫 것이다', () => {
    const plan = screenMediaPlan([
      {nodeId: 'n1', slot: 'screen2', kind: 'screen_image', target: {imageId: 'later'}},
      {nodeId: 'n1', slot: 'screen', kind: 'screen_image', target: {imageId: 'first'}},
    ]);

    expect(plan).toEqual({n1: 'first'});
  });
});

describe('isMediaBinding', () => {
  it('값이 없는 화면 이미지만 매체다', () => {
    expect(isMediaBinding('screen_image')).toBe(true);
    expect(isMediaBinding('value')).toBe(false);
  });
});
