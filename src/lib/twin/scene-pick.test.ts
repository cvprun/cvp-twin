import {describe, expect, it} from 'vitest';

import {pickNode} from '@/lib/twin/scene-pick';

import type {Object3D, Raycaster} from 'three';

function object(
  nodeId?: string,
  parent: Object3D | null = null,
  visible = true
): Object3D {
  return {
    visible,
    parent,
    userData: nodeId === undefined ? {} : {nodeId},
  } as unknown as Object3D;
}

function raycaster(hit: {object: Object3D; point: [number, number, number]} | null) {
  return {
    intersectObjects: (roots: Object3D[]) => {
      if (!hit) {
        return [];
      }
      // 뿌리 목록에 든 그룹의 자손만 맞는다(보이는 그룹만 넘어온다).
      let root: Object3D | null = hit.object;
      while (root?.parent) {
        root = root.parent;
      }
      if (!roots.includes(root as Object3D)) {
        return [];
      }
      return [
        {
          object: hit.object,
          point: {x: hit.point[0], y: hit.point[1], z: hit.point[2]},
        },
      ];
    },
  } as unknown as Raycaster;
}

describe('pickNode', () => {
  it('climbs from a child mesh to the ancestor that carries the node id', () => {
    const group = object('n1');
    const mesh = object(undefined, group);
    const pick = pickNode(raycaster({object: mesh, point: [1, 2, 3]}), [group]);
    expect(pick).toEqual({nodeId: 'n1', point: [1, 2, 3]});
  });

  it('ignores hidden groups', () => {
    const group = object('n1', null, false);
    const mesh = object(undefined, group);
    expect(pickNode(raycaster({object: mesh, point: [0, 0, 0]}), [group])).toBeNull();
  });

  it('is null when nothing is hit or the hit has no node ancestor', () => {
    const group = object('n1');
    expect(pickNode(raycaster(null), [group])).toBeNull();
    const stray = object();
    expect(pickNode(raycaster({object: stray, point: [0, 0, 0]}), [group])).toBeNull();
  });
});
