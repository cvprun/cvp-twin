import {existsSync, readdirSync, readFileSync, statSync} from 'node:fs';
import {dirname, join, relative} from 'node:path';
import {pathToFileURL} from 'node:url';

import {describe, expect, it} from 'vitest';

/**
 * 라이브러리(src/)와 데모 앱(demo/)의 경계 시험(docs/guides/demo-app.md). ESLint 의 `no-restricted-imports`
 * 는 `import` 선언만 본다. 동적 `import('…')` · 타입의 `import('…')` · `new URL('…')` · `vi.mock('…')` 의
 * 경로는 이 시험이 소스 글자를 읽어 같은 규칙으로 본다.
 *
 * `@cvprun/twin/core`(src/core.ts)에서 닿는 모듈은 React · three · DOM 전역을 쓰지 않는다. Worker · CLI 가 그대로
 * 가져오기 때문이다(docs/guides/api.md).
 *
 * 라이브러리 안의 층(docs/plans/controlled-components-roadmap.md §4.2)도 같은 방법으로 본다. 아직 어기는 파일은
 * `scripts/boundary-exceptions.mjs` 의 `BOUNDARY_EXCEPTIONS` 에 있고 `eslint.config.js` 와 이 시험이 함께 읽는다.
 */

const REPO_DIR = join(__dirname, '..');
const PKG = JSON.parse(readFileSync(join(REPO_DIR, 'package.json'), 'utf8')) as {
  name: string;
  exports: Record<string, unknown>;
};

/** 데모가 가져와도 되는 패키지 경로: exports 의 JS 진입점과 CSS. */
const PUBLIC_SPECIFIERS = new Set(
  Object.keys(PKG.exports)
    .filter(key => key !== './package.json')
    .map(key => (key === '.' ? PKG.name : `${PKG.name}/${key.slice(2)}`))
);

/** 소스에서 주석을 지운다. 문자열 · 템플릿 문자열 안의 `//` · `/*` 는 그대로 둔다. */
function stripComments(source: string): string {
  let out = '';
  let i = 0;
  let quote: string | null = null;
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];
    if (quote) {
      out += ch;
      if (ch === '\\') {
        out += next ?? '';
        i += 2;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      i += 1;
      continue;
    }
    if (ch === '/' && next === '/') {
      const end = source.indexOf('\n', i);
      i = end === -1 ? source.length : end;
      continue;
    }
    if (ch === '/' && next === '*') {
      const end = source.indexOf('*/', i + 2);
      const block = source.slice(i, end === -1 ? source.length : end + 2);
      // 줄 번호가 어긋나지 않게 줄바꿈은 남긴다.
      out += block.replace(/[^\n]/g, '');
      i = end === -1 ? source.length : end + 2;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
    }
    out += ch;
    i += 1;
  }
  return out;
}

interface ImportSpecifier {
  path: string;
  line: number;
}

const SPECIFIER_PATTERNS: readonly RegExp[] = [
  /\bfrom\s*['"]([^'"]+)['"]/g,
  /\bimport\s*['"]([^'"]+)['"]/g,
  /\bimport\s*\(\s*['"`]([^'"`]+)['"`]/g,
  /\bnew\s+URL\s*\(\s*['"`]([^'"`]+)['"`]/g,
  /\bvi\s*\.\s*(?:mock|doMock|unmock|importActual|importMock)\s*\(\s*['"`]([^'"`]+)['"`]/g,
];

/** 소스가 가리키는 모듈 경로를 모두 뽑는다(주석 안의 글자는 무시). */
function importSpecifiers(source: string): ImportSpecifier[] {
  const code = stripComments(source);
  const found: ImportSpecifier[] = [];
  for (const pattern of SPECIFIER_PATTERNS) {
    for (const match of code.matchAll(pattern)) {
      const index = match.index ?? 0;
      found.push({
        path: match[1],
        line: code.slice(0, index).split('\n').length,
      });
    }
  }
  return found.sort((a, b) => a.line - b.line || a.path.localeCompare(b.path));
}

/** 라이브러리 안의 파일이 가져와서는 안 되는 경로인가. */
function violatesLibrary(path: string): boolean {
  return (
    path.startsWith('~/') ||
    path.startsWith('./') ||
    path.startsWith('../') ||
    path === PKG.name ||
    path.startsWith(`${PKG.name}/`)
  );
}

/** 데모 앱 안의 파일이 가져와서는 안 되는 경로인가. */
function violatesDemo(path: string): boolean {
  if (path.startsWith('@/') || path.startsWith('./') || path.startsWith('../')) {
    return true;
  }
  if (path === PKG.name || path.startsWith(`${PKG.name}/`)) {
    return !PUBLIC_SPECIFIERS.has(path);
  }
  return false;
}

function sourceFiles(dir: string): string[] {
  if (!existsSync(dir)) {
    return [];
  }
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      out.push(...sourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(name) && !name.endsWith('.d.ts')) {
      out.push(full);
    }
  }
  return out;
}

function violations(files: string[], test: (path: string) => boolean): string[] {
  const out: string[] = [];
  for (const file of files) {
    for (const spec of importSpecifiers(readFileSync(file, 'utf8'))) {
      if (test(spec.path)) {
        out.push(`${relative(REPO_DIR, file)}:${spec.line} ${spec.path}`);
      }
    }
  }
  return out;
}

describe('importSpecifiers', () => {
  it('collects static, side-effect, dynamic, type, URL and mock specifiers', () => {
    const source = [
      "import {a} from '@/lib/a';",
      "import '@/index.css';",
      "const b = await import('@/lib/b');",
      "type C = import('@/types/c').C;",
      "new Worker(new URL('@/lib/d.ts', import.meta.url));",
      "vi.mock('@/hooks/e', () => ({}));",
      "const f = await vi.importActual('@/lib/f');",
      "export {g} from './g';",
    ].join('\n');
    expect(importSpecifiers(source)).toEqual([
      {path: '@/lib/a', line: 1},
      {path: '@/index.css', line: 2},
      {path: '@/lib/b', line: 3},
      {path: '@/types/c', line: 4},
      {path: '@/lib/d.ts', line: 5},
      {path: '@/hooks/e', line: 6},
      {path: '@/lib/f', line: 7},
      {path: './g', line: 8},
    ]);
  });

  it('ignores text inside comments but keeps strings that contain comment markers', () => {
    const source = [
      "// import {x} from '@/lib/x';",
      "/* vi.mock('@/hooks/y') */",
      "const url = 'https://example.com/a'; import {z} from '@/lib/z';",
    ].join('\n');
    expect(importSpecifiers(source)).toEqual([{path: '@/lib/z', line: 3}]);
  });
});

describe('boundary rules', () => {
  it('lets the library import only src/ and npm packages', () => {
    expect(violatesLibrary('@/lib/a')).toBe(false);
    expect(violatesLibrary('react')).toBe(false);
    expect(violatesLibrary('~/host/store')).toBe(true);
    expect(violatesLibrary('./a')).toBe(true);
    expect(violatesLibrary('../a')).toBe(true);
    expect(violatesLibrary(PKG.name)).toBe(true);
  });

  it('lets the demo import only demo/, the public entries and npm packages', () => {
    expect(violatesDemo('~/host/store')).toBe(false);
    expect(violatesDemo(PKG.name)).toBe(false);
    expect(violatesDemo(`${PKG.name}/style.css`)).toBe(false);
    expect(violatesDemo('react')).toBe(false);
    expect(violatesDemo(`${PKG.name}/lib/internal`)).toBe(true);
    expect(violatesDemo('@/lib/a')).toBe(true);
    expect(violatesDemo('./a')).toBe(true);
  });
});

describe('repository boundaries', () => {
  it('the library imports only src/ and npm packages', () => {
    // 이 파일은 시험용 글자(`'./g'` 등)를 담고 있어 뺀다.
    const files = sourceFiles(join(REPO_DIR, 'src')).filter(
      file => file !== join(REPO_DIR, 'src', 'boundary.test.ts')
    );
    expect(violations(files, violatesLibrary)).toEqual([]);
  });

  it('the demo app imports only demo/, the public entries and npm packages', () => {
    const files = [
      ...sourceFiles(join(REPO_DIR, 'demo')),
      ...sourceFiles(join(REPO_DIR, '.storybook')),
    ];
    expect(violations(files, violatesDemo)).toEqual([]);
  });
});

/**
 * core 진입점에서 닿는 모듈이 실행할 때 가져와도 되는 바깥 패키지(허용 목록). 거부 목록이면 새 패키지
 * (`@radix-ui/*` · DOM 을 읽는 도구)를 가져와도 통과한다. zod 는 스키마가 쓰고 피어 의존이라 받아 쓰는 쪽에 늘 있다.
 */
const CORE_ALLOWED_PACKAGES = ['zod'];

/** core 가 쓰면 안 되는 DOM 전역. */
const DOM_GLOBAL_NAMES = [
  'window',
  'document',
  'navigator',
  'localStorage',
  'sessionStorage',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'HTMLElement',
  'HTMLCanvasElement',
  'HTMLImageElement',
  'HTMLVideoElement',
  'Image',
  'OffscreenCanvas',
  'createImageBitmap',
  'matchMedia',
  'self',
  'location',
  'FileReader',
  'DOMParser',
  'ResizeObserver',
  'XMLHttpRequest',
];

/**
 * 코드에서 DOM 전역을 쓴 곳을 찾는다. 속성 읽기(`x.document`) · 객체 키와 타입 속성(`document:` · `window?:`) ·
 * 그 파일이 같은 이름으로 선언한 지역 이름(`const window = …`)은 세지 않는다.
 */
function domGlobals(code: string): {name: string; line: number}[] {
  const found: {name: string; line: number}[] = [];
  for (const name of DOM_GLOBAL_NAMES) {
    if (new RegExp(`\\b(?:const|let|var|function)\\s+${name}\\b`).test(code)) continue;
    const pattern = new RegExp(`(?<![.\\w$])${name}(?![\\w$])(?!\\s*\\??:)`, 'g');
    for (const match of code.matchAll(pattern)) {
      found.push({name, line: code.slice(0, match.index).split('\n').length});
    }
  }
  return found;
}

/**
 * 실행할 때 읽히는 가져오기만 뽑는다. `import type` · `export type` 과 모든 이름이 `type` 인
 * `import {type A} from` 은 빌드에서 지워지므로 뺀다.
 */
function valueSpecifiers(source: string): ImportSpecifier[] {
  const code = stripComments(source);
  const found: ImportSpecifier[] = [];
  const statement =
    /\b(import|export)\s+(type\s+)?([^;'"]*?)\bfrom\s*['"]([^'"]+)['"]|\bimport\s*['"]([^'"]+)['"]|\bimport\s*\(\s*['"`]([^'"`]+)['"`]/g;
  for (const match of code.matchAll(statement)) {
    const line = code.slice(0, match.index).split('\n').length;
    if (match[5] || match[6]) {
      found.push({path: (match[5] ?? match[6]) as string, line});
      continue;
    }
    if (match[2]) continue;
    const clause = match[3].trim();
    const braces = /^\{([^}]*)\}$/.exec(clause);
    if (braces) {
      const names = braces[1]
        .split(',')
        .map(name => name.trim())
        .filter(Boolean);
      if (names.length > 0 && names.every(name => name.startsWith('type '))) continue;
    }
    found.push({path: match[4], line});
  }
  return found;
}

/** `@/x` 를 src/ 의 파일로 바꾼다. */
function resolveLibrary(specifier: string): string | null {
  const base = join(REPO_DIR, 'src', specifier.slice(2));
  for (const candidate of [
    `${base}.ts`,
    `${base}.tsx`,
    join(base, 'index.ts'),
    join(base, 'index.tsx'),
  ]) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

/** 진입점에서 실행할 때 `@/…` 로 닿는 모든 파일. */
function reachable(entry: string): string[] {
  const seen = new Set<string>();
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.pop() as string;
    if (seen.has(file)) continue;
    seen.add(file);
    for (const spec of valueSpecifiers(readFileSync(file, 'utf8'))) {
      if (!spec.path.startsWith('@/')) continue;
      const target = resolveLibrary(spec.path);
      if (target) queue.push(target);
    }
  }
  return [...seen].sort();
}

/** 문자열 · 템플릿 문자열의 내용을 비운다(DOM 전역을 찾을 때 글자 안의 낱말을 세지 않는다). */
function stripStrings(code: string): string {
  return code.replace(/(['"`])(?:\\.|(?!\1)[^\\])*\1/g, '""');
}

/** 가져오는 경로의 패키지 이름(`@scope/name` · `name`). 라이브러리 안(`@/…`)이면 null. */
function packageOf(specifier: string): string | null {
  if (specifier.startsWith('@/')) return null;
  return specifier.startsWith('@')
    ? specifier.split('/').slice(0, 2).join('/')
    : specifier.split('/')[0];
}

/** 소스가 실행할 때 가져오는 바깥 패키지 가운데 core 의 허용 목록 밖의 것(`줄 경로`). */
function corePackageViolations(source: string): string[] {
  return valueSpecifiers(source)
    .filter(spec => {
      const pkg = packageOf(spec.path);
      return pkg !== null && !CORE_ALLOWED_PACKAGES.includes(pkg);
    })
    .map(spec => `${spec.line} ${spec.path}`);
}

function coreViolations(files: string[]): string[] {
  const out: string[] = [];
  for (const file of files) {
    const name = relative(REPO_DIR, file);
    if (file.endsWith('.tsx')) out.push(`${name} (JSX)`);
    const source = readFileSync(file, 'utf8');
    for (const hit of corePackageViolations(source)) {
      out.push(`${name}:${hit}`);
    }
    for (const use of domGlobals(stripStrings(stripComments(source)))) {
      out.push(`${name}:${use.line} ${use.name}`);
    }
  }
  return out;
}

describe('core entry', () => {
  it('finds DOM globals but not properties, keys or local names', () => {
    const lines = (code: string) => domGlobals(code).map(use => use.name);
    expect(lines('const w = window.innerWidth;')).toEqual(['window']);
    expect(lines('const d = iframe.document;')).toEqual([]);
    expect(lines('const spec = {document: 1, window?: 2};')).toEqual([]);
    expect(lines('const window = open && wide;\nif (window) run();')).toEqual([]);
    expect(lines('const myWindow = 1;')).toEqual([]);
    expect(stripStrings("const a = 'window'; const b = `document`;")).toBe(
      'const a = ""; const b = "";'
    );
  });

  it('follows value imports only', () => {
    const source = [
      "import type {A} from '@/a';",
      "import {type B} from '@/b';",
      "import {type C, d} from '@/c';",
      "export type {E} from '@/e';",
      "export {f} from '@/f';",
      "import '@/g.css';",
      "const h = await import('@/h');",
    ].join('\n');
    expect(valueSpecifiers(source).map(spec => spec.path)).toEqual([
      '@/c',
      '@/f',
      '@/g.css',
      '@/h',
    ]);
  });

  it('lets core import zod and library modules only, at run time', () => {
    const source = [
      "import {Slot} from '@radix-ui/react-slot';",
      "import {z} from 'zod';",
      "import type {Object3D} from 'three';",
      "import {useMemo} from 'react';",
      "import {parse} from '@/lib/twin/document';",
      "const loader = await import('three/addons/loaders/GLTFLoader.js');",
    ].join('\n');
    expect(corePackageViolations(source)).toEqual([
      '1 @radix-ui/react-slot',
      '4 react',
      '6 three/addons/loaders/GLTFLoader.js',
    ]);
  });

  it('finds the browser globals a Worker or Node does not have', () => {
    const names = (code: string) => domGlobals(code).map(use => use.name);
    expect(names('const origin = location.origin;')).toEqual(['location']);
    expect(names('const reader = new FileReader();')).toEqual(['FileReader']);
    expect(names('new ResizeObserver(() => {});')).toEqual(['ResizeObserver']);
    expect(names('const scope = self;')).toEqual(['self']);
    expect(names('const at = {location: 1};')).toEqual([]);
  });

  it('reaches no React, three or DOM globals from src/core.ts', () => {
    const files = reachable(join(REPO_DIR, 'src', 'core.ts'));
    expect(files.length).toBeGreaterThan(1);
    expect(files.every(file => dirname(file).startsWith(join(REPO_DIR, 'src')))).toBe(
      true
    );
    expect(coreViolations(files)).toEqual([]);
  });
});

/**
 * 시험 도구 진입점(`src/testing.ts`)이 실행할 때 가져오지 않는 패키지. 받아 쓰는 쪽의 시험 틀이 무엇이든 쓸 수 있어야
 * 하고(vitest · Testing Library · Storybook 을 끌어오지 않는다), WebGL 이 없는 곳에서 가져와도 되어야 한다(three 에
 * 닿지 않는다).
 */
const TESTING_FORBIDDEN_PACKAGES: readonly RegExp[] = [
  /^vitest(\/|$)/,
  /^@vitest\//,
  /^@testing-library\//,
  /^storybook(\/|$)/,
  /^@storybook\//,
  /^three(\/|$)/,
  /^@react-three\//,
];

/** 시험 도구 진입점(`src/testing.ts`)이 내는 대역. 제품 진입점에서 닿으면 안 된다. */
const TEST_DOUBLE_FILES = [
  'src/host/fake-host.ts',
  'src/host/host-contract.ts',
  'src/canvas/canvas-double.tsx',
];

/**
 * 제품 진입점에서 닿으면 안 되는 시험 · 스토리 도구. 대역에 스토리의 host 와 씬, 그리고 타입 빌드가 빼는 꼴
 * (`*.testing.ts` · `testing.tsx`, tsconfig.lib.json)을 더한 것이다.
 */
const TEST_TOOL_FILES = [
  ...TEST_DOUBLE_FILES,
  'src/host/story.tsx',
  'src/host/story-scene.ts',
];
const TEST_TOOL_PATTERNS: readonly RegExp[] = [/\.testing\.ts$/, /(^|\/)testing\.tsx$/];

function isTestTool(path: string): boolean {
  return (
    TEST_TOOL_FILES.includes(path) ||
    TEST_TOOL_PATTERNS.some(pattern => pattern.test(path))
  );
}

/** 제품 진입점. 시험 도구 진입점을 뺀 나머지다. */
const PRODUCT_ENTRY_FILES = [
  'src/index.ts',
  'src/core.ts',
  'src/editor.ts',
  'src/viewer.ts',
];

/** 소스가 실행할 때 가져오는 패키지 가운데 금지된 것(`줄 경로`). 타입만 가져오는 것은 빌드에서 지워지므로 뺀다. */
function forbiddenPackages(source: string, forbidden: readonly RegExp[]): string[] {
  return valueSpecifiers(source)
    .filter(spec => forbidden.some(pattern => pattern.test(spec.path)))
    .map(spec => `${spec.line} ${spec.path}`);
}

/** 닿는 파일(저장소 루트 기준 경로) 가운데 금지된 것. */
function reachedAmong(
  files: readonly string[],
  forbidden: readonly string[]
): string[] {
  return files.filter(file => forbidden.includes(file));
}

describe('testing entry', () => {
  const closureOf = (path: string) =>
    reachable(join(REPO_DIR, path)).map(file => relative(REPO_DIR, file));

  it('시험 틀 · three 를 실행할 때 가져오는 줄을 잡고, 타입만 가져오는 줄은 넘긴다', () => {
    const source = [
      "import {vi} from 'vitest';",
      "import type {Mock} from 'vitest';",
      "import {render} from '@testing-library/react';",
      "import {fn} from 'storybook/test';",
      "import type {Meta} from '@storybook/react-vite';",
      "import * as THREE from 'three';",
      "import type {Object3D} from 'three';",
      "import {Canvas} from '@react-three/fiber';",
      "import {useMemo} from 'react';",
      "import {threeish} from 'three-stdlib-like';",
    ].join('\n');

    expect(forbiddenPackages(source, TESTING_FORBIDDEN_PACKAGES)).toEqual([
      '1 vitest',
      '3 @testing-library/react',
      '4 storybook/test',
      '6 three',
      '8 @react-three/fiber',
    ]);
  });

  it('닿는 파일 가운데 시험 도구 모듈을 잡는다', () => {
    expect(
      reachedAmong(
        ['src/index.ts', 'src/host/fake-host.ts', 'src/host/host.ts'],
        TEST_DOUBLE_FILES
      )
    ).toEqual(['src/host/fake-host.ts']);
    expect(
      reachedAmong(['src/index.ts', 'src/host/host.ts'], TEST_DOUBLE_FILES)
    ).toEqual([]);
  });

  it('스토리의 host · 씬과 타입 빌드가 빼는 꼴을 시험 도구로 본다', () => {
    expect(isTestTool('src/host/story.tsx')).toBe(true);
    expect(isTestTool('src/host/story-scene.ts')).toBe(true);
    expect(isTestTool('src/lib/twin/parametric/look.testing.ts')).toBe(true);
    expect(isTestTool('src/host/testing.tsx')).toBe(true);
    expect(isTestTool('src/canvas/canvas-double.tsx')).toBe(true);
    expect(isTestTool('src/testing.ts')).toBe(false);
    expect(isTestTool('src/host/host.ts')).toBe(false);
  });

  it('src/testing.ts 에서 닿는 모듈은 시험 틀 · three 를 가져오지 않는다', () => {
    const files = closureOf('src/testing.ts');
    // 가짜 host 와 캔버스 대역이 닿아야 이 규칙이 무엇인가를 본다.
    expect(reachedAmong(files, TEST_DOUBLE_FILES).sort()).toEqual(
      [...TEST_DOUBLE_FILES].sort()
    );

    const found = files.flatMap(file =>
      forbiddenPackages(
        readFileSync(join(REPO_DIR, file), 'utf8'),
        TESTING_FORBIDDEN_PACKAGES
      ).map(hit => `${file}:${hit}`)
    );
    expect(found).toEqual([]);
  });

  // 가짜 host 가 서버의 검사를 흉내 내려고 바인딩 스키마(zod)를 읽는다. zod 는 피어 의존이라 받아 쓰는 쪽에 늘 있다.
  it('src/testing.ts 에서 닿는 모듈은 React · zod 밖의 바깥 패키지를 가져오지 않는다', () => {
    const packages = new Set(
      closureOf('src/testing.ts').flatMap(file =>
        packageSpecifiers(join(REPO_DIR, file))
      )
    );

    expect([...packages].sort()).toEqual(['react', 'zod']);
  });

  it.each(PRODUCT_ENTRY_FILES)('%s 에서 닿는 모듈에 시험 도구 모듈이 없다', entry => {
    const files = closureOf(entry);
    expect(files.length).toBeGreaterThan(1);

    expect(files.filter(isTestTool)).toEqual([]);
  });

  it('시험 도구 목록의 파일은 모두 있다', () => {
    expect(TEST_TOOL_FILES.filter(path => !existsSync(join(REPO_DIR, path)))).toEqual(
      []
    );
  });

  it('진입점 목록은 제품 진입점에 시험 도구 진입점을 더한 것이다', () => {
    expect([...ENTRY_FILES].sort()).toEqual(
      [...PRODUCT_ENTRY_FILES, 'src/testing.ts'].sort()
    );
  });
});

interface BoundaryException {
  path: string;
  reason: string;
}

// src/ 는 상대 경로를 가져오지 않으므로 저장소의 스크립트는 파일 주소로 읽는다(eslint.config.js 와 같은 목록).
const {BOUNDARY_EXCEPTIONS} = (await import(
  /* @vite-ignore */ pathToFileURL(join(REPO_DIR, 'scripts', 'boundary-exceptions.mjs'))
    .href
)) as {BOUNDARY_EXCEPTIONS: readonly BoundaryException[]};

type Layer = 'L1' | 'state' | 'lib';

/** 진입점 파일. 진입점 모듈은 이 파일끼리만 가져온다. */
const ENTRY_FILES = [
  'src/index.ts',
  'src/core.ts',
  'src/editor.ts',
  'src/viewer.ts',
  'src/testing.ts',
];

/** 진입점 모듈. `@/editor/…` 는 폴더 안의 모듈이라 해당하지 않는다. */
const ENTRY_SPECIFIERS = new Set([
  '@/core',
  '@/index',
  '@/editor',
  '@/viewer',
  '@/testing',
]);

/** 층마다 가져오지 않는 경로(eslint.config.js 의 층 블록과 같다). */
const LAYER_FORBIDDEN: Record<Layer, readonly RegExp[]> = {
  L1: [/^@\/host(\/|$)/, /^@\/[^/]+\/state(\/|$)/, /^@\/[^/]+\/hooks(\/|$)/],
  state: [/^react(-dom)?(\/|$)/, /^@\/host(\/|$)/],
  lib: [/^@\/(editor|viewer|host|canvas|scene)(\/|$)/],
};

/**
 * L1 에서 실행할 때 닿으면 안 되는 모듈: host 를 읽는 모듈과 세션 스토어. 직접 가져오는 경로만 보면 L1 이 가져온
 * 도우미가 host 를 읽어도 지나간다.
 */
const L1_UNREACHABLE: readonly RegExp[] = [
  /^src\/host\/(hooks|context)\.tsx?$/,
  /^src\/[^/]+\/state\//,
];

/** 닿는 파일(저장소 루트 기준) 가운데 L1 이 닿으면 안 되는 것. */
function l1Unreachable(files: readonly string[]): string[] {
  return files.filter(file => L1_UNREACHABLE.some(pattern => pattern.test(file)));
}

/** L1 소스(주석 제외)에 있으면 안 되는 글자. 저장소는 L3 의 기본 동작만 쓰고 host 는 L2 만 부른다. */
const L1_FORBIDDEN_TEXT = ['localStorage', 'sessionStorage', '@/host'];

function isTestOrStory(path: string): boolean {
  return /\.(test|stories)\.tsx?$/.test(path);
}

/** 저장소 루트 기준 경로(`src/…`)가 속한 층. 시험 · 스토리는 층 규칙 밖이다. */
function layerOf(path: string): Layer | null {
  if (isTestOrStory(path)) {
    return null;
  }
  if (
    /^src\/(editor|viewer)\/components\//.test(path) ||
    /^src\/(scene|canvas)\/[^/]+\.tsx$/.test(path)
  ) {
    return 'L1';
  }
  if (path.startsWith('src/editor/state/')) {
    return 'state';
  }
  if (path.startsWith('src/lib/')) {
    return 'lib';
  }
  return null;
}

/** 층에서 가져오면 안 되는 경로인가. */
function violatesLayer(layer: Layer, specifier: string): boolean {
  return LAYER_FORBIDDEN[layer].some(pattern => pattern.test(specifier));
}

/** 소스에서 층 규칙을 어긴 곳(`줄 경로` · `줄 글자`). 동적 `import()` · `vi.mock()` 도 본다. */
function layerViolations(layer: Layer, source: string): string[] {
  const out = importSpecifiers(source)
    .filter(spec => violatesLayer(layer, spec.path))
    .map(spec => `${spec.line} ${spec.path}`);
  if (layer === 'L1') {
    const code = stripComments(source);
    for (const text of L1_FORBIDDEN_TEXT) {
      let index = code.indexOf(text);
      while (index !== -1) {
        out.push(`${code.slice(0, index).split('\n').length} ${text}`);
        index = code.indexOf(text, index + text.length);
      }
    }
  }
  return out;
}

const EXCEPTION_PATHS = new Set(BOUNDARY_EXCEPTIONS.map(exception => exception.path));

/** src/ 의 파일(저장소 루트 기준 경로)과 소스. */
function librarySources(): {path: string; source: string}[] {
  return sourceFiles(join(REPO_DIR, 'src')).map(file => ({
    path: relative(REPO_DIR, file),
    source: readFileSync(file, 'utf8'),
  }));
}

describe('layer rules', () => {
  it('파일을 경로로 층에 나눈다', () => {
    expect(layerOf('src/editor/components/SceneTree.tsx')).toBe('L1');
    expect(layerOf('src/viewer/components/ValuesPanel.tsx')).toBe('L1');
    expect(layerOf('src/canvas/TwinCanvas.tsx')).toBe('L1');
    expect(layerOf('src/scene/SceneHeader.tsx')).toBe('L1');
    expect(layerOf('src/canvas/useTwinViewHotkeys.ts')).toBeNull();
    expect(layerOf('src/editor/state/store.ts')).toBe('state');
    expect(layerOf('src/lib/twin/binding.ts')).toBe('lib');
    expect(layerOf('src/editor/TwinSceneEditor.tsx')).toBeNull();
    expect(layerOf('src/editor/components/SceneTree.test.tsx')).toBeNull();
    expect(layerOf('src/viewer/components/ValuesPanel.stories.tsx')).toBeNull();
  });

  it('L1 은 host · 세션 스토어 · 데이터 훅을 가져오지 않는다', () => {
    expect(violatesLayer('L1', '@/host/hooks')).toBe(true);
    expect(violatesLayer('L1', '@/host')).toBe(true);
    expect(violatesLayer('L1', '@/editor/state/store')).toBe(true);
    expect(violatesLayer('L1', '@/viewer/hooks/useTwinReplay')).toBe(true);
    expect(violatesLayer('L1', '@/canvas/TwinCanvas')).toBe(false);
    expect(violatesLayer('L1', '@/editor/components/SceneTree')).toBe(false);
    expect(violatesLayer('L1', '@/ui/useControllableState')).toBe(false);
    expect(violatesLayer('L1', '@/hostname')).toBe(false);
  });

  it('세션 스토어는 React · host 를, lib 는 화면 · host 쪽 폴더를 가져오지 않는다', () => {
    expect(violatesLayer('state', 'react')).toBe(true);
    expect(violatesLayer('state', 'react-dom/client')).toBe(true);
    expect(violatesLayer('state', '@/host/hooks')).toBe(true);
    expect(violatesLayer('state', 'zustand/vanilla')).toBe(false);
    expect(violatesLayer('state', 'react-i18next-like')).toBe(false);
    expect(violatesLayer('lib', '@/editor/hooks/useTwinEditorHotkeys')).toBe(true);
    expect(violatesLayer('lib', '@/canvas/TwinCanvas')).toBe(true);
    expect(violatesLayer('lib', '@/scene/SceneHeader')).toBe(true);
    expect(violatesLayer('lib', '@/lib/hotkeys')).toBe(false);
    expect(violatesLayer('lib', '@/ui/cn')).toBe(false);
  });

  it('L1 이 닿으면 안 되는 모듈을 가린다', () => {
    expect(
      l1Unreachable([
        'src/host/hooks.ts',
        'src/host/context.ts',
        'src/editor/state/store.ts',
        'src/host/host.ts',
        'src/host/HostProvider.tsx',
        'src/lib/twin/document.ts',
      ])
    ).toEqual([
      'src/host/hooks.ts',
      'src/host/context.ts',
      'src/editor/state/store.ts',
    ]);
  });

  it('L1 의 저장소 · host 글자를 주석 밖에서만 찾는다', () => {
    const source = [
      '// localStorage 는 L3 가 쓴다.',
      "const raw = localStorage.getItem('k');",
      "const host = await import('@/host/hooks');",
      '/* sessionStorage */',
    ].join('\n');
    expect(layerViolations('L1', source)).toEqual([
      '3 @/host/hooks',
      '2 localStorage',
      '3 @/host',
    ]);
  });
});

describe('repository layers', () => {
  it('진입점 모듈은 진입점 파일만 가져온다', () => {
    const found = librarySources()
      .filter(({path}) => !ENTRY_FILES.includes(path) && !isTestOrStory(path))
      .flatMap(({path, source}) =>
        importSpecifiers(source)
          .filter(spec => ENTRY_SPECIFIERS.has(spec.path))
          .map(spec => `${path}:${spec.line} ${spec.path}`)
      );
    expect(found).toEqual([]);
  });

  it('L1 · 세션 스토어 · lib 는 층 규칙을 지킨다(예외 목록 밖)', () => {
    const found = librarySources().flatMap(({path, source}) => {
      const layer = layerOf(path);
      if (!layer || EXCEPTION_PATHS.has(path)) {
        return [];
      }
      return layerViolations(layer, source).map(use => `${path}:${use}`);
    });
    expect(found).toEqual([]);
  });

  it('L1 에서 실행할 때 닿는 모듈에 host 를 읽는 모듈 · 세션 스토어가 없다(예외 목록 밖)', () => {
    const found = librarySources().flatMap(({path}) => {
      if (layerOf(path) !== 'L1' || EXCEPTION_PATHS.has(path)) {
        return [];
      }
      const reached = reachable(join(REPO_DIR, path)).map(file =>
        relative(REPO_DIR, file)
      );
      return l1Unreachable(reached).map(file => `${path} → ${file}`);
    });
    expect(found).toEqual([]);
  });

  it('L1 소스에 localStorage · sessionStorage · @/host 글자가 없다(예외 목록 밖)', () => {
    const found = librarySources().flatMap(({path, source}) => {
      if (layerOf(path) !== 'L1' || EXCEPTION_PATHS.has(path)) {
        return [];
      }
      const code = stripComments(source);
      return L1_FORBIDDEN_TEXT.filter(text => code.includes(text)).map(
        text => `${path} ${text}`
      );
    });
    expect(found).toEqual([]);
  });

  it('예외 목록의 파일은 모두 있고, 층에 속하며, 아직 규칙을 어긴다', () => {
    expect(EXCEPTION_PATHS.size).toBe(BOUNDARY_EXCEPTIONS.length);
    const stale = BOUNDARY_EXCEPTIONS.flatMap(({path, reason}) => {
      if (reason.trim() === '') {
        return [`${path}: 까닭이 없다`];
      }
      const file = join(REPO_DIR, path);
      if (!existsSync(file)) {
        return [`${path}: 파일이 없다`];
      }
      const layer = layerOf(path);
      if (!layer) {
        return [`${path}: 층에 속하지 않는다`];
      }
      if (layerViolations(layer, readFileSync(file, 'utf8')).length === 0) {
        return [`${path}: 더 이상 어기지 않는다. 목록에서 뺀다`];
      }
      return [];
    });
    expect(stale).toEqual([]);
  });
});

/** 동적 `import('…')` 로만 가리키는 경로. 실행 순서에 끼지 않으므로 순환을 볼 때 뺀다. */
function dynamicOnlySpecifiers(source: string): Set<string> {
  const code = stripComments(source);
  const dynamic = new Set(
    [...code.matchAll(/\bimport\s*\(\s*['"`]([^'"`]+)['"`]/g)].map(match => match[1])
  );
  for (const match of code.matchAll(/\bfrom\s*['"]([^'"]+)['"]/g)) {
    dynamic.delete(match[1]);
  }
  return dynamic;
}

/** 라이브러리 소스(시험 · 스토리 제외)가 실행할 때 정적으로 가져오는 파일의 그래프. */
function staticImportGraph(): Map<string, string[]> {
  const graph = new Map<string, string[]>();
  for (const file of sourceFiles(join(REPO_DIR, 'src'))) {
    if (isTestOrStory(file)) continue;
    const source = readFileSync(file, 'utf8');
    const dynamic = dynamicOnlySpecifiers(source);
    const targets = valueSpecifiers(source)
      .filter(spec => spec.path.startsWith('@/') && !dynamic.has(spec.path))
      .map(spec => resolveLibrary(spec.path))
      .filter((target): target is string => target !== null);
    graph.set(file, [...new Set(targets)]);
  }
  return graph;
}

/** 그래프의 순환(강하게 이어진 묶음 가운데 파일이 둘 이상이거나 자기를 가져오는 것). */
function importCycles(graph: Map<string, string[]>): string[][] {
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const cycles: string[][] = [];
  let counter = 0;
  // 파일이 수백 개라 재귀 대신 명시적인 스택으로 깊이 우선 탐색을 한다(Tarjan).
  for (const root of graph.keys()) {
    if (index.has(root)) continue;
    const work: {node: string; next: number}[] = [{node: root, next: 0}];
    while (work.length > 0) {
      const frame = work[work.length - 1];
      const {node} = frame;
      if (frame.next === 0) {
        index.set(node, counter);
        low.set(node, counter);
        counter += 1;
        stack.push(node);
        onStack.add(node);
      }
      const edges = graph.get(node) ?? [];
      if (frame.next < edges.length) {
        const target = edges[frame.next];
        frame.next += 1;
        if (!index.has(target)) {
          work.push({node: target, next: 0});
        } else if (onStack.has(target)) {
          low.set(node, Math.min(low.get(node)!, index.get(target)!));
        }
        continue;
      }
      work.pop();
      const parent = work[work.length - 1];
      if (parent) {
        low.set(parent.node, Math.min(low.get(parent.node)!, low.get(node)!));
      }
      if (low.get(node) === index.get(node)) {
        const group: string[] = [];
        let member: string;
        do {
          member = stack.pop() as string;
          onStack.delete(member);
          group.push(member);
        } while (member !== node);
        if (group.length > 1 || edges.includes(node)) {
          cycles.push(group.map(file => relative(REPO_DIR, file)).sort());
        }
      }
    }
  }
  return cycles.sort((a, b) => a[0].localeCompare(b[0]));
}

/** 파일이 실행할 때 가져오는 바깥 패키지(`@/…` 가 아닌 것). */
function packageSpecifiers(file: string): string[] {
  return valueSpecifiers(readFileSync(file, 'utf8'))
    .map(spec => spec.path)
    .filter(path => !path.startsWith('@/'));
}

/**
 * 일부만 가져오는 소비자의 묶음 무게를 소스에서 지킨다(docs/guides/publishing.md 의 "묶음 무게"). 빌드는 모듈을
 * 보존하므로, 소비자의 번들러는 가져온 이름에서 닿는 모듈만 남긴다. 무거운 모듈이 가벼운 진입 경로에 다시 닿으면
 * 여기서 실패한다. 묶은 결과의 크기는 `pack:check` 가 잰다(`scripts/pack-smoke-browser.mjs`).
 */
describe('bundle weight', () => {
  const closureOf = (path: string) =>
    reachable(join(REPO_DIR, path)).map(file => relative(REPO_DIR, file));

  it('순환을 찾는다(둘이 서로 가져오거나 자기를 가져온다)', () => {
    const graph = new Map([
      ['/r/a.ts', ['/r/b.ts']],
      ['/r/b.ts', ['/r/c.ts']],
      ['/r/c.ts', ['/r/a.ts', '/r/d.ts']],
      ['/r/d.ts', []],
      ['/r/e.ts', ['/r/e.ts']],
    ]);
    const names = importCycles(graph).map(group =>
      group.map(file => file.split('/').pop())
    );
    expect(names).toEqual([['a.ts', 'b.ts', 'c.ts'], ['e.ts']]);
  });

  it('동적 import 로만 가리키는 경로를 가린다', () => {
    const source = [
      "import {a} from '@/a';",
      "const b = await import('@/b');",
      "const again = await import('@/a');",
    ].join('\n');
    expect([...dynamicOnlySpecifiers(source)]).toEqual(['@/b']);
  });

  it('스키마(schemas/twin.ts)는 파라메트릭 빌더에 닿지 않는다', () => {
    const closure = closureOf('src/schemas/twin.ts');
    expect(closure).toContain('src/schemas/twin.ts');
    expect(closure.filter(path => path.startsWith('src/lib/twin/parametric/'))).toEqual(
      []
    );
  });

  it('문구 묶음(i18n/resources.ts)은 i18n/ 밖의 모듈과 바깥 패키지에 닿지 않는다', () => {
    const closure = closureOf('src/i18n/resources.ts');
    expect(closure.filter(path => !path.startsWith('src/i18n/'))).toEqual([]);
    expect(
      closure.flatMap(path =>
        packageSpecifiers(join(REPO_DIR, path))
          // 문구 JSON 은 `@/i18n/locales/…` 다. 바깥 패키지만 남긴다.
          .map(specifier => `${path} ${specifier}`)
      )
    ).toEqual([]);
  });

  it('새 씬의 첫 노드(environment/defaults.ts)는 빌더 레지스트리에 닿지 않는다', () => {
    const closure = closureOf('src/lib/twin/environment/defaults.ts');
    expect(closure).not.toContain('src/lib/twin/parametric/index.ts');
    // 빌더는 하늘 · 지면 둘뿐이다(`shared.ts` 는 빌더들이 함께 쓰는 도우미다).
    expect(
      closure.filter(path => path.startsWith('src/lib/twin/parametric/builders/'))
    ).toEqual([
      'src/lib/twin/parametric/builders/ground-plane.ts',
      'src/lib/twin/parametric/builders/shared.ts',
      'src/lib/twin/parametric/builders/sky-dome.ts',
    ]);
  });

  it('내장 카탈로그(parametric/catalog.ts)는 빌더 레지스트리 · 빌더 · 바깥 패키지에 닿지 않는다', () => {
    // 서버 · CLI 가 카탈로그를 실을 때 빌더 백여 개와 메시 계산이 따라오지 않아야 한다.
    const closure = closureOf('src/lib/twin/parametric/catalog.ts');
    expect(closure).toEqual([
      'src/lib/twin/parametric/catalog-rows.ts',
      'src/lib/twin/parametric/catalog.ts',
    ]);
    expect(closure.flatMap(path => packageSpecifiers(join(REPO_DIR, path)))).toEqual(
      []
    );
  });

  it('라이브러리 소스의 정적 가져오기에 순환이 없다', () => {
    const graph = staticImportGraph();
    expect(graph.size).toBeGreaterThan(100);
    expect(importCycles(graph)).toEqual([]);
  });
});
