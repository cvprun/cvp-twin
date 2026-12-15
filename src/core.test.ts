import {readFileSync} from 'node:fs';
import {join} from 'node:path';

import {describe, expect, it} from 'vitest';

/** 원문에서 `export * from '@/…'` 의 대상 파일을 읽는다. */
function starTargets(source: string): string[] {
  return [...source.matchAll(/^export \* from '@\/([^']+)';/gm)].map(match =>
    join(__dirname, `${match[1]}.ts`)
  );
}

/** 원문에서 `export {…} from` · `export type {…} from` 이 이름을 밝혀 내는 것(`as` 뒤의 이름)을 읽는다. */
function namedReexports(source: string): string[] {
  return [...source.matchAll(/^export (?:type )?\{([^}]*)\} from /gm)].flatMap(match =>
    match[1]
      .split(',')
      .map(part => part.trim().replace(/^type\s+/, ''))
      .filter(Boolean)
      .map(part => part.split(/\s+as\s+/).pop() ?? part)
  );
}

/** 모듈 원문이 선언해 내는 이름과 다시 내는 이름. 타입은 런타임에 없어 모듈을 가져와 견주지 않는다. */
function declaredExports(source: string): string[] {
  const declared = [
    ...source.matchAll(/^export (?:interface|type|const|function|class) (\w+)/gm),
  ].map(match => match[1]);
  return [...declared, ...namedReexports(source)];
}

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
  it('export * 로 내는 모듈의 이름과 명시해 내는 이름이 겹치지 않는다', () => {
    const core = readFileSync(join(__dirname, 'core.ts'), 'utf8');
    const named = new Set(namedReexports(core));
    const targets = starTargets(core);

    expect(targets.length).toBeGreaterThan(0);
    const shadowed = targets.flatMap(file =>
      declaredExports(readFileSync(file, 'utf8')).filter(name => named.has(name))
    );
    expect(shadowed).toEqual([]);
  });

  it('defaultTwinNodes 가 하늘 · 지면 노드를 내고 문서로 왕복한다', () => {
    const nodes = defaultTwinNodes();

    expect(nodes).toHaveLength(2);
    expect(nodes.map(node => node.source.kind)).toEqual(['parametric', 'parametric']);
    expect(parseTwinDocument(serializeTwinDocument(nodes))).toEqual(nodes);
  });
});
