import {describe, expect, it} from 'vitest';

import {createNode} from '@/lib/modeler/primitives';
import {
  parseDocument,
  serializeDocument,
  stringifyDocument,
} from '@/lib/modeler/serialize';

describe('modeler/serialize', () => {
  it('round-trips nodes through serialize → stringify → parse', () => {
    const nodes = [
      createNode('box', {name: 'wall', position: [1, 2, 3], color: '#ff0000'}),
      createNode('cylinder', {name: 'pole'}),
    ];
    const restored = parseDocument(stringifyDocument(nodes));
    expect(restored).toHaveLength(2);
    expect(restored[0].name).toBe('wall');
    expect(restored[0].position).toEqual([1, 2, 3]);
    expect(restored[0].color).toBe('#ff0000');
    expect(restored[1].kind).toBe('cylinder');
  });

  it('produces a versioned document', () => {
    const doc = serializeDocument([createNode('sphere')]);
    expect(doc.version).toBe(1);
    expect(doc.units).toBe('meter');
    expect(doc.nodes).toHaveLength(1);
  });

  it('returns [] for invalid JSON', () => {
    expect(parseDocument('not json')).toEqual([]);
  });

  it('returns [] when nodes is missing', () => {
    expect(parseDocument('{"version":1}')).toEqual([]);
  });

  it('drops nodes with an unknown kind', () => {
    const json = JSON.stringify({nodes: [{kind: 'pyramid'}, {kind: 'box'}]});
    const restored = parseDocument(json);
    expect(restored).toHaveLength(1);
    expect(restored[0].kind).toBe('box');
  });

  it('repairs malformed transform fields with defaults', () => {
    const json = JSON.stringify({
      nodes: [{kind: 'box', position: 'bad', scale: [2, 2, 2]}],
    });
    const restored = parseDocument(json);
    expect(restored[0].position).toEqual([0, 0, 0]);
    expect(restored[0].scale).toEqual([2, 2, 2]);
  });
});
