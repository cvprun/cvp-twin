import {describe, expect, it} from 'vitest';

import {
  hasGamepad,
  pressedEdges,
  readGamepad,
  stickAxes,
  XR_STANDARD,
  type XrPadState,
} from '@/lib/xr/input';

function pad(pressed: boolean[], axes: number[] = [0, 0, 0, 0]): XrPadState {
  return {pressed, axes};
}

describe('readGamepad', () => {
  it('copies pressed flags and axes into plain arrays', () => {
    const state = readGamepad({
      buttons: [{pressed: true}, {pressed: false}] as GamepadButton[],
      axes: [0, 0, 0.5, -1],
    });
    expect(state).toEqual({pressed: [true, false], axes: [0, 0, 0.5, -1]});
  });
});

describe('pressedEdges', () => {
  it('fires only on the frame a button goes down', () => {
    const down = pad([false, false, false, false, true]);
    expect(pressedEdges(pad([false, false, false, false, false]), down)).toEqual([
      XR_STANDARD.primary,
    ]);
    expect(pressedEdges(down, down)).toEqual([]);
  });

  it('ignores buttons already held on the first snapshot', () => {
    expect(pressedEdges(null, pad([true, true]))).toEqual([]);
  });

  it('reports every newly pressed index', () => {
    expect(pressedEdges(pad([false, false]), pad([true, true]))).toEqual([0, 1]);
  });
});

describe('stickAxes', () => {
  it('zeroes each axis inside the deadzone independently', () => {
    expect(stickAxes({axes: [0, 0, 0.1, -0.9]}, 0.5)).toEqual({x: 0, y: -0.9});
    expect(stickAxes({axes: [0, 0, 0.6, 0.4]}, 0.5)).toEqual({x: 0.6, y: 0});
  });

  it('treats missing axes as centred', () => {
    expect(stickAxes({axes: []}, 0.5)).toEqual({x: 0, y: 0});
  });
});

describe('hasGamepad', () => {
  it('excludes hand-tracking sources even when a gamepad object is present', () => {
    expect(hasGamepad({gamepad: {} as Gamepad, hand: {} as XRHand})).toBe(false);
    expect(hasGamepad({gamepad: {} as Gamepad, hand: undefined})).toBe(true);
    expect(hasGamepad({gamepad: undefined, hand: undefined})).toBe(false);
  });
});
