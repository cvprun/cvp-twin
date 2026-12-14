# 게시

## 빌드

`npm run build:lib`(`scripts/build-lib.mjs`)가 `dist-lib/` 를 만든다.

1. JS: vite lib 모드(`vite.lib.config.ts`). 진입점은 `package.json` 의 `exports` 를 따르고(`"./x"` → `src/x.ts`),
   `dependencies` · `peerDependencies` 는 묶지 않는다. `three` 와 그 예제 모듈(`three/addons/…`: GLTFLoader ·
   Meshopt 디코더 · 컨트롤 · SkeletonUtils)도 묶지 않고 소비자의 `three` 를 가져온다
2. 타입 선언: `tsc -p tsconfig.lib.json`. 선언 파일의 `@/…` 별칭을 상대 경로로 바꾸고 Node ESM 이 읽도록 `.js`
   확장자(폴더면 `/index.js`)를 붙인다. 공개 타입은 `three` · WebXR 의 타입을 끌어오지 않는다([이식 기준](origin.md))
3. CSS: `style.css`(Tailwind CLI 로 컴파일, Tailwind 를 쓰지 않는 소비자용) · `theme.css`(Tailwind v4 원본,
   Tailwind 를 쓰는 소비자가 자기 CSS 에서 가져온다)

## 점검

`npm run pack:check`(`scripts/pack-check.mjs`)는 라이브러리를 새로 빌드한 뒤 아래를 본다.

| 단계         | 내용                                                                                                       |
| ------------ | ---------------------------------------------------------------------------------------------------------- |
| publint      | `--strict`. 경고도 실패다                                                                                  |
| attw         | `--profile esm-only`. CSS · `package.json` 진입점은 뺀다                                                   |
| tarball 목록 | `dist-lib/**` · `package.json` · `README*.md` · `LICENSE` 만 있다                                          |
| 가져오기     | `dist-lib` 의 JS 가 가져오는 패키지가 모두 `dependencies` · `peerDependencies` 에 있다. `node:` 는 안 된다 |
| 스모크       | tarball 을 최소 프로젝트에 풀어 `tsc` 와 `vite build`(React 플러그인)를 경고 없이 돌린다                   |

## 의존성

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

| 항목      | 내용                                                                                                                                                                                                                                        |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 피어 의존 | `react` · `react-dom` 19, `i18next` · `react-i18next`. `three` 는 의존(`dependencies`)이라 따로 설치하지 않아도 된다                                                                                                                        |
| CSP       | `script-src 'wasm-unsafe-eval'`(GLB 의 Meshopt 압축을 푸는 wasm) · `img-src blob: data:` · `connect-src blob: data:`(GLB 안의 텍스처 · 카탈로그의 임시 썸네일) · `worker-src blob:`                                                         |
| zod       | CSP 에 `'unsafe-eval'` 이 없으면 앱이 처음에 `z.config({jitless: true})` 를 부른다. 부르지 않으면 zod 가 eval 을 떠보는 것이 위반 보고로 남는다                                                                                             |
| 번들      | 화면이 three 를 바로 가져온다. 첫 화면을 가볍게 하려면 `TwinViewer` · `TwinSceneEditor` 를 지연 로딩한다([공개 API](api.md))                                                                                                                |
| Radix     | `@radix-ui/*` 는 의존이라 따로 설치하지 않아도 된다. 앱도 Radix 를 쓰면 내부 패키지가 한 벌인지 본다(`npm ls @radix-ui/react-dismissable-layer`). 여러 벌이면 위 "의존성" 의 증상이 앱에서 난다. 앱의 `@radix-ui/*` 를 한꺼번에 올려 맞춘다 |

데모 앱의 `public/_headers` 가 위 CSP 의 예다.

## 게시

1. `package.json` 의 `version` 을 올리고 커밋한다
2. 같은 이름의 태그를 민다: `git tag 0.1.0 && git push origin 0.1.0`(`v` 를 붙이지 않는다)
3. `.github/workflows/publish.yml` 이 태그와 `version` 이 같은지 보고, CI 와 같은 점검을 돈 뒤 `npm publish` 한다

인증은 npm 의 Trusted Publishing(OIDC)이다. 저장소에 npm 토큰 비밀을 두지 않는다. npm 의 패키지 설정에서 이 저장소와
`publish.yml` 을 Trusted Publisher 로 등록해야 한다. 패키지가 아직 없어 등록할 수 없으면 첫 버전만 로컬에서
`npm publish --access public` 으로 내고 등록한 뒤 다음 버전부터 태그로 낸다. `publishConfig.provenance` 가 켜져 있어
워크플로가 낸 버전에는 출처 증명이 붙는다.
