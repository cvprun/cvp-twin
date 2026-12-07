import {readdirSync, readFileSync, statSync} from 'node:fs';
import {join} from 'node:path';

import {describe, expect, it} from 'vitest';

import en from '@/i18n/locales/en.json';
import ko from '@/i18n/locales/ko.json';

/**
 * 트윈 화면 문구 가드. 라이브러리 코드가 쓰는 키만 `locales/*.json` 에 둔다: 두 언어의 키가 같고, 코드가 쓰는
 * 키가 모두 있고, 쓰이지 않는 키가 없다. 키는 소스의 문자열(`'view.menu'`)과 템플릿 문자열의 앞머리
 * (`` `view.${key}` `` → `view`)로 찾는다. 주석 안의 글자(`binding.ts` 같은 파일 이름)는 세지 않는다.
 */

const LIB_DIR = join(__dirname, '..');

/**
 * 소스 글자로 찾지 못하는 키의 앞머리. 빌더 레지스트리가 이름 · 파라미터 · 선택지 · 분류의 키를 값으로 들고
 * 있다(`parametric.${nameKey}` 등, `lib/twin/parametric/i18n.test.ts` 가 빌더마다 있는지 본다).
 */
const DYNAMIC_PREFIXES: readonly string[] = [
  'parametric',
  'param',
  'paramOption',
  'category',
];

const PLURAL = /_(zero|one|two|few|many|other)$/;

function leaves(node: unknown, prefix = ''): string[] {
  if (node && typeof node === 'object') {
    return Object.entries(node).flatMap(([key, value]) =>
      leaves(value, prefix ? `${prefix}.${key}` : key)
    );
  }
  return [prefix];
}

/** 주석을 지운다(`://` 의 `//` 는 남긴다). */
function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(?<![:'"])\/\/[^\n]*/g, '');
}

function sourceText(dir: string): string {
  let text = '';
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      text += sourceText(full);
    } else if (/\.(ts|tsx)$/.test(name) && !/\.(test|stories)\.tsx?$/.test(name)) {
      text += `${stripComments(readFileSync(full, 'utf8'))}\n`;
    }
  }
  return text;
}

const source = sourceText(LIB_DIR);
const roots = new Set(Object.keys(ko));
const keyLike = /^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)+$/;

/** 문자열 그대로 쓰인 키(첫 마디가 문구의 묶음 이름인 것과 `t('…')` 의 인자). */
const literalKeys = new Set(
  [
    ...[...source.matchAll(/['"`]([A-Za-z0-9_.]+)['"`]/g)]
      .map(m => m[1])
      .filter(key => keyLike.test(key) && roots.has(key.split('.')[0])),
    ...[...source.matchAll(/\bt\(\s*['"`]([^'"`$]+)['"`]/g)].map(m => m[1]),
  ].filter(key => keyLike.test(key))
);

/** 템플릿 문자열로 만드는 키의 앞머리. `a.b.${x}` 는 `a.b`, `a.b${x}` 는 `a`. */
const dynamicPrefixes = new Set([
  ...DYNAMIC_PREFIXES,
  ...[...source.matchAll(/`([A-Za-z0-9_.]+)\$\{/g)]
    .map(m => m[1])
    .filter(text => roots.has(text.split('.')[0]))
    .map(text =>
      text.endsWith('.') ? text.slice(0, -1) : text.split('.').slice(0, -1).join('.')
    ),
]);

const koLeaves = leaves(ko);

describe('twin locales', () => {
  // 한국어는 복수형을 가르지 않는다(`a`), 영어는 가른다(`a_one` · `a_other`). 복수형 꼬리를 떼고 견준다.
  it('ko and en have the same keys', () => {
    const base = (keys: string[]) =>
      [...new Set(keys.map(key => key.replace(PLURAL, '')))].sort();
    expect(base(leaves(en))).toEqual(base(koLeaves));
  });

  it('every key the code uses exists', () => {
    const has = (key: string) =>
      koLeaves.some(
        leaf =>
          leaf === key || leaf.replace(PLURAL, '') === key || leaf.startsWith(`${key}.`)
      );
    expect([...literalKeys].filter(key => !has(key)).sort()).toEqual([]);
    expect([...dynamicPrefixes].filter(prefix => !has(prefix)).sort()).toEqual([]);
  });

  it('every key is used by the code', () => {
    const used = (leaf: string) => {
      const base = leaf.replace(PLURAL, '');
      if (literalKeys.has(base)) return true;
      const parts = base.split('.');
      for (let i = parts.length - 1; i > 0; i--) {
        const prefix = parts.slice(0, i).join('.');
        if (literalKeys.has(prefix) || dynamicPrefixes.has(prefix)) return true;
      }
      return false;
    };
    expect(koLeaves.filter(leaf => !used(leaf))).toEqual([]);
  });
});
