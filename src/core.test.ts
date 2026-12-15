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

describe('CHANGELOG.md', () => {
  /** 버전 절의 머리(`## 0.5.0 (2026-12-15)`). 아직 내지 않은 맨 위 절은 날짜 자리에 `unreleased` 를 적는다. */
  const headings = [
    ...readFileSync(join(__dirname, '..', 'CHANGELOG.md'), 'utf8').matchAll(
      /^## (\d+\.\d+\.\d+) \(([^)]+)\)$/gm
    ),
  ].map(match => ({version: match[1], date: match[2]}));

  it('package.json 의 version 절이 날짜와 함께 있다', () => {
    // 버전을 올리고 변경 기록을 쓰지 않으면 여기서 실패한다(docs/guides/publishing.md 의 "게시").
    const entry = headings.find(heading => heading.version === PKG.version);
    expect(entry?.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('새 버전이 위에 있고, 날짜가 없는 절은 맨 위의 내지 않은 버전뿐이다', () => {
    const order = (version: string) =>
      version.split('.').reduce((sum, part) => sum * 1000 + Number(part), 0);
    const versions = headings.map(heading => order(heading.version));
    expect(versions.length).toBeGreaterThan(1);
    expect(versions).toEqual([...versions].sort((a, b) => b - a));
    expect(new Set(versions).size).toBe(versions.length);
    const undated = headings.filter(
      heading => !/^\d{4}-\d{2}-\d{2}$/.test(heading.date)
    );
    expect(undated.every(heading => heading === headings[0])).toBe(true);
    expect(undated.every(heading => heading.date === 'unreleased')).toBe(true);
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
