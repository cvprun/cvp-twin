import {describe, expect, it} from 'vitest';

import {
  floorHit,
  rotateRigAround,
  SMOOTH_SPEED,
  smoothStep,
  snapTurnEdge,
  TELEPORT_MAX_M,
  teleportRig,
} from '@/lib/xr/locomotion';

const near = (value: number, expected: number) =>
  expect(value).toBeCloseTo(expected, 6);

describe('floorHit', () => {
  it('lands on y = 0 where the ray meets the floor', () => {
    const hit = floorHit([0, 1.6, 0], [0, -1, -1]);
    expect(hit).not.toBeNull();
    near(hit![0], 0);
    near(hit![1], 0);
    near(hit![2], -1.6);
  });

  it('is null for a ray pointing level or upward', () => {
    expect(floorHit([0, 1.6, 0], [0, 0, -1])).toBeNull();
    expect(floorHit([0, 1.6, 0], [0, 0.2, -1])).toBeNull();
  });

  it('refuses targets farther than the horizontal limit', () => {
    const shallow = floorHit([0, 1.6, 0], [0, -0.05, -1]);
    expect(shallow).toBeNull();
    const ok = floorHit([0, 1.6, 0], [0, -0.05, -1], 100);
    expect(ok).not.toBeNull();
    expect(Math.hypot(ok![0], ok![2])).toBeGreaterThan(TELEPORT_MAX_M);
  });

  it('respects a raised floor', () => {
    const hit = floorHit([0, 3, 0], [0, -1, 0], TELEPORT_MAX_M, 1);
    expect(hit).toEqual([0, 1, 0]);
  });
});

describe('snapTurnEdge', () => {
  it('fires once when the stick crosses the deadzone and not while held', () => {
    expect(snapTurnEdge(0, 0.8)).toBe(1);
    expect(snapTurnEdge(0.8, 0.9)).toBe(0);
    expect(snapTurnEdge(0.9, 0)).toBe(0);
    expect(snapTurnEdge(0, -0.6)).toBe(-1);
  });

  it('ignores movement inside the deadzone', () => {
    expect(snapTurnEdge(0, 0.3)).toBe(0);
    expect(snapTurnEdge(0.3, 0.45)).toBe(0);
  });
});

describe('smoothStep', () => {
  it('walks toward the head direction when the stick is pushed forward', () => {
    const step = smoothStep(0, 0, -1, 1);
    near(step[0], 0);
    near(step[2], -SMOOTH_SPEED * 0.1);
  });

  it('follows the head yaw — looking at −X, forward is −X', () => {
    const step = smoothStep(Math.PI / 2, 0, -1, 0.05);
    near(step[0], -SMOOTH_SPEED * 0.05);
    near(step[2], 0);
  });

  it('does not speed up on diagonals and clamps long frames', () => {
    const diagonal = smoothStep(0, 1, -1, 0.5);
    near(Math.hypot(diagonal[0], diagonal[2]), SMOOTH_SPEED * 0.1);
  });

  it('stays put inside the deadzone', () => {
    expect(smoothStep(0, 0.1, -0.1, 0.016)).toEqual([0, 0, 0]);
  });
});

describe('teleportRig', () => {
  it('puts the head, not the rig origin, on the target', () => {
    expect(teleportRig([5, 0, -3], [0.4, -0.2])).toEqual([4.6, 0, -2.8]);
  });
});

describe('rotateRigAround', () => {
  type Pos = readonly [number, number, number];
  /** 리그 좌표 → 월드. three 의 `rotation.y` 와 같은 방향. */
  const toWorld = (position: Pos, yaw: number, local: [number, number]) => [
    position[0] + local[0] * Math.cos(yaw) + local[1] * Math.sin(yaw),
    position[2] - local[0] * Math.sin(yaw) + local[1] * Math.cos(yaw),
  ];
  const toLocal = (position: Pos, yaw: number, world: [number, number]) => {
    const dx = world[0] - position[0];
    const dz = world[1] - position[2];
    return [
      dx * Math.cos(yaw) - dz * Math.sin(yaw),
      dx * Math.sin(yaw) + dz * Math.cos(yaw),
    ] as [number, number];
  };

  it('keeps the pivot in place and adds the angle to the yaw', () => {
    const pivot: [number, number] = [1, 0];
    const before = {position: [0, 0, 0] as Pos, yaw: 0.2};
    const local = toLocal(before.position, before.yaw, pivot);
    const after = rotateRigAround(before.position, before.yaw, pivot, Math.PI / 2);
    near(after.yaw, before.yaw + Math.PI / 2);
    const [wx, wz] = toWorld(after.position, after.yaw, local);
    near(wx, pivot[0]);
    near(wz, pivot[1]);
    // 원점은 움직였다.
    expect(Math.hypot(after.position[0], after.position[2])).toBeGreaterThan(0.5);
  });

  it('is the identity around the rig origin', () => {
    const rig = rotateRigAround([2, 0, 3], 0.3, [2, 3], 0.5);
    near(rig.position[0], 2);
    near(rig.position[2], 3);
    near(rig.yaw, 0.8);
  });
});
