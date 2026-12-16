# host 경계 정리 로드맵

> **상태: 구현 완료 (2026-12-16). push · 태그 · 게시 대기(§7).**

받아 쓰는 앱(twin.cvp.run)이 `0.5.0` 으로 올린 뒤에도 라이브러리와 강하게 묶인 자리가 넷 남았다. 조립 화면을 통째로
베끼는 것, 값의 전송 계약이 `core` 에 있는 것, 값 쓰기의 묶기와 낙관 반영을 host 가 맡는 것, 내장 카탈로그를 서버가
쓸 수 없는 것이다. 이 저장소에서 넷을 고치고 `0.6.0` 으로 낸다. 다 짠 화면(`TwinViewer` · `TwinSceneEditor`)의 동작과
그림은 바꾸지 않는다. 바뀌는 것은 host 포트의 값 항목, `core` 가 내는 이름, 화면 진입점이 더 내는 이름, 내장 카탈로그를
만드는 방법이다.

## 1. 요구 사항 (사용자 결정, 2026-12-16)

요청 원문: "cvp-twin 라이브러리와 통합되었는데, 응집도과 결합도 등을 생각하여 더욱 좋은 추천안이 있다면 알려줘." →
추천 넷을 보고한 뒤 "1,2,3,4 모두 진행."

| 항목 | 결정                                                                                                            |
| ---- | --------------------------------------------------------------------------------------------------------------- |
| 범위 | 추천 넷을 모두 한다(S1 화면을 틀과 본문으로 가르기 · S2 값의 전송 계약 · S3 값 쓰기 · S4 내장 카탈로그)         |
| 버전 | `0.6.0` 하나로 낸다. S1 · S2 · S3 가 모두 호환이 어긋나는 변경이다                                              |
| 순서 | 이 저장소를 먼저 끝낸다. 받아 쓰는 쪽은 게시 전에 로컬 tarball 로 맞춰 보고, 게시 뒤에 버전을 올린다(§7 · §4.7) |

## 2. 배경 (현황 조사)

### 2.1 기준

| 항목      | 값                                                                                                         |
| --------- | ---------------------------------------------------------------------------------------------------------- |
| 기준 커밋 | `0481eee`(`0.5.0`)                                                                                         |
| 진입점    | `@cvprun/twin` · `/core` · `/editor` · `/viewer`                                                           |
| 시험      | 202 파일 · 2,826건, E2E 20건                                                                               |
| 묶음 무게 | `core: builtinTwinAssets` 343,528 B · `viewer: TwinViewer` 468,135 B · `editor: TwinSceneEditor` 527,824 B |
| 작업 트리 | 깨끗하다                                                                                                   |

### 2.2 조립 화면을 통째로 베낀다 (S1)

- `src/viewer/TwinViewer.tsx`(233줄) · `src/editor/TwinSceneEditor.tsx`(366줄)는 L2 훅과 L1 조각을 조립하면서 제목
  줄(`SceneHeader`)과 씬을 받기 전의 틀(`ScenePhaseFrame`)을 함께 그린다. 제목 줄에 넣을 수 있는 것은 앞 · 끝의
  노드(`headerStart` · `headerEnd`)뿐이다
- 받아 쓰는 앱은 제목 줄을 자기 셸의 자리로 올려 그리고(포털), 편집기의 단추 배치가 다르며, 받기 전의 틀도 자기
  것이다. 그래서 두 화면을 쓰지 못하고 조립을 본떠 쓴다. 뷰어 268줄 · 편집기 368줄이고, 화면 진입점에서 이름 약
  60개를 가져온다
- 본뜬 조립은 원본의 판에 매인다. 앱은 패키지를 정확한 버전으로 고정하고, 올릴 때마다
  `git diff <이전> <새> -- src/viewer/TwinViewer.tsx src/editor/TwinSceneEditor.tsx` 를 읽어 손으로 옮긴다
- 앱이 원본과 다르게 둔 것은 넷뿐이다: 제목 줄 · 받기 전의 틀 · 캔버스를 자기 모듈에서 가져오는 것(jsdom 에 WebGL 이
  없어 시험이 그 모듈을 대역으로 바꾼다) · 편집기의 선택 기능 셋을 잇지 않는 것(`importFile` · 떠나기 확인 ·
  "뷰어" 단추)
- 이 저장소의 L3 시험도 캔버스를 안쪽 경로로 바꾼다(`vi.mock('@/canvas/TwinCanvas')`). 받아 쓰는 쪽은 `exports` 가
  진입점만 열어 두므로 같은 일을 할 수 없다

### 2.3 값의 전송 계약이 `core` 에 있다 (S2)

- `src/types/twin.ts` 의 `TwinValuesSnapshot`(`cursor` · `full` · `now` · `values`) · `TwinValuesWriteResult`(`cursor` ·
  `applied` · `rejected`) · `TWIN_VALUE_REJECT_REASONS` 는 받아 쓰는 앱의 REST 응답 그대로다(주석이 `GET …/values` ·
  `PATCH …/values` 를 가리킨다). 포트의 `TwinValuesData` 는 `TwinValuesSnapshot` 을 넓힌다
- 라이브러리의 화면이 읽는 것은 `values` 와 `offsetMs` 뿐이다. `cursor` · `now` · `applied` 를 읽는 화면 코드는 없다.
  `full` 은 `mergeSnapshot()` 안에서만 읽고, 그 함수를 부르는 곳은 이 저장소에 없다(시험과 무게 재기뿐이다). 거절
  사유(`reason`)도 읽지 않는다. `useTwinValueControls` 는 `key` 만 문구에 넣는다
- 가짜 host(`src/host/fake-host.ts`)와 데모 host(`demo/host/host.ts`)는 타입을 맞추려고 `cursor: String(n)` ·
  `full: true` · `now` 를 지어 채운다
- `0.5.0` 이 행 타입 일곱에 적용한 규칙(포트의 행은 화면이 읽는 열만 갖는다)이 값에는 적용되지 않았다

### 2.4 값 쓰기를 host 가 묶는다 (S3)

- 포트의 `useWriteValues(sceneId): TwinValuesWriter` 는 `write` · `pending` · `error` · `rejected` · `dismiss` 를 가진
  상태 있는 객체다. 주석이 일을 host 에 맡긴다: "쓰기를 묶고 값 읽기에 먼저 반영해 화면이 곧바로 따라오게 하는 일은
  host 의 캐시가 한다. 거절된 키 · 실패는 되돌린다"
- 묶는 까닭은 화면에 있다. 값 패널의 슬라이더를 끄는 동안 쓰기가 쏟아진다
- 받아 쓰는 앱의 구현은 120줄이다: 150 ms 창으로 묶기 · 요청을 차례로 보내기 · 캐시를 먼저 고치기 · 실패와 거절된
  키를 되돌리기 · 화면을 떠날 때 남은 쓰기 보내기. "되돌린 채널을 캐시에서 빼면 화면이 처음 값을 그린다" 는 뷰어의
  그리기 규칙을 host 가 알아야 한다
- 가짜 host 와 데모 host 는 곧바로 쓰고 `pending: false` 를 준다. 묶기 · 되돌리기 경로를 이 저장소의 시험이 보지
  못한다
- 낙관 반영이 값 읽기에 얹혀야 하는 까닭: 기록(`useTwinRecordingSet`)이 `live.values` 를 적고, 끊김 판정이 받은
  시각을 본다. 지금은 host 의 캐시가 바뀌므로 둘 다 쓴 값을 본다

### 2.5 내장 카탈로그를 서버가 쓸 수 없다 (S4)

- `builtinTwinAssets()`(`src/lib/twin/parametric/seed.ts`)는 처음 부를 때 빌더 113개를 기본 파라미터로 실행해
  발자국(`bbox`)을 잰다. 빌더 전부를 가져오므로 이 이름만 가져온 묶음이 343,528 B 다
  ([게시](../guides/publishing.md)의 "묶음 무게")
- 서버(Worker)는 그 무게와 실행 시간 때문에 이 함수를 쓰지 못한다. 받아 쓰는 앱은 같은 113행을 자기 표에 복제한다.
  스크립트가 `builtinTwinAssets()` 를 SQL 로 옮기고, 빌더가 바뀔 때마다 새 마이그레이션을 더하며, 화면보다 표를
  먼저 배포해야 한다
- 행의 열 가운데 빌더마다 다른 것은 일곱이다(`slug` · `name` · `category` · `tags` · `params_schema` · `bbox` ·
  `anim_slots`). 나머지는 상수이거나 `slug` 와 같다

### 2.6 고치지 않는 것

- L1 조각의 props · L2 훅의 반환(더하는 것은 있다) · 편집 세션 · 씬 문서 형식 · 행 타입 일곱 · 문구 키
- `TwinViewer` · `TwinSceneEditor` 의 props 와 그림. 두 화면의 시험(`TwinViewer.test.tsx` 838줄 ·
  `TwinSceneEditor.test.tsx` 936줄 · `TwinSceneEditor.multi.test.tsx`)은 S1 의 회귀 시험이다. S1 을 하는 동안 고치지
  않는다. S3 에서는 host 의 값 쓰기를 대역으로 바꾼 준비부만 고친다(포트가 바뀐다)
- E2E(`e2e-tests/`)는 고치지 않는다

### 2.7 함정

1. **낙관 값의 깜박임.** 쓰기가 반영된 직후 덮개를 걷으면 host 가 다시 읽을 때까지 화면이 옛 값으로 돌아간다. host
   의 값이 따라온 뒤에 걷는다(§4.3)
2. **끄는 동안의 되돌림.** 앞 묶음의 결과가 뒤 묶음을 보내는 사이에 닿는다. 그때 덮개를 걷으면 슬라이더가 뒤로
   튄다. 보낼 것이 남은 키는 걷지 않는다
3. **L1 은 훅 폴더를 가져오지 못한다.** 본문 조각의 props 를 L2 훅의 반환 타입으로 적을 수 없다. 조각마다의 props
   타입(L1)으로 적고 훅이 그 타입을 가져온다
4. **prop 의 순서.** 원본은 `<TwinCanvas … xr {...site.canvas} readings hud />` 처럼 펼침과 낱 prop 을 섞는다. 묶음을
   만들 때 같은 순서로 덮어야 값이 같다
5. **`ValuesDrawer` 의 `values`.** 원본은 `false` 또는 요소를 넘긴다. 본문이 `null` 을 넘겨도 조각은 참 · 거짓만 본다
6. **생성 파일의 형식.** 카탈로그 파일은 `./run format:check` 를 통과해야 한다. 만드는 쪽이 Prettier 를 저장소의
   설정으로 실행한다
7. **모듈 보존 빌드에서 순환.** 카탈로그 상수를 `seed.ts` 에 두면 `catalog.ts` 가 빌더 레지스트리를 끌어온다.
   상수는 `catalog.ts` 에 두고 `seed.ts` 가 가져온다
8. **화면이 떠난 뒤의 쓰기.** 묶어 둔 쓰기는 언마운트 때 보낸다. host 의 `writeValues` 는 훅이 아니라 함수여야
   마운트 밖에서 부를 수 있다

## 3. 결정 사항

| #   | 결정                                                                                                                                                                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | 화면마다 **화면 훅**(L2) 하나와 **본문**(L1) 하나를 낸다. `useTwinViewerScreen` · `TwinViewerBody`, `useTwinSceneEditorScreen` · `TwinSceneEditorBody` 다. 제목 줄과 받기 전의 틀은 본문에 없다                                                         |
| D2  | 화면 훅은 조각마다의 props 를 계산해 돌려준다(`header` · `body`). 본문은 그 props 를 조각에 펼치고 배치 클래스만 가진다. 조건(`live &&` 등)은 훅에 있다. 그리지 않는 조각의 props 는 `null` 이다                                                        |
| D3  | `TwinViewer` · `TwinSceneEditor` 는 화면 훅 · `SceneHeader` · `ScenePhaseFrame` · 본문으로 다시 짠다. 조립이 한 곳에만 있게 된다                                                                                                                        |
| D4  | 본문은 캔버스 컴포넌트를 `Canvas` prop 으로 받는다(기본은 `TwinCanvas`). 시험의 대역 · 지연 로딩 · 감싸기에 쓴다                                                                                                                                        |
| D5  | 이름에 `Screen` 을 붙인다. `useTwinEditor`(세션) · `useTwinSceneEditing`(저장)과 헷갈리지 않게 하려는 것이다                                                                                                                                            |
| D6  | 포트의 값 읽기는 `{values, offsetMs}` 다. `TwinValuesSnapshot` · `TwinValuesWriteResult` · `TWIN_VALUE_REJECT_REASONS` · `TwinValueRejectReason` · `mergeSnapshot` 을 지운다. host 의 전송 계약이다                                                     |
| D7  | 포트의 값 쓰기는 함수 `writeValues(sceneId, values): Promise<{rejected}>` 하나다. `useWriteValues` · `TwinValuesWriter` 를 지운다. 실패는 던진다                                                                                                        |
| D8  | 묶기(150 ms) · 차례로 보내기 · 낙관 반영 · 되돌리기 · 떠날 때 보내기는 L2 훅 `useTwinValueWriter` 가 한다. 낙관 값은 host 의 값 위에 얹는 덮개이고 `useTwinLiveData` 가 얹는다. 이 훅은 진입점으로 내지 않는다(공개하는 것은 `useTwinValueControls` 다) |
| D9  | 덮개는 그 키의 마지막 묶음이 반영된 뒤 host 가 값을 다시 줄 때(`data` 가 새 객체일 때) 걷는다. 반영된 때 host 의 값이 이미 쓴 값이면 곧바로 걷는다. 실패 · 거절은 곧바로 걷는다. 키마다의 값을 견주어 걷지 않는다(구현 중 바꿨다. Phase 2 의 기록)      |
| D10 | 묶는 창은 상수다(150 ms). prop 으로 열지 않는다. 바꿔야 할 까닭이 생기면 그때 연다                                                                                                                                                                      |
| D11 | 내장 카탈로그의 행을 생성 파일(`catalog-rows.ts`)로 커밋한다. `builtinTwinAssets()` 는 그 행을 펴서 돌려주고 빌더를 실행하지 않는다. `builtinTwinAsset(builder)` 는 그대로 빌더에서 만든다                                                              |
| D12 | 생성 파일과 빌더가 어긋나면 시험이 실패한다. `UPDATE_TWIN_CATALOG=1` 로 같은 시험이 파일을 다시 쓴다                                                                                                                                                    |
| D13 | 진입점을 더 나누지 않는다. `0.5.0` 의 모듈 보존 빌드가 가져온 이름에서 닿는 모듈만 남긴다                                                                                                                                                               |
| D14 | 문서는 포트 · 공개 API 를 바꾸는 Phase 에서 함께 고친다(`CLAUDE.md` 의 "경계"). 변경 기록은 마지막 Phase 에서 쓴다                                                                                                                                      |

## 4. 설계

### 4.1 값 읽기 (S2)

```ts
// src/host/host.ts
/** 채널 값. `offsetMs` 는 서버 시각 − 이 컴퓨터의 시각(ms)이다(끊김 판정 · 갱신 시각을 서버 시각으로 잰다). */
export interface TwinValuesData {
  /** 별칭 키 → 값 · 받은 시각. 한 번도 쓰지 않은 채널은 없거나 `at` 이 `null` 이다. */
  values: Readonly<Record<string, TwinValueReading>>;
  offsetMs: number;
}
```

- `src/types/twin.ts` 에서 `TwinValuesSnapshot` · `TWIN_VALUE_REJECT_REASONS` · `TwinValueRejectReason` ·
  `TwinValuesWriteResult` 를 지운다. `TwinValueReading` 은 남는다(화면이 읽는다)
- `src/lib/twin/values.ts` 에서 `mergeSnapshot` 을 지우고 `src/core.ts` 의 내보내기 · `values.test.ts` 의 그 절 ·
  `scripts/entry-weight.mjs` 의 "문서 · 기록 · 값 함수" 에서 뺀다
- 가짜 host · 데모 host 는 `cursor` · `full` · `now` 를 만들지 않는다
- host 는 더 넓은 객체를 넘겨도 된다(자기 캐시가 든 `cursor` 등을 둔 채로)

### 4.2 값 쓰기의 포트 (S3)

```ts
// src/host/host.ts
/** 값 쓰기. `null` 은 처음 값으로 되돌린다. */
export type TwinValuesPatch = Record<string, TwinChannelValue | null>;

/** 값 쓰기의 결과. */
export interface TwinValuesWriteOutcome {
  /** 반영하지 못한 키(모르는 키 · 자료형이 다른 값 등). 없으면 빈 목록이다. host 는 더 넓은 항목을 넘겨도 된다. */
  rejected: readonly {key: string}[];
}

export interface TwinHost {
  /**
   * 채널 값을 쓴다. 훅이 아니다(화면이 떠난 뒤에도 남은 쓰기를 보낸다). 쓰지 못하면 던진다. 묶기 · 낙관 반영은
   * 라이브러리가 한다. host 는 받은 값을 그대로 보낸다.
   */
  writeValues(
    sceneId: string,
    values: TwinValuesPatch
  ): Promise<TwinValuesWriteOutcome>;
}
```

`src/host/hooks.ts` 는 `useWriteValues` 를 지우고 `useHostFunctions()` 가 `writeValues` 를 함께 꺼낸다.

### 4.3 값 쓰기의 L2 (S3)

새 파일 `src/viewer/hooks/useTwinValueWriter.ts`. 진입점으로 내지 않는다.

```ts
export interface TwinValueWriter {
  /** 값을 쓴다. 창(150 ms) 안의 호출은 한 번에 보낸다. `null` 은 처음 값으로 되돌린다. */
  write(values: TwinValuesPatch): void;
  /** 보낼 것이 남았거나 보내는 중이다. */
  pending: boolean;
  /** 마지막 쓰기가 실패한 까닭. 다음 쓰기가 성공하면 걷힌다. */
  error: unknown;
  /** 마지막 쓰기에서 거절된 키. */
  rejected: readonly {key: string}[];
  /** 실패 · 거절 표시를 걷는다. */
  dismiss(): void;
  /** 답을 기다리는 값. 키 → 읽기이고 `null` 은 처음 값으로 되돌린 채널이다. host 의 값 위에 얹는다. */
  overlay: TwinValueOverlay;
  /** host 가 준 값을 알린다. 반영된 쓰기의 덮개를 이때 걷는다. */
  observe(data: TwinValuesData | undefined): void;
}
export function useTwinValueWriter(sceneId: string): TwinValueWriter;
```

키마다 표시 하나를 둔다: 이 키를 실은 마지막 묶음의 번호 · 반영됐는지(`settled`) · 반영된 때 host 가 주고 있던
`data`(`seen`).

| 때        | 하는 일                                                                                                                                                                       |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `write`   | 창이 없으면 연다(묶음에 번호를 매긴다). 키마다 덮개에 값을 놓고 표시를 그 묶음으로 바꾼다. `at` 은 서버 시각(`Date.now() + offsetMs`)이다                                     |
| 창이 닫힘 | 묶음을 앞 요청 뒤에 잇는다(앞 요청이 늦게 닿아 새 값을 덮지 않게)                                                                                                             |
| 반영됨    | 그 키의 마지막 묶음이 이 묶음일 때만 본다. 거절된 키와 host 의 값이 이미 쓴 값인 키는 걷는다. 나머지는 `settled` 로 두고 `seen` 에 지금의 `data` 를 적는다. `error` 를 걷는다 |
| 실패      | 그 키의 마지막 묶음이 이 묶음인 키를 걷는다. `error` 를 남기고 `rejected` 를 비운다                                                                                           |
| `observe` | `settled` 인 키 가운데 `seen` 이 받은 `data` 와 다른 객체인 것을 걷는다(host 가 값을 다시 줬다)                                                                               |
| 언마운트  | 창이 열려 있으면 닫고 곧바로 보낸다                                                                                                                                           |

"host 의 값이 이미 쓴 값이다" 는, 쓴 것이 값이면 host 의 읽기가 있고 값이 같으며 `at` 이 있는 것이고, 되돌림(`null`)이면
host 의 읽기가 없거나 `at` 이 `null` 인 것이다.

`useTwinLiveData(sceneId, bindings)` 의 공개 꼴은 그대로 둔다. 같은 파일의 `useTwinLiveDataWith(sceneId, bindings,
writer)` 가 덮개를 얹는다(진입점으로 내지 않는다). host 의 `data.values` 에 덮개를 얹은 것이 `channels` 다(덮개가
비면 host 의 객체 그대로다). `values` · `updatedAt` · 끊김 판정이 모두 `channels` 를 본다. `data` 가 바뀌면 효과에서
`observe(data)` 를 부른다.

`useTwinValueControls` 는 `useTwinValueWriter` 와 `useTwinLiveDataWith` 를 잇는다. 반환(`live` · `panel`)의 꼴은
그대로다.

### 4.4 뷰어 (S1)

```ts
// src/viewer/hooks/useTwinViewerScreen.ts
export interface TwinViewerScreenOptions {
  onOpenEditor?(): void;
  vrSettings?: TwinVrSettings;
  onVrSettingsChange?(settings: TwinVrSettings): void;
}
export interface TwinViewerScreen extends ScenePhase {
  canAuthor: boolean;
  /** `<ViewerHeaderActions {...header} />`. */
  header: ViewerHeaderActionsProps;
  /** `<TwinViewerBody {...body} />`. */
  body: TwinViewerBodyProps;
}
export function useTwinViewerScreen(
  sceneId: string,
  options?: TwinViewerScreenOptions
): TwinViewerScreen;
```

```ts
// src/viewer/components/TwinViewerBody.tsx (L1)
export interface TwinViewerBodyProps {
  notice: ViewerNoticeBarProps;
  canvasRef: Ref<TwinCanvasHandle>;
  canvas: Omit<TwinCanvasProps, 'ref' | 'className'>;
  immersiveOverlay: TwinImmersiveOverlayProps | null;
  viewMenu: Omit<TwinViewMenuProps, 'className'> | null;
  enterSiteMenu: TwinEnterSiteMenuProps;
  replayBar: Omit<ReplayBarProps, 'className'> | null;
  statusOverlay: Omit<TwinStatusOverlayProps, 'className'>;
  valuesPanel: ValuesPanelProps | null;
  drawer: Omit<ValuesDrawerProps, 'values'>;
  recordingDeletion: Omit<EntryDeleteDialogProps, 'kind'>;
  scenarioDeletion: Omit<EntryDeleteDialogProps, 'kind'>;
  scenarioDialog: ScenarioDialogProps;
  /** 캔버스 컴포넌트. 기본은 `TwinCanvas` 다. */
  Canvas?: TwinCanvasComponent;
}
```

- 본문은 조각 하나가 아니라 형제 셋을 낸다(알림 띠 · 캔버스와 서랍의 줄 · 대화상자). 부모는 세로 flex 이고 높이를
  준다. `TwinViewer` 의 DOM 은 지금과 같다
- `TwinCanvasComponent` 는 `ComponentType<TwinCanvasProps>` 다(`TwinCanvasProps` 에 `ref` 가 있다). 루트 진입점이 낸다
- 화면 훅은 지금 `TwinViewer` 의 훅 호출을 같은 순서로 옮긴다. 값 패널의 열림 · 고른 노드의 상태도 훅이 든다
- 직접 짠 틀의 예(받아 쓰는 앱의 꼴):

```tsx
const screen = useTwinViewerScreen(sceneId, {onOpenEditor});
if (screen.phase !== 'ready' || !screen.scene) {
  return (
    <MyFrame
      phase={screen.phase}
      onRetry={screen.retry}
      skeleton={<ViewerSkeleton />}
    />
  );
}
return (
  <div className="flex h-full min-h-0 flex-col">
    <MyHeader
      title={screen.scene.name}
      actions={<ViewerHeaderActions {...screen.header} />}
    />
    <TwinViewerBody {...screen.body} />
  </div>
);
```

### 4.5 편집기 (S1)

```ts
// src/editor/hooks/useTwinSceneEditorScreen.ts
/** `TwinSceneEditorProps` 에서 `sceneId` · `headerStart` · `headerEnd` · `className` 을 뺀 것. */
export type TwinSceneEditorScreenOptions = Omit<
  TwinSceneEditorProps,
  'sceneId' | 'headerStart' | 'headerEnd' | 'className'
>;
export interface TwinSceneEditorScreen {
  phase: QueryViewPhase;
  scene: TwinSceneDetail | null | undefined;
  retry: () => void;
  canAuthor: boolean;
  /** 이 화면이 쓰는 편집 세션(받은 것이거나 자기 것). */
  editor: TwinEditor;
  /** `<EditorHeaderActions {...header} />`. 자기 단추를 그리는 화면은 `dirty` · `saving` · `onSave` 를 읽는다. */
  header: EditorHeaderActionsProps;
  /** `<EditorSkeleton {...skeleton} />`. */
  skeleton: {sidebarWidth: number};
  /** `<TwinSceneEditorBody {...body} />`. */
  body: TwinSceneEditorBodyProps;
}
```

```ts
// src/editor/components/TwinSceneEditorBody.tsx (L1)
export interface TwinSceneEditorBodyProps {
  saveStatus: SaveStatusBarProps;
  assetBrowser: Omit<AssetBrowserProps, 'className'>;
  canvasRef: Ref<TwinCanvasHandle>;
  canvas: Omit<TwinCanvasProps, 'ref' | 'className'>;
  viewMenu: Omit<TwinViewMenuProps, 'className'>;
  transformToolbar: TransformToolbarProps | null;
  selectionToolbar: SelectionToolbarProps | null;
  wallDrawingBar: WallDrawingBarProps | null;
  sidebar: Omit<EditorSidebarProps, 'children'>;
  sceneTree: Omit<SceneTreeProps, 'className' | 'renderDetails'>;
  /** 펼친 노드의 속성 · 데이터 연결(`SceneNodeDetails`)에 넘길 props. */
  nodeDetails: (node: TwinNode) => SceneNodeDetailsProps;
  underlayInput: {ref: Ref<HTMLInputElement>; onFile: UnderlayFileInputProps['onFile']};
  floorplanImport: FloorplanImportDialogProps;
  modelImport: ModelImportDialogProps | null;
  leaveConfirm: LeaveConfirmDialogProps;
  Canvas?: TwinCanvasComponent;
}
```

- `TwinSceneEditorProps` 의 타입은 `TwinSceneEditor.tsx` 에 남는다. 화면 훅의 옵션 타입은 그 파일을 가져오지 않고
  훅 파일에 적으며, `TwinSceneEditorProps` 가 그것을 넓힌다(L2 가 L3 를 가져오지 않게)
- 화면 이미지 창의 기본 그리기(`ManagedScreenImageLibrary`)는 훅 파일이 `createElement` 로 만든다(훅 파일은 `.ts` 다)
- 그리는 중의 커서(`cursor-crosshair`)는 본문이 `canvas.drawMode` 로 정한다
- 떠나기 확인 창은 본문에 늘 있다. `onExit` · `onOpenViewer` 를 주지 않은 화면에서는 열릴 일이 없다

### 4.6 내장 카탈로그 (S4)

| 파일                                      | 내용                                                                                                                                                 |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/twin/parametric/catalog-rows.ts` | 생성 파일. `BUILTIN_CATALOG_ROWS: readonly BuiltinCatalogRow[]`. 빌더마다 다른 열 일곱만 든다. 손으로 고치지 않는다                                  |
| `src/lib/twin/parametric/catalog.ts`      | 상수(`BUILTIN_AUTHOR` · `BUILTIN_SOURCE_URL` · `BUILTIN_UPDATED_AT`) · `BuiltinCatalogRow` · 행을 `TwinAsset` 으로 펴는 함수 · `builtinTwinAssets()` |
| `src/lib/twin/parametric/seed.ts`         | `builtinTwinAsset(builder)` 만 남는다. 상수를 `catalog.ts` 에서 가져온다                                                                             |
| `src/lib/twin/parametric/catalog.test.ts` | `builtinTwinAssets()` 가 `PARAMETRIC_BUILDERS.map(builtinTwinAsset)` 와 깊이 같다. `UPDATE_TWIN_CATALOG=1` 이면 생성 파일을 다시 쓴다                |

- `catalog.ts` 는 빌더 레지스트리(`parametric/index.ts`) · 빌더 파일에 닿지 않는다. `src/boundary.test.ts` 의 "bundle
  weight" 에 한 건을 더한다
- `scripts/entry-weight.mjs` 의 `core: builtinTwinAssets` 에 한도를 둔다(잰 값에 여유)
- 가짜 host · 데모 host 는 그대로 `builtinTwinAssets()` 를 부른다. 빌더를 실행하지 않으므로 첫 호출이 빨라진다

### 4.7 받아 쓰는 쪽이 할 일 (`0.6.0` 으로 올릴 때)

1. 값의 전송 계약을 자기 것으로 둔다: `TwinValuesSnapshot` · `TwinValuesWriteResult` · 거절 사유 · `mergeSnapshot`
2. host 어댑터: `useValues` 는 지금 객체를 그대로 넘겨도 된다. `useWriteValues` 를 지우고 `writeValues` 로 요청 하나를
   보낸다. 묶기 · 낙관 반영 · 되돌리기 코드를 지운다
3. 두 페이지: 본뜬 조립을 화면 훅과 본문으로 바꾼다. 캔버스 대역은 `Canvas` prop 으로 넘긴다
4. 카탈로그: 서버가 `builtinTwinAssets()` 에 자기 표의 썸네일 · GLB 행을 합쳐 답한다. 시드 마이그레이션을 지운다
5. 버전 범위: 조립이 원본에 매이지 않으므로 정확한 버전으로 고정할 까닭이 줄어든다. 고정할지는 받아 쓰는 쪽이 정한다

## 5. 진행 방식 (모든 Phase 공통)

1. Phase 구현
2. `./run format` → `./check-all.sh` 통과(콘솔 블록 · 미처리 오류 0)
3. 이 파일의 해당 Phase Checklist 갱신. 구현 중 드러난 사실은 그 Phase 아래 "구현 중 드러난 것" 으로 남긴다
4. `/git-commit`
5. 다음 Phase

회귀 게이트: `TwinViewer.test.tsx` · `TwinSceneEditor.test.tsx` · `TwinSceneEditor.multi.test.tsx` 와 E2E 가 통과한다.
실패하면 시험이 아니라 구현을 고친다. 시험을 고치는 것은 §2.6 에 적은 준비부뿐이다.

## 6. Phase

### Phase 0. 기준선과 플랜 등록

- [x] `./check-all.sh` 가 기준 커밋에서 통과하는지 보고, 시험 수 · E2E 수 · 묶음 무게를 §2.1 에 적는다
- [x] `CLAUDE.md` 의 "진행 중인 플랜" 에 이 로드맵을 더한다
- [x] format → check-all → checklist 갱신 → /git-commit

**구현 중 드러난 것**

- 작업한 컴퓨터에서 헤드리스 Chromium 이 첫 WebGL 컨텍스트를 만드는 데 4.5초가 걸렸다(둘째부터는 7 ms, 렌더러는
  SwiftShader). 워커 여덟이 저마다 브라우저를 새로 시작하므로 워커마다 첫 캔버스 시험이 `openLine` 의 5초 한도를
  넘겨 E2E 7건이 실패했다. 기준 커밋에서도 같다. 워커 하나(`./npx playwright test --workers=1`)로는 20건이 모두
  통과한다. 이 플랜의 E2E 는 워커 하나로 잰다. 시험과 설정은 고치지 않았다

### Phase 1. 값 읽기의 꼴을 좁힌다 (S2)

- [x] `src/host/host.ts`: `TwinValuesData` 를 §4.1 의 꼴로 바꾼다
- [x] `src/types/twin.ts`: 네 이름을 지운다. `src/lib/twin/values.ts` 에서 `mergeSnapshot` 과 `sameReading` 을 지우고
      머리 주석의 앱 경로를 걷는다. `src/core.ts` 의 내보내기에서 뺀다
- [x] `src/lib/twin/values.test.ts` 에서 `mergeSnapshot` 절을 지운다. `scripts/entry-weight.mjs` 의 경우에서 이름을
      빼고 `docs/guides/publishing.md` 의 표를 다시 잰 값으로 고친다
- [x] `src/host/fake-host.ts` · `demo/host/host.ts`: `cursor` · `full` · `now` 를 지운다. 같은 값이면 같은 객체를 주는
      것은 그대로 둔다
- [x] 시험의 준비물에서 지운 필드를 걷는다(`useTwinLiveData.test.tsx` · `useTwinValueControls.test.tsx` ·
      `TwinViewer.test.tsx` · `fake-host.test.tsx` · `demo/host/host.test.tsx`)
- [x] `docs/guides/host-port.md` 의 `useValues` 와 "twin.cvp.run 의 훅과의 대응", `document-format.md` · `origin.md`
      의 언급을 고친다
- [x] 검증: `git grep -nE "TwinValuesSnapshot|TwinValuesWriteResult|mergeSnapshot|TWIN_VALUE_REJECT" -- src demo scripts`
      가 0건이다
- [x] format → check-all → checklist 갱신 → /git-commit

**구현 중 드러난 것**

- `TwinValuesWriter` 의 `rejected` 가 `TwinValuesWriteResult` 를 가리키고 있었다. 이 Phase 에서 `readonly {key: string}[]`
  로 좁혔다(쓰는 이 자체는 Phase 2 에서 지운다)
- 무게를 재는 경우("문서 · 기록 · 값 함수")의 이름은 `mergeSnapshot` 대신 `staleKeysAt` 으로 바꿨다. 3,634 B → 3,581 B
- 시험은 2,826건 → 2,821건이다(`mergeSnapshot` 의 다섯 건이 host 로 간다)

### Phase 2. 값 쓰기를 L2 로 옮긴다 (S3)

- [x] `src/host/host.ts`: `useWriteValues` · `TwinValuesWriter` 를 지우고 `writeValues` · `TwinValuesWriteOutcome` 을
      더한다(§4.2). `src/host/hooks.ts` 를 맞춘다. `src/index.ts` 의 타입 내보내기를 맞춘다
- [x] `src/viewer/hooks/useTwinValueWriter.ts` 를 쓴다(§4.3). 시험 `useTwinValueWriter.test.tsx`(가짜 타이머):
      창 안의 쓰기를 한 번에 보낸다 · 요청을 차례로 보낸다 · 덮개가 곧바로 선다 · `null` 은 채널을 뺀다 · 실패하면
      걷고 `error` 를 남긴다 · 거절된 키만 걷고 `rejected` 를 남긴다 · 반영 뒤 host 가 따라올 때까지 덮개가 남는다 ·
      host 가 따라오면 걷는다 · 반영된 때 host 가 이미 같은 값이면 곧바로 걷는다 · 보낼 것이 남은 키는 앞 묶음의
      결과로 걷지 않는다 · 언마운트하면 남은 쓰기를 보낸다 · `dismiss` 가 표시를 걷는다
- [x] `src/viewer/hooks/useTwinLiveData.ts`: 선택 인자와 덮개 얹기(§4.3). 시험: 덮개가 `values` · `channels` ·
      `updatedAt` · 끊김 판정에 반영된다 · 덮개가 비면 `channels` 가 host 의 객체 그대로다 · `data` 가 바뀌면
      `observe` 를 부른다
- [x] `src/viewer/hooks/useTwinValueControls.ts` 를 잇는다. 시험의 host 대역을 `writeValues` 로 바꾼다
- [x] ~~`src/viewer.ts` 에 `useTwinValueWriter` · `TwinValueWriter` · `TwinValueOverlay` 를 더한다~~ 내지 않는다(아래 기록)
- [x] `src/host/fake-host.ts` · `demo/host/host.ts`: `writeValues` 를 구현한다(곧바로 쓰고 `{rejected: []}`)
- [x] `TwinViewer.test.tsx` 의 준비부(`spyWriter`)를 `writeValues` 대역으로 바꾼다. 단언은 "host 가 그 값을 받았다"
      로 남긴다(창이 닫히기를 기다린다)
- [x] `docs/guides/host-port.md`(필수 항목 · L2 훅 표 · 대응 표) · `docs/guides/api.md`(뷰어 훅)를 고친다
- [x] 검증: `git grep -n "useWriteValues\|TwinValuesWriter" -- src demo` 가 0건이다. E2E 의 값 쓰기 건이 통과한다
- [x] format → check-all → checklist 갱신 → /git-commit

**구현 중 드러난 것**

- **덮개를 걷는 때를 바꿨다(D9).** 계획은 "반영된 뒤 그 키의 host 값이 달라졌을 때" 였다. 그러면 다른 화면의 쓰기가
  끼어든 경우에 덮개가 남는다: 우리 쓰기의 답이 오기 전에 host 가 다른 화면의 값을 이미 받았고 서버의 마지막 값도
  그것이면, 그 키는 더 바뀌지 않으므로 쓴 값을 계속 그린다. "host 가 값을 다시 줄 때(`data` 가 새 객체일 때)" 로
  바꿨다. 반영된 뒤의 첫 읽기를 사실로 받는다. 받아 쓰는 앱이 캐시를 고치던 때의 동작과 가장 나쁜 경우가 같고
  (쓰기 전에 떠난 읽기가 답보다 늦게 닿으면 옛 값이 잠깐 보인다), 답을 기다리는 동안에는 더 낫다(그사이의 읽기가 쓴
  값을 덮지 않는다). host 가 할 일은 [host 포트](../guides/host-port.md)의 "채널 값의 꼴" 에 적었다
- **`useTwinValueWriter` 를 진입점으로 내지 않는다.** 직접 짠 화면도 `useTwinValueControls` 의 `panel.onChange` 로
  값을 쓴다. 덮개와 `observe` 는 두 훅 사이의 배관이라 공개 API 로 굳히지 않는다. `useTwinLiveData` 의 인자도
  그대로 두고 덮개를 받는 꼴은 같은 파일의 `useTwinLiveDataWith` 로 갈랐다
- `error` 는 `unknown` 이다(host 가 던진 것을 그대로 `errorText` 에 넘긴다). `null` 이 아니면 실패다
- 씬이 바뀐 채 창이 열려 있으면 앞 씬의 묶음을 먼저 보낸다(같은 요청에 섞지 않는다). 묶음이 자기 씬과 host 의
  함수를 든다
- `TwinViewer.test.tsx` 에서 고친 것은 세 건의 준비부다: 값 쓰는 이 대역을 `writeValues` 대역으로 바꾸고, 쓰기가
  150 ms 뒤에 닿으므로 "host 가 받았다" 를 기다려 본다. 실패 건은 실패가 쓰기 뒤에 생기므로 스위치를 한 번 누르는
  동작을 더했다(전에는 실패한 상태의 대역을 넘겼다)
- 시험 2,821건 → 2,842건(쓰는 이 16 · 값 읽기의 덮개 4 · 값 조작 1). 묶음 무게는 `viewer: TwinViewer` 468,135 B →
  470,224 B 다

### Phase 3. 뷰어를 화면 훅과 본문으로 가른다 (S1)

- [x] `src/canvas/TwinCanvas.tsx` 에 `TwinCanvasComponent` 타입을 더하고 `src/index.ts` 가 낸다
- [x] `src/viewer/components/TwinViewerBody.tsx`(§4.4). 시험: 받은 props 를 조각에 넘긴다 · `null` 인 조각을 그리지
      않는다 · `Canvas` 를 주면 그것을 그린다
- [x] `src/viewer/useTwinViewerScreen.ts`(§4.4. 자리는 아래 기록). `TwinViewer` 의 훅 호출을 같은 순서로 옮기고 묶음을 원본의
      prop 순서대로 만든다(함정 4)
- [x] `src/viewer/TwinViewer.tsx` 를 화면 훅 · 틀 · 본문으로 다시 쓴다(D3)
- [x] `src/viewer.ts` 에 `useTwinViewerScreen` · `TwinViewerScreen` · `TwinViewerScreenOptions` · `TwinViewerBody` ·
      `TwinViewerBodyProps` 를 더한다. `src/index.test.ts` 에 한 건을 더한다
- [x] `src/viewer/composition.test.tsx` 에 "자기 틀 + 본문" 조립 한 건을 더한다(공개 진입점만으로, 캔버스는 `Canvas`
      prop 의 대역으로)
- [x] 회귀 게이트: `TwinViewer.test.tsx` 를 고치지 않고 통과한다
- [x] `docs/guides/api.md`: 층 표 · 진입점 표 · 뷰어 절에 화면 훅과 본문을 적고 "틀만 바꾸기" 보기를 더한다
- [x] format → check-all → checklist 갱신 → /git-commit

**구현 중 드러난 것**

- **화면 훅의 자리는 `hooks/` 가 아니라 `src/viewer/` 다.** 화면 훅은 `useViewerVrSettings`(기기에 설정을 남기는 L3 의
  기본 동작)를 부른다. `localStorage` 는 L3 의 기본 동작에서만 쓴다는 규약을 지키려고 `TwinViewer.tsx` 옆에 뒀다.
  §4.4 · §4.5 의 경로(`…/hooks/…Screen.ts`)는 `src/viewer/useTwinViewerScreen.ts` ·
  `src/editor/useTwinSceneEditorScreen.ts` 로 읽는다. 본문은 계획대로 L1(`components/`)이다
- `TwinCanvasComponent` 는 `(props: TwinCanvasProps) => ReactNode` 다. `ComponentType` 으로 두면 클래스 컴포넌트의
  `ref` 타입과 어긋난다. 함수 컴포넌트와 `lazy()` 의 결과가 이 꼴에 맞는다
- 본문의 조각 props 는 `className` 을 뺀 타입으로 받는다(자리는 본문이 잡는다). `TwinViewerProps` 는
  `TwinViewerScreenOptions` 를 넓힌다
- 시험의 캔버스 대역이 렌더 중에 바깥 변수를 고치면 lint(React Compiler 규칙)가 막는다. 대역이 스파이(`vi.fn`)를
  부르게 했다
- 시험 2,842건 → 2,852건(본문 5 · 조립 4 · 진입점 1). `viewer: TwinViewer` 470,224 B → 470,849 B

### Phase 4. 편집기를 화면 훅과 본문으로 가른다 (S1)

- [x] `src/editor/components/TwinSceneEditorBody.tsx`(§4.5). 시험은 Phase 3 의 본문 시험과 같은 세 가지다
- [x] `src/editor/useTwinSceneEditorScreen.ts`(§4.5. 자리는 아래 기록)
- [x] `src/editor/TwinSceneEditor.tsx` 를 다시 쓴다. `TwinSceneEditorProps` 는 화면 훅의 옵션을 넓힌다
- [x] `src/editor.ts` 에 `useTwinSceneEditorScreen` · `TwinSceneEditorScreen` · `TwinSceneEditorScreenOptions` ·
      `TwinSceneEditorBody` · `TwinSceneEditorBodyProps` 와 본문이 쓰는 조각의 props 타입 가운데 빠진 것을 더한다
- [x] `src/editor/composition.test.tsx` 에 "자기 틀 + 본문" 조립 한 건을 더한다
- [x] 회귀 게이트: `TwinSceneEditor.test.tsx` · `TwinSceneEditor.multi.test.tsx` 를 고치지 않고 통과한다
- [x] `docs/guides/api.md`: 편집기 절을 고친다
- [x] format → check-all → checklist 갱신 → /git-commit

**구현 중 드러난 것**

- 화면 훅은 Phase 3 과 같은 까닭으로 `src/editor/useTwinSceneEditorScreen.ts` 에 뒀다(`useEditorSidebarWidth` ·
  `ManagedScreenImageLibrary` 가 기기 저장소를 쓰는 L3 의 기본 동작이다). 훅 파일은 `.ts` 라 화면 그림 창의 슬롯은
  `createElement` 로 짓는다
- `nodeDetails` 는 노드를 받아 `SceneNodeDetailsProps` 를 돌려주는 함수다(화면 훅이 `useCallback` 으로 든다). 본문이 그
  함수를 `SceneTree` 의 `renderDetails` 로 감싼다. 요소가 아니라 값을 넘기므로 본문이 L1 로 남고 시험이 값을 견줄 수 있다
- 캔버스의 십자 커서(`cursor-crosshair`)는 본문이 `canvas.drawMode` 를 보고 준다. 화면 훅은 `className` 을 짓지 않는다
- 떠나기 확인(`leaveConfirm`)은 본문이 늘 그린다. `onExit` · `onOpenViewer` 를 주지 않은 화면에서는 열릴 일이 없다
- 화면 훅은 `editor`(쓰는 세션)와 `skeleton`(`EditorSkeleton` 의 props)을 함께 돌려준다. 자기 틀이 받는 동안에도
  기억한 사이드바 폭으로 골격을 그리게 하려는 것이다
- `TwinSceneEditor.test.tsx` · `TwinSceneEditor.multi.test.tsx` 는 고치지 않고 통과했다(회귀 게이트). 시험 2,852건 →
  2,864건(본문 7 · 조립 5). `editor: TwinSceneEditor` 527,850 B → 528,730 B

### Phase 5. 내장 카탈로그를 정적 자료로 낸다 (S4)

- [x] `src/lib/twin/parametric/catalog.ts` · `catalog-rows.ts` · `catalog.test.ts` 를 만든다(§4.6). 생성은
      `UPDATE_TWIN_CATALOG=1 ./test run src/lib/twin/parametric/catalog.test.ts` 다
- [x] `seed.ts` 에서 `builtinTwinAssets` 를 옮기고 `src/core.ts` 의 내보내기를 맞춘다. `seed.test.ts` 는 가져오는
      경로만 바꾼다
- [x] 생성 파일의 행을 하나 손으로 바꿔 `catalog.test.ts` 가 실패하는지 보고 되돌린다
- [x] `src/boundary.test.ts` 의 "bundle weight" 에 "내장 카탈로그는 빌더 레지스트리에 닿지 않는다" 를 더한다
- [x] `scripts/entry-weight.mjs` 의 `core: builtinTwinAssets` 에 한도를 두고 `publishing.md` 의 표를 고친다
- [x] `docs/guides/host-port.md` 의 `useAssets` · 카탈로그 절, `api.md` 의 `core` 줄을 고친다
- [x] format → check-all → checklist 갱신 → /git-commit

**구현 중 드러난 것**

- 생성 파일은 113행 · 소스 101 KB 이고, 묶으면 `core: builtinTwinAssets` 가 343,528 B → 60,267 B 다(한도 80,000 B).
  남은 무게는 빌더마다의 파라미터 정의다
- `BuiltinCatalogRow` 타입은 생성 파일이 낸다(`Pick<TwinAsset, …>`). `catalog.ts` 에 두면 생성 파일이 `catalog.ts` 를
  타입으로 되가져오게 된다. 생성 파일의 머리(주석 · 타입)도 생성기가 쓴다
- 생성기는 `catalog.test.ts` 안에 있다. 빌더는 `@/` 별칭과 three 를 쓰는 TS 라 Node 스크립트로는 돌릴 수 없고, 시험
  실행기가 이미 그 환경이다. 저장소의 Prettier 설정으로 맞춰 쓰므로 `format:check` 를 지난다
- 생성 모드(`UPDATE_TWIN_CATALOG=1`)에서는 그 파일의 다른 시험이 실패할 수 있다(이미 읽어 둔 옛 행을 본다). 다시 쓴
  뒤 보통으로 한 번 더 돌린다
- 행 하나의 발자국을 손으로 바꾸면 첫 시험이 실패하고 다시 쓰는 법을 알린다(확인하고 되돌렸다)
- `seed.test.ts` 는 경로만 바꾸지 않고 갈랐다. `builtinTwinAssets()` 를 보던 건은 `catalog.test.ts` 로 옮기고, 빌더
  하나의 행을 보는 건만 남겼다
- `docs/guides/host-port.md` 에 "카탈로그를 내는 법" 절을 더했다(서버가 있는 host 는 내장 행을 표에 베끼지 않는다)
- 시험 2,864건 → 2,869건

### Phase 6. 변경 기록 · 버전 `0.6.0` · 전체 검증

- [x] `CHANGELOG.md` 에 `0.6.0` 절을 쓴다(영어). Breaking changes: 값 읽기의 꼴 · 지운 이름 넷과 `mergeSnapshot` ·
      `useWriteValues` → `writeValues`. Added: 화면 훅 둘 · 본문 둘 · `Canvas` prop · 정적
      카탈로그. Upgrade notes: §4.7
- [x] `docs/guides/origin.md` 의 "옮기며 바꾼 것" 에 넷을 적는다. `README.md` · `README.ko.md` 의 진입점 표를 맞춘다
- [x] 버전을 세 곳에서 올린다(`package.json` · `src/core.ts` 의 `VERSION` · `package-lock.json`). 변경 기록에 날짜를
      적는다
- [x] `./check-all.sh` 전체 통과. 시험 수 · E2E 수 · 묶음 무게를 적는다
- [x] `./npm pack` 으로 tarball 을 만들어 받아 쓰는 쪽의 검증에 넘긴다(§7). tarball 은 커밋하지 않는다
- [x] 상태 줄을 "구현 완료(push 대기)" 로 바꾼다
- [x] format → check-all → checklist 갱신 → /git-commit

**구현 중 드러난 것**

- 전체 검증(`./check-all.sh --skip e2e` 뒤 `./npx playwright test --workers=1`): format · lint · build · pack ·
  storybook · test 통과. 시험 206 파일 · 2,869건(기준 202 파일 · 2,826건), E2E 20건 통과, 콘솔 블록 0건. E2E 를 워커
  하나로 잰 까닭은 Phase 0 의 기록과 같다
- 묶음 무게(B): `core` 의 스키마 여섯과 상수 3,041 · 문서 · 기록 · 값 함수 3,581(기준 3,634) · `defaultTwinNodes`
  13,368 · `builtinTwinAssets` 60,267(기준 343,528, 한도 80,000 을 새로 뒀다) · `viewer: TwinViewer` 470,849(기준
  468,135) · `editor: TwinSceneEditor` 528,730(기준 527,850). 두 화면이 는 것은 쓰기 묶기와 본문 조각이다
- 변경 기록의 날짜는 버전을 올린 날(2026-12-16)이다. `src/core.test.ts` 가 올린 버전의 절에 날짜를 요구한다. 게시하는
  날이 다르면 그날로 고친다
- tarball 은 저장소 밖에 만들어 받아 쓰는 쪽의 검증에 썼다(976 파일 · 1.56 MB). 커밋하지 않는다

## 7. 사용자 실행

- `git push origin main` · `git tag 0.6.0 && git push origin 0.6.0`(게시 워크플로가 npm 에 낸다)
- 받아 쓰는 앱의 버전 올림은 게시 뒤에 한다. 게시 전에는 로컬 tarball 로 맞춰 본다

## 8. 범위 밖 · 뒤에 할 일

- 진입점을 관심사로 더 가르는 일(`/host` · `/i18n` · `/thumbnail`). 모듈 보존 빌드로 무게는 풀렸고, 남은 것은 이름의
  정리다
- `zod` 를 피어 의존으로 옮길지 여부(앞 플랜에서 넘어온 것)
- 포트의 행 타입을 host 가 정하게 하는 제네릭 포트(앞 플랜의 D7)
- 묶는 창을 prop 으로 여는 일(D10)
- 시험 도구(`createFakeHost` · 캔버스 대역)를 진입점으로 내는 일
