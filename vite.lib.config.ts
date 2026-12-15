import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';

import {isExternal, packageAliases, packageInfo} from './scripts/package-info.mjs';

const ROOT = import.meta.dirname;
const {entries, externals} = packageInfo(ROOT);

/**
 * npm 라이브러리(src/)의 JS 빌드. 결과는 dist-lib/ 이고 scripts/build-lib.mjs 가 CSS · 타입 선언을 더한다.
 * dependencies · peerDependencies 는 묶지 않는다(소비자의 번들러가 하나로 모은다).
 *
 * 모듈을 보존한다(`preserveModules`). 파일은 `src` 의 경로대로 놓이고 진입점 넷은 dist-lib/ 바로 아래에 있다.
 * 소비자가 쓰는 모듈만 남긴다. 진입점의 일부만 가져오는 쪽의 번들러가 닿지 않는 모듈을 통째로 떨군다. 여러 모듈을
 * 한 조각으로 합치면 그 조각의 맨 위 코드(레지스트리 · 문구 등)가 함께 남는다(docs/guides/publishing.md 의 "묶음
 * 무게").
 */
export default defineConfig({
  plugins: [react()],
  resolve: {alias: packageAliases(ROOT)},
  worker: {format: 'es'},
  build: {
    outDir: 'dist-lib',
    emptyOutDir: false,
    copyPublicDir: false,
    sourcemap: true,
    minify: false,
    target: 'es2022',
    lib: {entry: entries, formats: ['es']},
    rolldownOptions: {
      external: id => isExternal(id, externals),
      output: {
        preserveModules: true,
        preserveModulesRoot: 'src',
        entryFileNames: '[name].js',
      },
    },
  },
});
