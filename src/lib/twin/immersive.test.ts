import {describe, expect, it} from 'vitest';

import {createTwinNode} from '@/lib/twin/document';
import {
  avatarCandidates,
  avatarStature,
  hasTravelBinding,
  isPersonNode,
  ORIGIN_SPAWN,
  spawnFromNode,
} from '@/lib/twin/immersive';
import type {TwinBinding} from '@/types/twin';

const worker = createTwinNode(
  {kind: 'parametric', builderId: 'worker', params: {stature: 1.8}},
  {id: 'w1', name: 'Worker'}
);
const visitor = createTwinNode(
  {kind: 'parametric', builderId: 'visitor', params: {}},
  {id: 'v1', name: 'Visitor', visible: false}
);
const forklift = createTwinNode(
  {kind: 'parametric', builderId: 'forklift', params: {}},
  {id: 'f1'}
);
const camera = createTwinNode(
  {kind: 'parametric', builderId: 'scene-camera', params: {}},
  {id: 'c1'}
);
const box = createTwinNode(
  {kind: 'primitive', primitive: 'box', params: {width: 1, height: 1, depth: 1}},
  {id: 'b1'}
);
const model = createTwinNode(
  {kind: 'model', modelId: 'm1', key: 'Twin/models/abc/hall.glb'},
  {id: 'm1'}
);

describe('avatarCandidates', () => {
  it('keeps visible person nodes only, in scene order', () => {
    expect(
      avatarCandidates([forklift, worker, camera, visitor, box, model]).map(n => n.id)
    ).toEqual(['w1']);
    expect(isPersonNode(forklift)).toBe(false);
    expect(isPersonNode(visitor)).toBe(true);
    // 사람 모양으로 모델링된 GLB 라도 아바타가 될 수 없다 — 눈높이·걸음 채널이
    // 빌더 규약에서 오는데 GLB 에는 그 규약이 없다.
    expect(isPersonNode(model)).toBe(false);
  });
});

describe('avatarStature', () => {
  it('reads the stature parameter and falls back to 1.75', () => {
    expect(avatarStature(worker)).toBe(1.8);
    expect(avatarStature(visitor)).toBe(1.75);
    expect(avatarStature(box)).toBe(1.75);
    expect(
      avatarStature(
        createTwinNode({kind: 'parametric', builderId: 'worker', params: {stature: -1}})
      )
    ).toBe(1.75);
  });
});

describe('hasTravelBinding', () => {
  const bindings: TwinBinding[] = [
    {
      id: 'b1',
      nodeId: 'w1',
      slot: 'position',
      kind: 'value',
      key: 'w1.position',
      target: {initial: 0},
      rules: {},
    },
    {
      id: 'b2',
      nodeId: 'v1',
      slot: 'status',
      kind: 'value',
      key: 'v1.status',
      target: {initial: 'run'},
      rules: {},
    },
  ];

  it('only counts the position slot of that node', () => {
    expect(hasTravelBinding(bindings, 'w1')).toBe(true);
    expect(hasTravelBinding(bindings, 'v1')).toBe(false);
    expect(hasTravelBinding(bindings, 'x')).toBe(false);
  });
});

describe('spawnFromNode', () => {
  const near = (value: number, expected: number) =>
    expect(value).toBeCloseTo(expected, 6);
  /** 리그 yaw 에서 카메라가 보는 월드 방향(−Z 를 돌린 것). */
  const forward = (yaw: number) => [-Math.sin(yaw), -Math.cos(yaw)];

  it('looks along the node +X for an unrotated node', () => {
    const spawn = spawnFromNode(worker);
    const [fx, fz] = forward(spawn.yaw);
    near(fx, 1);
    near(fz, 0);
    expect(spawn.position).toEqual([0, 0, 0]);
  });

  it('follows the node yaw and travel offset', () => {
    const turned = createTwinNode(
      {kind: 'parametric', builderId: 'worker', params: {}},
      {position: [1, 0, 2], rotation: [0, 90, 0]}
    );
    const spawn = spawnFromNode(turned, 3);
    // +X 를 90° 돌리면 −Z.
    near(spawn.position[0], 1);
    near(spawn.position[2], 2 - 3);
    const [fx, fz] = forward(spawn.yaw);
    near(fx, 0);
    near(fz, -1);
  });

  it('puts the eye at 0.93 × stature scaled by the node', () => {
    near(spawnFromNode(worker).eyeHeight, 0.93 * 1.8);
    const scaled = createTwinNode(
      {kind: 'parametric', builderId: 'worker', params: {stature: 2}},
      {scale: [1, 0.5, 1]}
    );
    near(spawnFromNode(scaled).eyeHeight, 0.93);
  });

  it('has an origin spawn facing +X at an average eye height', () => {
    const [fx] = forward(ORIGIN_SPAWN.yaw);
    near(fx, 1);
    near(ORIGIN_SPAWN.eyeHeight, 0.93 * 1.75);
  });
});
