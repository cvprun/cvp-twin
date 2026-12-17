# 게시

## 빌드

`npm run build:lib`(`scripts/build-lib.mjs`)가 `dist-lib/` 를 만든다.

1. JS: vite lib 모드(`vite.lib.config.ts`). 진입점은 `package.json` 의 `exports` 를 따르고(`"./x"` → `src/x.ts`),
   `dependencies` · `peerDependencies` 는 묶지 않는다. `three` 와 그 예제 모듈(`three/addons/…`: GLTFLoader ·
   Meshopt 디코더 · 컨트롤 · SkeletonUtils)도 묶지 않고 소비자의 `three` 를 가져온다. 모듈을 합치지 않고 보존한다
   (`preserveModules`): 진입점 다섯은 `dist-lib/` 바로 아래에 있고 나머지 파일은 `src` 의 경로대로 놓인다. `exports`
   가 진입점만 열어 두므로 안쪽 파일은 가져올 수 없다(아래 "묶음 무게")
2. 타입 선언: `tsc -p tsconfig.lib.json`. 선언 파일의 `@/…` 별칭을 상대 경로로 바꾸고 Node ESM 이 읽도록 `.js`
   확장자(폴더면 `/index.js`)를 붙인다. 공개 타입은 `three` · WebXR 의 타입을 끌어오지 않는다([이식 기준](origin.md))
3. CSS: `style.css`(Tailwind CLI 로 컴파일, Tailwind 를 쓰지 않는 소비자용) · `theme.css`(Tailwind v4 원본,
   Tailwind 를 쓰는 소비자가 자기 CSS 에서 가져온다)

## 점검

`npm run pack:check`(`scripts/pack-check.mjs`)는 라이브러리를 새로 빌드한 뒤 아래를 본다.

| 단계         | 내용                                                                                                                                                                                                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| publint      | `--strict`. 경고도 실패다                                                                                                                                                                                                                                                 |
| attw         | `--profile esm-only`. CSS · `package.json` 진입점은 뺀다                                                                                                                                                                                                                  |
| tarball 목록 | `dist-lib/**` · `package.json` · `README*.md` · `LICENSE` 만 있다. 시험 · 스토리 도구의 선언(`story*.d.ts` · `*.testing.d.ts` · `*.test.d.ts` · `*.stories.d.ts`)은 `dist-lib/` 안이어도 안 된다                                                                          |
| 가져오기     | `dist-lib` 의 JS 가 가져오는 패키지가 모두 `dependencies` · `peerDependencies` 에 있다. `node:` 는 안 된다                                                                                                                                                                |
| 스모크       | tarball 을 최소 프로젝트에 풀어 `exports` 의 진입점 다섯을 모두 가져오는 파일로 `tsc` 와 `vite build`(React 플러그인)를 경고 없이 실행한다                                                                                                                                |
| Node         | 설치된 tarball 의 `config.nodeSmokeEntries`(이 저장소는 `./core`)를 Node 로 가져온다. DOM 없이 도는 진입점이 Worker · CLI 에서 읽히는지 본다                                                                                                                              |
| 묶음 무게    | 설치된 tarball 의 진입점에서 일부만 가져온 묶음이 한도를 넘지 않는다(`scripts/pack-smoke-browser.mjs`, 아래 "묶음 무게")                                                                                                                                                  |
| 브라우저     | 설치된 tarball 의 제품 진입점 넷(시험 도구 진입점 `testing` 은 뺀다)을 가져와 `defaultTwinNodes()` 로 `TwinCanvas` 를 그리는 페이지를 데모와 같은 CSP 로 헤드리스 Chromium 에서 연다. 캔버스가 그림을 내고 응답 오류 · 콘솔 오류 · 경고 · 페이지 오류 · CSP 위반이 0 이다 |

마지막 두 단계는 Playwright 의 Chromium 이 있어야 한다(CI 와 게시 워크플로는 `pack:check` 앞에 설치한다).

## 묶음 무게

진입점의 일부만 가져오는 쪽이 있다. 서버 · CLI 는 `@cvprun/twin/core` 의 스키마와 상수만, 앱의 문구 등록은 루트의
`twinI18n` 만 쓴다. 그런 묶음에 빌더 백여 개나 화면이 따라 들어가지 않게 두 겹으로 지킨다.

- **빌드**: 모듈을 보존한다. 소비자의 번들러는 가져온 이름에서 닿는 모듈만 남기고 나머지 파일을 통째로 떨군다
  (`sideEffects` 는 CSS 뿐이다). 여러 모듈을 한 조각으로 합치면 그 조각의 맨 위 코드(빌더 레지스트리 · 문구 객체)가
  쓰지 않아도 남는다. `0.4.0` 까지가 그랬다
- **소스**(`src/boundary.test.ts` 의 "bundle weight"): 스키마가 파라메트릭 빌더에 닿지 않는다 · 문구 묶음이 `i18n/`
  밖의 모듈과 바깥 패키지에 닿지 않는다 · 새 씬의 첫 노드가 빌더 레지스트리에 닿지 않는다 · 내장 카탈로그가 빌더와
  바깥 패키지에 닿지 않는다 · 정적 가져오기에 순환이 없다(모듈을 보존한 빌드에서는 순환이 실행 순서의 오류가 된다)
- **tarball**(`pack:check`): 설치된 tarball 로 아래를 재서 한도를 넘으면 실패한다. 재는 경우와 한도는
  `scripts/entry-weight.mjs` 의 `ENTRY_WEIGHT_CASES` 에 있다

`./node scripts/entry-weight.mjs`(먼저 `./run build:lib`)가 재는 방법은 소비자의 번들러와 같다. 진입점에서 이름 몇 개를
가져오는 파일을 vite 로 줄여 묶고 남은 코드의 바이트를 센다. `dependencies` · `peerDependencies` 는 세지 않는다.

| 가져오는 것                        | `0.4.0`   | 모듈 보존 | 한도     |
| ---------------------------------- | --------- | --------- | -------- |
| `/core` 의 스키마 여섯과 상수      | 345,632 B | 3,041 B   | 16,000 B |
| `/core` 의 상수만                  | 345,613 B | 56 B      | 없음     |
| `/core` 의 문서 · 기록 · 값 함수   | 349,255 B | 3,581 B   | 16,000 B |
| `/core` 의 `defaultTwinNodes`      | 347,470 B | 13,368 B  | 21,000 B |
| `/core` 의 `builtinTwinAssets`     | 346,599 B | 19,082 B  | 32,000 B |
| 루트의 `twinI18n` 만               | 391,743 B | 40,420 B  | 64,000 B |
| 루트의 `createThumbnailSession` 만 | 359,293 B | 351,053 B | 없음     |
| `/viewer` 의 `TWIN_VR_DEFAULTS` 만 | 351,416 B | 81 B      | 4,000 B  |
| `/viewer` 의 `TwinViewer`          | 471,244 B | 470,849 B | 없음     |
| `/editor` 의 `TwinSceneEditor`     | 527,743 B | 530,316 B | 없음     |

`builtinTwinAssets` 는 `0.8.0` 에서 카탈로그 행의 두 열(`params_schema` · `anim_slots`)을 빼 62,815 B 에서 19,082 B 로
줄었고, 한도를 80,000 B 에서 32,000 B 로 낮췄다.

- 한도는 잰 값에 여유를 둔 위쪽 경계다. 코드가 자라 한도에 닿으면 무엇이 새로 닿았는지 먼저 본다
  (`./node scripts/entry-weight.mjs --verbose` 는 묶음이 가져오는 바깥 패키지도 적는다). 까닭이 맞으면 한도와 이
  표를 함께 올린다
- `createThumbnailSession` · 두 화면은 빌더 전부를 쓰므로 한도를 두지 않는다
- `builtinTwinAssets` 는 `0.5.0` 까지 빌더 전부를 실행해 행을 만들었다(343,528 B). 지금은 미리 만든 행
  (`src/lib/twin/parametric/catalog-rows.ts`, 생성 파일)을 읽으므로 빌더가 따라오지 않는다. 남은 무게는 113종의
  파라미터 정의다. 서버 · CLI 가 이 묶음을 싣는다
- 문구만 가져온 묶음은 `0.4.0` 에서 바깥 패키지 15개(React · Radix 등)를 함께 가져왔다. 지금은 0개다

## 의존성

`zod` 는 피어 의존이다(`peerDependencies`). `core` 가 스키마 객체(`twinDocumentSchema` · `twinChannelKeySchema` 등)를
내고, 받아 쓰는 쪽이 그것을 자기 스키마에 끼운다(`z.record(twinChannelKeySchema, …)`). 두 쪽의 `zod` 가 다른 사본이면
이 조합이 어긋나므로 인스턴스를 함께 쓴다. 이 저장소의 시험 · 데모 · Storybook · 꾸러미 스모크는 `devDependencies` 의
같은 범위를 쓴다. `three` · `zustand` · `zundo` · `@radix-ui/*` 는 공개 API 가 그 패키지의 객체를 주고받지 않으므로
`dependencies` 에 둔다.

`@radix-ui/*` 는 한꺼번에 올린다(`./npm update` 뒤에 `package.json` 의 `@radix-ui/*` 를 모두 적는다). Radix 는 열린
층(메뉴 · 대화상자 · 선택 목록)과 포커스 가두기를 모듈 전역 목록으로 세고, 패키지마다 내부 패키지
(`react-dismissable-layer` · `react-focus-scope` · `react-focus-guards`)를 정확한 버전으로 가리킨다. 일부만 올리면
올린 쪽과 남은 쪽이 서로 다른 내부 버전을 요구해 npm 이 사본을 패키지마다 따로 설치하고, 목록이 사본 수만큼
갈린다. 그러면 층이 서로를 보지 못해 아래처럼 어긋난다.

- 메뉴에서 연 대화상자를 닫은 뒤 `body` 에 `pointer-events: none` 이 남아 페이지 전체가 눌리지 않는다. 메뉴가 열린
  채 대화상자가 열리면 대화상자 쪽 사본이 `none` 을 원래 값으로 기억했다가 닫힐 때 되돌린다
- 대화상자 안의 선택 목록에서 누른 `Escape` 가 대화상자까지 닫는다. 두 사본이 저마다 자기가 맨 위 층이라고 본다

`src/dependencies.test.ts` 가 잠금 파일에서 `@radix-ui/*` 가 패키지마다 한 벌인지 본다. 증상은
`src/editor/components/ModelLibrary.test.tsx` 와 E2E(`e2e-tests/twin.spec.ts` 의 16 · 17)가 본다.

## 소비자가 갖출 것

| 항목      | 내용                                                                                                                                                                                                                                                                                                                |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 피어 의존 | `react` · `react-dom` 19, `i18next` · `react-i18next`, `zod` 4. `three` 는 의존(`dependencies`)이라 따로 설치하지 않아도 된다                                                                                                                                                                                       |
| CSP       | `script-src 'wasm-unsafe-eval'`(GLB 의 Meshopt 압축을 푸는 wasm) · `img-src blob: data:` · `connect-src blob: data:`(GLB 안의 텍스처 · 카탈로그의 임시 썸네일) · `worker-src blob:`                                                                                                                                 |
| zod       | CSP 에 `'unsafe-eval'` 이 없으면 앱이 `z.config({jitless: true})` 를 부른다. zod 는 객체 스키마를 만들 때(모듈을 읽을 때) eval 을 떠보므로, 이 호출을 둔 모듈을 시작 모듈이 다른 모듈보다 먼저 가져온다. 시작 모듈의 본문에서 부르면 늦다(가져온 모듈이 이미 스키마를 만들었다). 늦으면 떠보기가 위반 보고로 남는다 |
| 번들      | 화면이 three 를 바로 가져온다. 첫 화면을 가볍게 하려면 `TwinViewer` · `TwinSceneEditor` 를 지연 로딩한다([공개 API](api.md))                                                                                                                                                                                        |
| Radix     | `@radix-ui/*` 는 의존이라 따로 설치하지 않아도 된다. 앱도 Radix 를 쓰면 내부 패키지가 한 벌인지 본다(`npm ls @radix-ui/react-dismissable-layer`). 여러 벌이면 위 "의존성" 의 증상이 앱에서 난다. 앱의 `@radix-ui/*` 를 한꺼번에 올려 맞춘다                                                                         |

데모 앱의 `public/_headers` 가 위 CSP 의 예다.

## 게시

1. `CHANGELOG.md` 의 맨 위에 그 버전의 절을 쓴다(영어). 절은 호환이 어긋나는 변경(Breaking changes) · 더한 것
   (Added) · 고친 것(Fixed) · 올릴 때 할 일(Upgrade notes)이고 내용이 없는 절은 쓰지 않는다. 커밋 제목을 옮기지 않고
   받아 쓰는 쪽에서 보이는 변화를 적는다. 머리는 `## 0.5.0 (2026-12-15)` 꼴이고, 아직 내지 않은 동안은 날짜 자리에
   `unreleased` 를 둔다
2. 버전을 세 곳에서 함께 올리고 커밋한다: `package.json` 의 `version` · `src/core.ts` 의 `VERSION` ·
   `package-lock.json`(맨 위와 `packages[""]` 의 `version`). 변경 기록의 그 절에 날짜를 적는다. `src/core.test.ts` 가
   `VERSION` 과 `package.json` 이 같은지, 변경 기록에 그 버전의 절이 날짜와 함께 있는지 본다
3. 같은 이름의 태그를 민다: `git tag 0.1.0 && git push origin 0.1.0`(`v` 를 붙이지 않는다)
4. `.github/workflows/publish.yml` 이 태그와 `version` 이 같은지 보고, CI 와 같은 점검을 실행한 뒤 `npm publish` 한다

인증은 npm 의 Trusted Publishing(OIDC)이다. 저장소에 npm 토큰 비밀을 두지 않는다. npm 의 패키지 설정에서 이 저장소와
`publish.yml` 을 Trusted Publisher 로 등록해야 한다. 패키지가 아직 없어 등록할 수 없으면 첫 버전만 로컬에서
`npm publish --access public` 으로 내고 등록한 뒤 다음 버전부터 태그로 낸다. `publishConfig.provenance` 가 켜져 있어
워크플로가 낸 버전에는 출처 증명이 붙는다.
