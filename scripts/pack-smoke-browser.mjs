/**
 * 트윈 패키지의 브라우저 스모크(`scripts/pack-check.mjs` 가 tarball 스모크 뒤에 부른다, docs/guides/publishing.md).
 *
 * 소비자처럼 tarball 을 설치한 폴더에서 두 가지를 본다.
 *
 * 1. 묶음 무게: 진입점에서 일부만 가져온 묶음이 한도를 넘지 않는다(`scripts/entry-weight.mjs` 의 `limit`). 스키마나
 *    문구만 쓰는 쪽(서버 · CLI)이 빌더 · 화면 전부를 싣게 되면 여기서 실패한다.
 * 2. 동작: 네 진입점을 가져와 `defaultTwinNodes()` 로 `TwinCanvas` 를 그리는 페이지를 `vite build` 하고, 데모 앱과
 *    같은 CSP(`public/_headers`)로 띄워 헤드리스 Chromium 에서 연다. 캔버스가 그림을 한 장 내고, 응답 오류(4xx ·
 *    5xx) · 콘솔 오류 · 경고 · 페이지 오류 · CSP 위반이 0 이다. 모듈을 보존한 빌드는 파일이 수백 개라, 가져오기
 *    순서가 어긋나면(순환 등) 소스의 시험이 아니라 여기서 드러난다.
 */
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

import {chromium} from '@playwright/test';
import react from '@vitejs/plugin-react';
import {build, preview} from 'vite';

import {formatEntryWeights, measureEntryWeights} from './entry-weight.mjs';
import {packageInfo} from './package-info.mjs';

/** `public/_headers` 의 `/*` 절에서 CSP 를 읽는다. */
function demoCsp(root) {
  const line = readFileSync(join(root, 'public/_headers'), 'utf8')
    .split('\n')
    .find(l => l.trim().startsWith('Content-Security-Policy:'));
  if (!line) throw new Error('public/_headers 에 CSP 가 없다');
  return line.trim().slice('Content-Security-Policy:'.length).trim();
}

/**
 * 헤드리스 Chromium 의 소프트웨어 WebGL(SwiftShader)이 픽셀을 읽을 때 남기는 드라이버 성능 알림. 패키지의 경고가
 * 아니고 GPU 가 있는 브라우저에는 없다. 이 한 줄만 거른다(`e2e-tests/fixtures.ts` 와 같다).
 */
const SWIFTSHADER_STALL =
  /^\[\.WebGL-[^\]]+\]GL Driver Message \(OpenGL, Performance, .*GPU stall due to ReadPixels( \(this message will no longer repeat\))?$/;

const page = name => `
import {createElement, createRef} from 'react';
import {createRoot} from 'react-dom/client';
import {config as zodConfig} from 'zod';

import '${name}/style.css';

// CSP 에 'unsafe-eval' 이 없는 앱이 하는 대로, zod 가 eval 을 떠보지 않게 처음에 끈다(docs/guides/publishing.md).
zodConfig({jitless: true});

// CSP 위반을 모은다.
const violations = [];
document.addEventListener('securitypolicyviolation', event => {
  violations.push(event.violatedDirective + ' ' + event.blockedURI);
});

async function run() {
  // 소비자처럼 진입점을 늦게 읽는다(앞의 스모크와 같다).
  const [root, core, editor, viewer] = await Promise.all([
    import('${name}'),
    import('${name}/core'),
    import('${name}/editor'),
    import('${name}/viewer'),
  ]);
  const nodes = core.defaultTwinNodes();
  const canvasRef = createRef();
  createRoot(document.getElementById('root')).render(
    createElement(root.TwinCanvas, {ref: canvasRef, nodes, readOnly: true})
  );
  // 렌더러가 서면 핸들의 view 가 생긴다. 그 뒤 한 장을 받아 그림이 나오는지 본다.
  let shot = null;
  const deadline = performance.now() + 20000;
  while (!shot && performance.now() < deadline) {
    await new Promise(resolve => requestAnimationFrame(resolve));
    if (canvasRef.current && canvasRef.current.view) {
      shot = canvasRef.current.capture();
    }
  }
  return {
    exports: [root, core, editor, viewer].map(entry => Object.keys(entry).length),
    // 루트는 같은 값을 다시 낸다(모듈이 두 벌로 묶이지 않았다).
    sameCore: root.defaultTwinNodes === core.defaultTwinNodes,
    sameEditor: root.TwinSceneEditor === editor.TwinSceneEditor,
    sameViewer: root.TwinViewer === viewer.TwinViewer,
    nodes: nodes.map(node => node.source.builderId),
    canvases: document.querySelectorAll('canvas').length,
    shot: shot ? shot.slice(0, shot.indexOf(',')) : null,
    violations,
  };
}

run().then(
  result => (window.__smoke = result),
  error => (window.__smoke = {error: String((error && error.stack) || error)})
);
`;

/** 설치된 tarball 의 묶음 무게가 한도 안인지 본다. 넘은 경우의 줄을 돌려준다. */
async function weightProblems(installed, smoke) {
  const results = await measureEntryWeights(installed, {
    workDir: join(smoke, 'entry-weight'),
  });
  console.log(formatEntryWeights(results));
  const limited = results.filter(result => result.limit !== undefined);
  if (limited.length === 0) {
    return ['묶음 무게의 한도가 하나도 없다(scripts/entry-weight.mjs)'];
  }
  return limited
    .filter(result => result.bytes > result.limit)
    .map(
      result =>
        `묶음 무게: "${result.name}" 이 ${result.bytes.toLocaleString('en-US')} B 로 한도 ` +
        `${result.limit.toLocaleString('en-US')} B 를 넘는다`
    );
}

/** @param {{root: string, smoke: string}} options */
export default async function browserSmoke({root, smoke}) {
  // 이 저장소가 쓰기로 한 포트만 쓴다(E2E 의 preview 포트. pack 단계는 E2E 와 함께 실행되지 않는다).
  const {name, previewPort} = packageInfo(root);
  const problems = await weightProblems(
    join(smoke, 'node_modules', ...name.split('/')),
    smoke
  );

  const dir = join(smoke, 'browser');
  mkdirSync(dir, {recursive: true});
  writeFileSync(join(dir, 'main.js'), page(name));
  writeFileSync(
    join(dir, 'index.html'),
    '<!doctype html><html><body><div id="root" style="width:640px;height:360px"></div>' +
      '<script type="module" src="/main.js"></script></body></html>\n'
  );

  await build({
    root: dir,
    configFile: false,
    logLevel: 'warn',
    // 소비자처럼 React 플러그인을 켠다(의존성의 "use client" 지시문을 처리한다).
    plugins: [react()],
    build: {
      // 이 빌드는 동작만 본다(소비자 조각 크기는 앞의 스모크가 본다).
      chunkSizeWarningLimit: 4096,
    },
  });

  const server = await preview({
    root: dir,
    configFile: false,
    logLevel: 'warn',
    preview: {
      port: previewPort,
      strictPort: true,
      headers: {'Content-Security-Policy': demoCsp(root)},
    },
  });
  const browser = await chromium.launch();
  try {
    const tab = await browser.newPage();
    tab.on('console', message => {
      const kind = message.type();
      if (kind === 'warning' && SWIFTSHADER_STALL.test(message.text())) return;
      // 경고도 오류와 같이 본다.
      if (kind === 'error' || kind === 'warning') {
        problems.push(`console ${kind}: ${message.text()}`);
      }
    });
    tab.on('pageerror', error => problems.push(`pageerror: ${error.message}`));
    tab.on(
      'response',
      response =>
        response.status() >= 400 &&
        problems.push(`${response.status()} ${response.url()}`)
    );
    await tab.goto(`http://localhost:${previewPort}/`);
    const done = await tab
      .waitForFunction(() => '__smoke' in globalThis, null, {timeout: 30_000})
      .then(() => true)
      .catch(() => false);
    const result = done ? await tab.evaluate(() => globalThis.__smoke) : null;
    console.log('브라우저 스모크:', JSON.stringify(result));
    if (!result) problems.push('30초 안에 끝나지 않았다');
    else if (result.error) problems.push(result.error);
    else {
      if (result.exports.some(count => count === 0)) {
        problems.push('내보낸 것이 없는 진입점이 있다');
      }
      if (!result.sameCore || !result.sameEditor || !result.sameViewer) {
        problems.push('루트가 core · editor · viewer 와 다른 값을 낸다');
      }
      if (result.nodes.join(',') !== 'sky-dome,ground-plane') {
        problems.push(`새 씬의 첫 노드가 하늘 · 지면이 아니다: ${result.nodes}`);
      }
      if (result.canvases !== 1) problems.push('캔버스가 하나가 아니다');
      if (!result.shot?.startsWith('data:image/')) {
        problems.push('캔버스가 20초 안에 그림을 내지 않았다');
      }
      if (result.violations.length > 0) {
        problems.push(`CSP 위반: ${result.violations.join(', ')}`);
      }
    }
  } finally {
    await browser.close();
    await new Promise(resolve => server.httpServer.close(resolve));
  }
  if (problems.length > 0) {
    throw new Error(`브라우저 스모크 실패:\n${problems.join('\n')}`);
  }
}
