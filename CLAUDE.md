# CLAUDE.md

cvp-twin: 디지털 트윈 npm 라이브러리(`@cvprun/twin`, `src/`)와 서버 없는 데모 앱(`demo/`). 공개 저장소다. 구조와
스크립트는 [README](README.ko.md) 를 본다.

## 진행 중인 플랜

- **controlled 컴포넌트 분할**(화면을 L1 조각 · L2 데이터 훅 · L3 조립으로 가르고 `editor` · `viewer` 진입점을 낸다)
  → [controlled 컴포넌트 분할 로드맵](docs/plans/controlled-components-roadmap.md). Phase 마다 구현 →
  `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit` 을 반복한다
- **앱 적용 준비**(빠진 내보내기를 더하고, `core` 에서 앱의 REST 계약 · 시드 SQL 을 덜어 내고, 범위가 있는 host 를
  계약으로 받는다. `0.4.0`) → [앱 적용 준비 로드맵](docs/plans/adoption-prep-roadmap.md). 진행 방식은 위와 같다
- **앱 적용 후속**(받아 쓰는 쪽이 `0.4.0` 에서 우회한 것을 고친다: 그림자 알림 · 목록 읽기를 미루기 · 조립 도우미
  내보내기 · 행 타입에서 앱의 열 덜기 · 모듈 보존 빌드 · 변경 기록. `0.5.0`) →
  [앱 적용 후속 로드맵](docs/plans/adoption-followup-roadmap.md). 진행 방식은 위와 같다
- **host 경계 정리**(받아 쓰는 쪽과 강하게 묶인 자리 넷을 고친다: 화면을 화면 훅과 본문으로 가르기 · 값의 전송 계약을
  포트에서 덜기 · 값 쓰기의 묶기와 낙관 반영을 L2 로 옮기기 · 내장 카탈로그를 정적 자료로 내기. `0.6.0`) →
  [host 경계 정리 로드맵](docs/plans/host-seam-roadmap.md). 구현을 끝냈다(`0.6.0`). 남은 것은 로드맵 §7 의 사용자
  실행 항목(push · 태그 · 게시)이다
- **소유 경계 정리**(누구의 것인지가 어긋난 자리를 고친다: 올리기 한도를 host 가 주기 · `TwinAsset` 에서 host 의 열
  덜기 · 시험 도구의 진입점 `testing` 과 계약 시험 받기 · 내장 에셋의 모습 표지(`look`) · `zod` 를 피어 의존으로 ·
  주석 정리. `0.7.0`) → [소유 경계 정리 로드맵](docs/plans/ownership-roadmap.md). 구현을 끝내고 `0.7.0` 으로
  게시했다
- **코드 검토 후속**(`0.7.0` 뒤의 코드 검토가 낸 지적 15건을 고친다: 저장이 도는 동안의 편집 지키기와 저장의 겹침 막기 ·
  문서의 글자가 프로토타입 키일 때 · host 대역의 지연과 거절 · host 적합성 건 · 모습 표지의 재료 · `TwinAsset` 의 읽지
  않는 열 · 씬 도구 막대 · 한도 · 경계와 포장 검사 · 시험이 빈 곳. `0.8.0`) →
  [코드 검토 후속 로드맵](docs/plans/review-followup-roadmap.md). 계획만 세웠다(구현 전). 결함을 고치는 Phase 는 재현
  시험을 먼저 쓰고, Playwright 는 `./check-all.sh --skip e2e` 뒤에 따로 돌린다(로드맵 §5)

## 명령어

`node`, `npm`, `npx` 대신 `./node`, `./npm`, `./npx` 를 쓴다(저장소 안의 Node 24).

"모두 통과" 는 `./check-all.sh` 의 모든 단계(format · lint · build · pack · storybook · test · e2e) 통과를 뜻한다.
시험 출력에 콘솔 블록(`stderr |` · `stdout |`)이 있으면 실패로 본다(`env -u AI_AGENT -u CLAUDECODE NO_COLOR=1 ./test run`).

`@radix-ui/*` 는 한꺼번에 올린다. 일부만 올리면 내부 패키지가 여러 벌 설치되어 메뉴 · 대화상자가 어긋난다
(`src/dependencies.test.ts` 가 잠금 파일을 본다. [게시](docs/guides/publishing.md) 의 "의존성").

## 두 결과물

| 결과물     | 명령                | 폴더        | 쓰는 곳                                                                      |
| ---------- | ------------------- | ----------- | ---------------------------------------------------------------------------- |
| 데모 앱    | `npm run build`     | `dist/`     | Cloudflare Pages(`React (Vite)` 프리셋)                                      |
| 라이브러리 | `npm run build:lib` | `dist-lib/` | npm(버전 태그 `0.1.0` → `.github/workflows/publish.yml`, Trusted Publishing) |

진입점은 다섯이다(`package.json` 의 `exports` → `src/<이름>.ts`): `@cvprun/twin/core`(문서 · 값 · 시뮬레이션 · 빌더,
React · three 없음) · `@cvprun/twin/editor`(편집기 화면 · 세션 · 훅 · 조각) · `@cvprun/twin/viewer`(뷰어 화면 · 훅 ·
조각) · `@cvprun/twin`(셋 전부와 캔버스 · 공용 틀 · host 포트 · 파일 검사 · 문구) · `@cvprun/twin/testing`(받아 쓰는
쪽의 시험이 쓰는 가짜 host 와 캔버스 대역. 루트가 다시 내지 않는다). 무엇을 내는지는 [공개 API](docs/guides/api.md) 에
있다.

## 경계

- `src/`(라이브러리)는 `@/…`(자기 `src/`)와 npm 패키지만 가져온다. 상대 경로 · `~/…` · 자기 패키지 이름은 안 된다
- `src/core.ts` 에서 닿는 모듈이 실행할 때 가져오는 바깥 패키지는 `zod` 뿐이다(허용 목록). DOM 전역도 쓰지 않는다.
  `src/*.node.test.ts` 는 DOM 이 없는 vitest 프로젝트(`core-node`, 준비 파일 없음)에서 돌고, `pack:check` 가 설치한
  tarball 의 `/core` 를 Node 로 가져온다(`config.nodeSmokeEntries`)
- `src/` 는 층으로 나뉜다. L1 화면 조각(`*/components/` · `scene/*.tsx` · `canvas/*.tsx`)은 host · 세션 스토어 · 데이터
  훅 · `localStorage` 를 쓰지 않고 props 로 받는다. L2 데이터 훅(`*/hooks/` · `scene/use*.ts` · `canvas/use*.ts`)만
  host 포트를 부른다. 세션 스토어(`editor/state/`)는 React · host 를 쓰지 않는다. `lib/` 는 화면 · host 쪽 폴더를
  가져오지 않는다. L3(`TwinSceneEditor` · `TwinViewer`)는 L2 · L1 을 조립한다. L1 은 도우미를 거쳐서도 host 를 읽는 모듈
  (`host/hooks.ts` · `host/context.ts`)과 세션 스토어에 닿지 않는다
- 진입점 모듈(`@/core` · `@/editor` · `@/viewer` · `@/index` · `@/testing`)은 진입점 파일끼리만 가져온다(시험 · 스토리는
  예외). 층 규칙의 예외 목록(`scripts/boundary-exceptions.mjs`)은 비워 둔다
- `src/testing.ts` 에서 닿는 모듈은 시험 틀(vitest · Testing Library · Storybook)과 three 를 가져오지 않는다. 제품
  진입점(`index` · `core` · `editor` · `viewer`)에서 닿는 모듈에는 시험 도구(가짜 host · 적합성 건 · 캔버스 대역 ·
  스토리의 host 와 씬 · `*.testing.ts` · `testing.tsx`)가 없다. 타입 빌드도 이것들의 선언을 내지 않는다
- 진입점이 실행할 때 내는 이름은 `src/test/contract/exports.test.ts` 의 스냅숏에 있다. 이름을 더하거나 빼면 그 스냅숏과
  `CHANGELOG.md` 를 함께 고친다
- `demo/`(데모 앱)는 `~/…`(자기 `demo/`) · 자기 패키지 이름(공개 진입점) · npm 패키지만 가져온다
- ESLint 와 `src/boundary.test.ts` 가 지킨다. 자세한 것은 [데모 앱 안내서](docs/guides/demo-app.md) 의 "경계"
- host 포트를 바꾸면 [host 포트 안내서](docs/guides/host-port.md) · `src/host/fake-host.ts` · `demo/host/` 를 함께 고친다
- 공개 API(prop · 진입점의 내보내기 · 훅의 반환)를 바꾸면 [공개 API](docs/guides/api.md) 를, 씬 문서 · 내보내기 파일의 꼴을 바꾸면 [문서 형식](docs/guides/document-format.md) 을 함께 고친다
- 데모 앱의 데이터는 메모리에만 있다. 서버 호출을 더하지 않는다

## 견본

- `public/samples/` 의 견본은 `demo/intake/samples.ts` 가 나열한다. 씬 · 도면은 `scripts/twin-samples.mjs` 가 만들고, 평면도 씬은 그 도면을 데모로 가져와 내보낸 것이다
- 공개 자료는 라이선스 원문을 확인한 것만 넣고 `public/samples/LICENSES.md` 에 출처 표기와 함께 적는다. 합계는 5 MB 를 넘기지 않는다

## 시험

- 라이브러리 시험은 `src/**/*.test.{ts,tsx}`, 데모 시험은 `demo/**/*.test.{ts,tsx}` 다(vitest 프로젝트 `lib` · `demo`)
- E2E(`e2e-tests/`)는 `dist/` 를 `wrangler pages dev` 로 띄워 돈다. 모든 시험이 콘솔 오류 · 경고 · CSP 위반 0 을 본다. 준비물은 `e2e-tests/files/make.mjs` 가 만들고 결과 파일을 커밋한다
- 계약 시험(`src/test/contract/`)의 스냅숏은 저장된 형식과 빌더의 정의에 대한 약속이다. 실패하면 `-u` 로 고치기 전에 그
  변경이 저장된 씬 문서 · 바인딩 · 각본을 어긋나게 하는지부터 본다. 형식이나 빌더의 정의를 일부러 바꿀 때만
  `./test run src/test/contract -u` 로 고치고, 바뀐 줄을 `CHANGELOG.md` 에 적는다([문서 형식](docs/guides/document-format.md) 의
  "계약 시험")
- 빌더 · 재질 · 썸네일 설정을 고치면 `src/lib/twin/parametric/catalog.test.ts` 가 실패한다.
  `UPDATE_TWIN_CATALOG=1 ./test run src/lib/twin/parametric/catalog.test.ts` 로 생성 파일을 다시 쓰고, 바뀐 모습 표지
  (`look`)의 수를 `CHANGELOG.md` 의 `Upgrade notes` 에 적는다
- 라이브러리 코드의 출처와 기준 커밋은 [이식 기준](docs/guides/origin.md) 에 있다. 원본과 달리 고친 것은 그 "옮기며 바꾼 것" 에 적는다

## 글

- 커밋은 영어 Conventional Commits(제목 50자 이내)
- README.md 는 영어, README.ko.md · CLAUDE.md · docs/ 는 한국어(문어체 `~한다`)
- `CHANGELOG.md` 는 영어로 쓰고, 버전을 올리면 그 버전의 절을 쓴다([게시](docs/guides/publishing.md)의 "게시")
- 공개 저장소다. 비밀 · 개인 이름 · 이메일 · 비공개 저장소의 경로를 넣지 않는다
