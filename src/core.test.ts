import {readFileSync} from 'node:fs';
import {join} from 'node:path';

import {describe, expect, it} from 'vitest';

import {
  VERSION,
  defaultTwinNodes,
  parseTwinDocument,
  serializeTwinDocument,
} from '@/core';

const PKG = JSON.parse(readFileSync(join(__dirname, '..', 'package.json'), 'utf8')) as {
  version: string;
};

describe('VERSION', () => {
  it('package.json 의 version 과 같다', () => {
    expect(VERSION).toBe(PKG.version);
  });
});

describe('내보내기', () => {
  it('defaultTwinNodes 가 하늘 · 지면 노드를 내고 문서로 왕복한다', () => {
    const nodes = defaultTwinNodes();

    expect(nodes).toHaveLength(2);
    expect(nodes.map(node => node.source.kind)).toEqual(['parametric', 'parametric']);
    expect(parseTwinDocument(serializeTwinDocument(nodes))).toEqual(nodes);
  });
});
