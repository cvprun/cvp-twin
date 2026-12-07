import {describe, expect, it} from 'vitest';

import {resolveTwinXrActions, type TwinXrInput} from '@/lib/twin/xr-bindings';
import {XR_STANDARD} from '@/lib/xr/input';

const idle = {x: 0, y: 0};
const input = (over: Partial<TwinXrInput>): TwinXrInput => ({
  hand: 'right',
  edges: [],
  axes: idle,
  prevAxes: idle,
  ...over,
});

describe('resolveTwinXrActions', () => {
  it('exits on the secondary button of either hand', () => {
    expect(
      resolveTwinXrActions(
        input({hand: 'left', edges: [XR_STANDARD.secondary]}),
        {smooth: false},
        false
      )
    ).toEqual([{type: 'exit'}]);
    expect(
      resolveTwinXrActions(
        input({edges: [XR_STANDARD.primary]}),
        {smooth: false},
        false
      )
    ).toEqual([]);
  });

  it('snap-turns on the right stick edge only', () => {
    expect(
      resolveTwinXrActions(input({axes: {x: 0.8, y: 0}}), {smooth: false}, false)
    ).toEqual([{type: 'snapTurn', dir: 1}]);
    expect(
      resolveTwinXrActions(
        input({axes: {x: 0.9, y: 0}, prevAxes: {x: 0.8, y: 0}}),
        {smooth: false},
        false
      )
    ).toEqual([]);
    expect(
      resolveTwinXrActions(
        input({hand: 'left', axes: {x: -0.8, y: 0}}),
        {smooth: false},
        false
      )
    ).toEqual([]);
  });

  it('moves with the left stick only when smooth is on and not following', () => {
    const push = input({hand: 'left', axes: {x: 0, y: -0.7}});
    expect(resolveTwinXrActions(push, {smooth: false}, false)).toEqual([]);
    expect(resolveTwinXrActions(push, {smooth: true}, true)).toEqual([]);
    expect(resolveTwinXrActions(push, {smooth: true}, false)).toEqual([
      {type: 'move', x: 0, y: -0.7},
    ]);
    expect(
      resolveTwinXrActions(
        input({hand: 'left', axes: {x: 0.1, y: -0.1}}),
        {smooth: true},
        false
      )
    ).toEqual([]);
  });

  it('still snap-turns while following', () => {
    expect(
      resolveTwinXrActions(input({axes: {x: -0.9, y: 0}}), {smooth: true}, true)
    ).toEqual([{type: 'snapTurn', dir: -1}]);
  });
});
