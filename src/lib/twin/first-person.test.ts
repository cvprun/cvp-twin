import {describe, expect, it} from 'vitest';

import {
  applyLook,
  IDLE_KEYS,
  keyToMove,
  MOUSE_SENSITIVITY,
  PITCH_LIMIT_RAD,
  stepWalk,
  WALK_SPEED,
  type FirstPersonPose,
} from '@/lib/twin/first-person';

const origin: FirstPersonPose = {position: [0, 1.6, 0], yaw: 0, pitch: 0};
const near = (value: number, expected: number) =>
  expect(value).toBeCloseTo(expected, 6);

describe('applyLook', () => {
  it('turns right when the mouse moves right and clamps pitch', () => {
    const turned = applyLook(origin, 100, 0);
    near(turned.yaw, -100 * MOUSE_SENSITIVITY);
    const up = applyLook(origin, 0, -10000);
    near(up.pitch, PITCH_LIMIT_RAD);
    const down = applyLook(origin, 0, 10000);
    near(down.pitch, -PITCH_LIMIT_RAD);
  });
});

describe('stepWalk', () => {
  it('walks forward along −Z at walking speed', () => {
    const next = stepWalk(origin, {...IDLE_KEYS, forward: true}, 0.05);
    near(next.position[2], -WALK_SPEED * 0.05);
    near(next.position[0], 0);
    near(next.position[1], 1.6);
  });

  it('does not speed up on diagonals and sprints at double speed', () => {
    const diagonal = stepWalk(origin, {...IDLE_KEYS, forward: true, right: true}, 0.05);
    near(Math.hypot(diagonal.position[0], diagonal.position[2]), WALK_SPEED * 0.05);
    const sprint = stepWalk(origin, {...IDLE_KEYS, forward: true, sprint: true}, 0.05);
    near(sprint.position[2], -WALK_SPEED * 2 * 0.05);
  });

  it('clamps a long frame to 0.1 s and returns the same pose when idle', () => {
    const next = stepWalk(origin, {...IDLE_KEYS, back: true}, 0.5);
    near(next.position[2], WALK_SPEED * 0.1);
    expect(stepWalk(origin, IDLE_KEYS, 0.05)).toBe(origin);
  });

  it('follows the yaw — facing −X, forward is −X', () => {
    const next = stepWalk(
      {...origin, yaw: Math.PI / 2},
      {...IDLE_KEYS, forward: true},
      0.1
    );
    near(next.position[0], -WALK_SPEED * 0.1);
    near(next.position[2], 0);
  });
});

describe('keyToMove', () => {
  it('maps WASD, arrows and shift', () => {
    expect(keyToMove('KeyW')).toBe('forward');
    expect(keyToMove('ArrowDown')).toBe('back');
    expect(keyToMove('KeyA')).toBe('left');
    expect(keyToMove('ArrowRight')).toBe('right');
    expect(keyToMove('ShiftLeft')).toBe('sprint');
    expect(keyToMove('Space')).toBeNull();
  });
});
