import react from '@vitejs/plugin-react';
import {defineConfig} from 'vitest/config';

import {packageAliases} from './scripts/package-info.mjs';

const ROOT = import.meta.dirname;

// 라이브러리(src/)와 데모 앱(demo/)의 시험. 둘 다 jsdom 이고 준비 파일이 다르다. `*.node.test.ts` 는 DOM 이 없는
// 환경(node)에서 준비 파일 없이 돈다 — core 진입점이 Node · Worker 에서 도는지 본다.
export default defineConfig({
  plugins: [react()],
  resolve: {alias: packageAliases(ROOT)},
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'lib',
          environment: 'jsdom',
          include: ['src/**/*.test.{ts,tsx}'],
          exclude: ['src/**/*.node.test.ts'],
          setupFiles: ['./src/test/setup.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'core-node',
          environment: 'node',
          include: ['src/**/*.node.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'demo',
          environment: 'jsdom',
          include: ['demo/**/*.test.{ts,tsx}'],
          setupFiles: ['./demo/test/setup.ts'],
        },
      },
    ],
  },
});
