/**
 * 진입점에서 일부만 가져올 때의 무게를 잰다.
 *
 * 소비자의 번들러가 하는 대로 묶는다: 진입점에서 이름 몇 개를 가져오는 파일을 vite 로 빌드하고(줄임, 디스크에 쓰지
 * 않는다) 남은 코드의 바이트를 센다. `dependencies` · `peerDependencies` 는 소비자가 따로 받으므로 묶지 않는다.
 *
 *   ./node scripts/entry-weight.mjs             # 이 저장소의 dist-lib/ 를 잰다(먼저 ./run build:lib)
 *   ./node scripts/entry-weight.mjs --verbose   # 묶은 코드가 가져오는 바깥 패키지도 적는다
 *
 * `scripts/pack-smoke-browser.mjs` 가 tarball 을 설치한 폴더에 같은 측정을 실행해 한도를 본다.
 */
import {existsSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

import {build} from 'vite';

import {isExternal} from './package-info.mjs';

/**
 * 재는 경우. `entry` 는 `package.json` 의 `exports` 키이고 `names` 는 거기서 가져오는 이름이다. `limit` 은 설치된
 * tarball 에서 넘으면 안 되는 바이트다(없으면 재기만 한다). 한도는 잰 값에 여유를 둔 위쪽 경계다. 잰 값과 한도의
 * 까닭은 docs/guides/publishing.md 의 "묶음 무게" 에 있다. 한도를 올릴 때는 그 표도 함께 고친다.
 *
 * @type {readonly {name: string; entry: string; names: readonly string[]; limit?: number}[]}
 */
export const ENTRY_WEIGHT_CASES = [
  {
    name: 'core: 스키마 여섯과 상수',
    entry: './core',
    names: [
      'twinDocumentSchema',
      'twinChannelKeySchema',
      'twinChannelValueSchema',
      'twinBindingsReplaceSchema',
      'twinScenarioCreateSchema',
      'twinScenarioUpdateSchema',
      'TWIN_SCENE_NAME_MAX',
    ],
    limit: 16_000,
  },
  {
    name: 'core: 상수만',
    entry: './core',
    names: ['TWIN_SCENE_NAME_MAX', 'TWIN_CHANNEL_KEY_PATTERN'],
  },
  {
    name: 'core: 문서 · 기록 · 값 함수',
    entry: './core',
    names: [
      'parseTwinDocument',
      'serializeTwinDocument',
      'encodeSegment',
      'decodeSegment',
      'staleKeysAt',
    ],
    limit: 16_000,
  },
  {
    name: 'core: defaultTwinNodes',
    entry: './core',
    names: ['defaultTwinNodes'],
    limit: 21_000,
  },
  {
    name: 'core: builtinTwinAssets',
    entry: './core',
    names: ['builtinTwinAssets'],
    limit: 80_000,
  },
  {name: '루트: twinI18n 만', entry: '.', names: ['twinI18n'], limit: 64_000},
  {
    name: '루트: createThumbnailSession 만',
    entry: '.',
    names: ['createThumbnailSession'],
  },
  {
    name: 'viewer: TWIN_VR_DEFAULTS 만',
    entry: './viewer',
    names: ['TWIN_VR_DEFAULTS'],
    limit: 4_000,
  },
  {name: 'viewer: TwinViewer', entry: './viewer', names: ['TwinViewer']},
  {name: 'editor: TwinSceneEditor', entry: './editor', names: ['TwinSceneEditor']},
];

/**
 * 패키지 폴더(`package.json` 이 있는 곳)의 진입점을 경우마다 묶어 무게를 돌려준다. `externals` 는 묶은 코드가 바깥
 * 패키지에서 가져오는 경로다(무게에 들지 않는다).
 *
 * @param {string} packageDir
 * @param {{workDir?: string}} [options] 임시 진입 파일을 둘 폴더. 끝나면 지운다.
 * @returns {Promise<{name: string; bytes: number; externals: string[]; limit?: number}[]>}
 */
export async function measureEntryWeights(packageDir, options = {}) {
  const pkg = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'));
  const external = [
    ...Object.keys(pkg.dependencies ?? {}),
    ...Object.keys(pkg.peerDependencies ?? {}),
  ];
  const workDir = options.workDir ?? join(packageDir, 'node_modules/.tmp/entry-weight');
  rmSync(workDir, {recursive: true, force: true});
  mkdirSync(workDir, {recursive: true});
  const results = [];
  try {
    for (const [index, item] of ENTRY_WEIGHT_CASES.entries()) {
      const target = pkg.exports?.[item.entry]?.import;
      if (typeof target !== 'string') {
        throw new Error(`exports 에 ${item.entry} 의 import 가 없다`);
      }
      const from = resolve(packageDir, target);
      if (!existsSync(from)) {
        throw new Error(`${from} 이 없다. 먼저 라이브러리를 빌드한다`);
      }
      const input = join(workDir, `case-${index}.js`);
      // 가져온 이름을 쓰는 곳이 있어야 번들러가 남긴다.
      writeFileSync(
        input,
        `import {${item.names.join(', ')}} from ${JSON.stringify(from)};\n` +
          `globalThis.__entryWeight = [${item.names.join(', ')}];\n`
      );
      const output = await build({
        root: workDir,
        configFile: false,
        envFile: false,
        publicDir: false,
        logLevel: 'silent',
        build: {
          write: false,
          minify: true,
          target: 'es2022',
          modulePreload: false,
          rolldownOptions: {input, external: id => isExternal(id, external)},
        },
      });
      const chunks = (Array.isArray(output) ? output : [output])
        .flatMap(part => part.output)
        .filter(part => part.type === 'chunk');
      results.push({
        name: item.name,
        bytes: chunks.reduce((sum, chunk) => sum + Buffer.byteLength(chunk.code), 0),
        externals: [
          ...new Set(
            chunks
              .flatMap(chunk => chunk.imports)
              .filter(id => isExternal(id, external))
          ),
        ].sort(),
        ...(item.limit !== undefined && {limit: item.limit}),
      });
    }
  } finally {
    rmSync(workDir, {recursive: true, force: true});
  }
  return results;
}

/** 측정 결과를 줄마다 `이름 바이트 바깥 패키지 수` 로 적는다. `verbose` 면 바깥 패키지의 경로를 모두 적는다. */
export function formatEntryWeights(results, {verbose = false} = {}) {
  const width = Math.max(...results.map(result => result.name.length));
  return results
    .map(result => {
      const bytes = result.bytes.toLocaleString('en-US').padStart(9);
      const limit =
        result.limit === undefined
          ? ''
          : ` (한도 ${result.limit.toLocaleString('en-US')})`;
      const externals = verbose
        ? result.externals.join(' ') || '-'
        : `${result.externals.length}개`;
      return `${result.name.padEnd(width)} ${bytes} B${limit}  바깥: ${externals}`;
    })
    .join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = resolve(import.meta.dirname, '..');
  const verbose = process.argv.includes('--verbose');
  console.log(formatEntryWeights(await measureEntryWeights(root), {verbose}));
}
