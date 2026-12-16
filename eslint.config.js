import js from '@eslint/js';
import {defineConfig, globalIgnores} from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import storybook from 'eslint-plugin-storybook';
import globals from 'globals';
import tseslint from 'typescript-eslint';

import {BOUNDARY_EXCEPTIONS} from './scripts/boundary-exceptions.mjs';

// 라이브러리(src/)와 데모 앱(demo/)의 경계(docs/guides/demo-app.md). ESLint 가 보지 못하는 동적 import ·
// new URL · vi.mock 의 경로는 src/boundary.test.ts 가 본다.
const GUIDE = 'docs/guides/demo-app.md 를 본다.';

// 라이브러리 안의 층(docs/plans/controlled-components-roadmap.md §4.2). 같은 파일에 맞는 블록이 여럿이면 뒤의
// no-restricted-imports 가 앞의 것을 통째로 덮으므로, 층 블록마다 라이브러리 공통 규칙을 함께 넣는다.
const LAYERS = 'docs/plans/controlled-components-roadmap.md §4.2 를 본다.';

/** src/ 의 모든 파일: 자기 src/(@/…)와 npm 패키지만 가져온다. */
const LIBRARY_PATTERNS = [
  {
    regex: '^~/',
    message: `라이브러리는 데모 앱(~/…)을 가져오지 않는다. ${GUIDE}`,
  },
  {
    regex: '^@cvprun/twin(/|$)',
    message: `라이브러리 안에서는 패키지 이름 대신 @/… 를 쓴다. ${GUIDE}`,
  },
  {
    regex: '^\\.\\.?/',
    message: `라이브러리 안에서는 상대 경로 대신 @/… 를 쓴다. ${GUIDE}`,
  },
];

/** 진입점 파일. 진입점 모듈은 이 파일끼리만 가져온다. */
const ENTRY_FILES = [
  'src/index.ts',
  'src/core.ts',
  'src/editor.ts',
  'src/viewer.ts',
  'src/testing.ts',
];

/** 진입점 모듈(정확히 이 이름만. `@/editor/…` 는 폴더 안의 모듈이라 해당하지 않는다). */
const ENTRY_PATHS = ['@/core', '@/index', '@/editor', '@/viewer', '@/testing'].map(
  name => ({
    name,
    message: `진입점은 진입점 파일(${ENTRY_FILES.join(' · ')})만 가져온다. 모듈을 직접 가져온다. ${LAYERS}`,
  })
);

/** 시험 · 스토리는 층 규칙 밖이다(host 로 그리거나 진입점으로 조립해 본다). */
const TESTS_AND_STORIES = ['**/*.test.{ts,tsx}', '**/*.stories.{ts,tsx}'];

/** 아직 층 규칙을 어기는 파일(scripts/boundary-exceptions.mjs, D13). */
const EXCEPTION_FILES = BOUNDARY_EXCEPTIONS.map(exception => exception.path);

/** L1 화면 조각: host · 세션 스토어 · 데이터 훅을 가져오지 않는다. 데이터와 콜백은 props 로 받는다. */
const L1_PATTERNS = [
  {
    regex: '^@/host(/|$)',
    message: `L1 화면 조각은 host 를 부르지 않는다. 데이터와 콜백을 props 로 받고 L2 훅이 host 를 잇는다. ${LAYERS}`,
  },
  {
    regex: '^@/[^/]+/state(/|$)',
    message: `L1 화면 조각은 세션 스토어를 가져오지 않는다. 상태는 props 로 받는다. ${LAYERS}`,
  },
  {
    regex: '^@/[^/]+/hooks(/|$)',
    message: `L1 화면 조각은 L2 데이터 훅을 가져오지 않는다. 훅의 값은 L3 가 props 로 넘긴다. ${LAYERS}`,
  },
];

/** 세션 스토어: React · host 없이 순수하다. */
const STATE_PATTERNS = [
  {
    regex: '^react(-dom)?(/|$)',
    message: `세션 스토어는 React 를 쓰지 않는다(zustand/vanilla · zundo 만). ${LAYERS}`,
  },
  {
    regex: '^@/host(/|$)',
    message: `세션 스토어는 host 를 부르지 않는다. ${LAYERS}`,
  },
];

/** 순수 로직(lib/): 화면 · host 쪽 폴더에 기대지 않는다. */
const LIB_PATTERNS = [
  {
    regex: '^@/(editor|viewer|host|canvas|scene)(/|$)',
    message: `lib/ 는 editor · viewer · host · canvas · scene 을 가져오지 않는다. 함께 쓰는 것은 lib/ 로 옮긴다. ${LAYERS}`,
  },
];

/** @param {object[]} patterns @param {object[]} [paths] */
function restrictImports(patterns, paths = []) {
  return {'no-restricted-imports': ['error', {paths, patterns}]};
}

/**
 * eslint-plugin-react-hooks 7.1 의 React Compiler 검증(렌더 중 ref 읽기 · effect 안 setState · 수동 메모 보존)을
 * 끌 파일. 비어 있다. 옮긴 코드가 검증에 걸리면 고치고, 고칠 수 없는 것만 까닭과 함께 적는다.
 */
/** @type {string[]} */
const COMPILER_EXCEPTIONS = [];

export default defineConfig([
  globalIgnores([
    'dist',
    'dist-lib',
    'storybook-static',
    'node_modules',
    '.node',
    '.n',
    '.wrangler',
    '.pack-smoke',
    'playwright-report',
    'test-results',
  ]),
  {
    files: ['**/*.{ts,tsx,js,mjs}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        {argsIgnorePattern: '^_', varsIgnorePattern: '^_'},
      ],
      '@typescript-eslint/no-empty-object-type': ['error', {allowInterfaces: 'always'}],
    },
  },
  {
    files: [
      '*.{ts,js,mjs}',
      'scripts/**/*.mjs',
      'e2e-tests/**/*.ts',
      '.storybook/main.ts',
    ],
    languageOptions: {globals: globals.node},
  },
  {
    files: ['src/**/*.{ts,tsx}', 'demo/**/*.{ts,tsx}', '.storybook/**/*.tsx'],
    languageOptions: {globals: globals.browser},
    plugins: {'react-hooks': reactHooks, 'react-refresh': reactRefresh},
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', {allowConstantExport: true}],
    },
  },
  ...(COMPILER_EXCEPTIONS.length > 0
    ? [
        {
          files: COMPILER_EXCEPTIONS,
          rules: {
            'react-hooks/refs': 'off',
            'react-hooks/set-state-in-effect': 'off',
            'react-hooks/immutability': 'off',
            'react-hooks/preserve-manual-memoization': 'off',
          },
        },
      ]
    : []),
  // 라이브러리: 자기 src/(@/…)와 npm 패키지만 가져온다. 진입점 파일 밖의 모듈은 진입점을 가져오지 않는다.
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: restrictImports(LIBRARY_PATTERNS),
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: [...ENTRY_FILES, ...TESTS_AND_STORIES],
    rules: restrictImports(LIBRARY_PATTERNS, ENTRY_PATHS),
  },
  // 층 규칙. 예외 목록의 파일은 위의 라이브러리 규칙만 받는다.
  {
    files: [
      'src/editor/components/**/*.{ts,tsx}',
      'src/viewer/components/**/*.{ts,tsx}',
      'src/scene/*.tsx',
      'src/canvas/*.tsx',
    ],
    ignores: [...TESTS_AND_STORIES, ...EXCEPTION_FILES],
    rules: restrictImports([...LIBRARY_PATTERNS, ...L1_PATTERNS], ENTRY_PATHS),
  },
  {
    files: ['src/editor/state/**/*.{ts,tsx}'],
    ignores: [...TESTS_AND_STORIES, ...EXCEPTION_FILES],
    rules: restrictImports([...LIBRARY_PATTERNS, ...STATE_PATTERNS], ENTRY_PATHS),
  },
  {
    files: ['src/lib/**/*.{ts,tsx}'],
    ignores: [...TESTS_AND_STORIES, ...EXCEPTION_FILES],
    rules: restrictImports([...LIBRARY_PATTERNS, ...LIB_PATTERNS], ENTRY_PATHS),
  },
  // 데모 앱: 자기 demo/(~/…)와 라이브러리의 공개 진입점(패키지 이름) · npm 패키지만 가져온다.
  {
    files: ['demo/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^@/',
              message: `데모 앱은 라이브러리를 패키지 이름(공개 진입점)으로만 가져온다. ${GUIDE}`,
            },
            {
              regex: '^\\.\\.?/',
              message: `데모 앱 안에서는 상대 경로 대신 ~/… 를 쓴다. ${GUIDE}`,
            },
          ],
        },
      ],
    },
  },
  // E2E 는 빌드한 데모 앱만 다룬다.
  {
    files: ['e2e-tests/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^[@~]/',
              message: `E2E 는 src · demo 를 가져오지 않는다. ${GUIDE}`,
            },
          ],
        },
      ],
    },
  },
  ...storybook.configs['flat/recommended'],
  {
    files: ['**/*.stories.{ts,tsx}', '.storybook/**/*.tsx'],
    rules: {'react-refresh/only-export-components': 'off'},
  },
]);
