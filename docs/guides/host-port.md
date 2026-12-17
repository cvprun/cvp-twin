# host 포트

뷰어(`TwinViewer`)와 씬 편집기(`TwinSceneEditor`)는 데이터를 직접 읽거나 쓰지 않는다. 화면을 그리는 쪽(host)이
`TwinHost`(`src/host/host.ts`)를 구현해 `TwinHostProvider` 로 준다. 포트를 부르는 것은 데이터 훅(L2)뿐이고 화면
조각(L1)은 포트를 모른다([공개 API](api.md) 의 "층"). 데모 앱의 구현은 `demo/host/` 에 있다.

```tsx
import {TwinHostProvider, TwinViewer, twinI18n} from '@cvprun/twin';
import '@cvprun/twin/style.css';

<TwinHostProvider host={HOST}>
  <TwinViewer sceneId={sceneId} onOpenEditor={openEditor} />
</TwinHostProvider>;
```

## 꼴

```ts
export interface HostQuery<T> {
  data: T | undefined;
  isLoading: boolean;
}
/** 목록 질의. 읽기 실패와 다시 읽기를 실으면 화면이 실패 패널 · '다시 시도' 를 그린다. */
export interface TwinListQuery<T> extends HostQuery<readonly T[]> {
  isError?: boolean;
  refetch?(): unknown;
}
export interface HostMutation<V, R = unknown> {
  mutate(vars: V): void;
  mutateAsync(vars: V): Promise<R>;
  isPending: boolean;
}
```

`use` 로 시작하는 항목은 React 훅처럼 불린다. 화면은 렌더마다 같은 순서로 부르므로 항목 안에서 훅을 써도 된다
(React Query · `useSyncExternalStore` 등). 그 밖의 항목(주소 · 오류 해석)은 보통 함수다.

## 필수 항목

| 항목                              | 뜻                                                                                                                                                                                                                                                                    |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useScene(sceneId)`               | 씬의 머리 · 문서 · 바인딩(`TwinSceneDetail`, 아래 "행의 꼴"). 없는 씬은 `null`(읽기 실패와 갈린다). `isError` · `error` 와 `refetch()`(저장 충돌 뒤 "다시 불러오기")가 있다                                                                                           |
| `useWritable(sceneId)`            | 쓸 수 있는가. 거짓이면 편집기는 읽기 전용이고, 뷰어는 값 쓰기 · 시나리오 저장 · 녹화를 막는다                                                                                                                                                                         |
| `useValues(sceneId, {enabled})`   | 채널 값(`TwinValuesData`: `values` + `offsetMs`. 아래 "채널 값의 꼴"). 값 바인딩이 없으면 `enabled` 가 거짓이다(읽지 않는다). `isError` 는 마지막 읽기의 실패다                                                                                                       |
| `writeValues(sceneId, values)`    | 채널 값을 쓴다(훅이 아닌 함수). `values` 는 키 → 값이고 `null` 은 처음 값으로 되돌린다. 요청 하나를 보내고 `{rejected}`(반영하지 못한 키)로 답한다. 쓰지 못하면 던진다. 아래 "채널 값의 꼴"                                                                           |
| `useAssets()`                     | 에셋 카탈로그(`TwinListQuery<TwinAsset>`). 카탈로그가 없는 host 는 `builtinTwinAssets()` 를 돌려준다. 서버가 있는 host 는 그 행을 자기 표에 베끼지 않고, 자기만 아는 것(썸네일 · GLB 에셋)을 합쳐 답한다(아래 "카탈로그를 내는 법")                                   |
| `assetModelUrl(slug)`             | 카탈로그 에셋의 GLB 주소. `null` 이면 그 노드는 자리 표시다(파라메트릭 에셋은 주소 없이 빌더로 그린다)                                                                                                                                                                |
| `assetThumbnailUrl(asset)`        | 카탈로그 에셋의 썸네일 주소(구워 둔 그림). `null` 이면 파라메트릭 에셋은 브라우저가 그려 메모리에 두고, 그 밖은 자리 표시 도형이다. 아래 "카탈로그 썸네일"                                                                                                            |
| `modelContentUrl({modelId, key})` | 올린 GLB 의 주소. `null` 이면 그 노드는 자리 표시다. 화면은 `models.useModels()` 의 목록이 바뀔 때 주소를 다시 읽으므로, 주소가 생기거나 바뀌면 목록도 새 객체로 낸다. 주소가 `modelId` · `key` 만으로 정해지면 `models.stableContentUrl` 로 알린다(아래 "선택 묶음") |
| `useFormatDateTime()`             | 시각 표시(`formatTime` · `toISOString`)                                                                                                                                                                                                                               |
| `errorText(error)`                | 오류를 사람이 읽을 문구로                                                                                                                                                                                                                                             |
| `useSaveDocument()`               | `{sceneId, expectedVersion, document}` 로 문서를 저장한다. 결과는 `{version}`(`TwinDocumentSaved`)이다. 읽은 버전이 낡았으면 던진다. 편집기는 답의 `version` 을 다음 저장의 `expectedVersion` 으로 보낸다(아래)                                                       |
| `useReplaceBindings()`            | `{sceneId, bindings}` 로 씬의 바인딩을 통째로 바꾼다. 결과는 id 를 매긴 바인딩이다                                                                                                                                                                                    |
| `saveConflict(error)`             | 저장 실패가 "그사이 남이 저장했다" 이면 `{version}`(서버의 지금 버전). 아니면 `null`. 편집기는 "다시 불러오기 · 덮어쓰기" 를 묻는다(덮어쓰기는 그 버전으로)                                                                                                           |

- host 객체는 마운트되어 있는 동안 같은 객체다. 모듈 상수로 두거나 범위마다 만든다(아래 "host 의 수명과 범위")
- 질의가 같은 값이면 같은 객체를 돌려준다. 렌더마다 새 배열 · 객체를 돌려주면 그 값에 걸린 effect 가 되풀이된다
- 값 읽기의 캐시 · 다시 읽기(폴링 · 알림)는 host 의 일이다. 값을 값 키(`nodeId::slot`)의 지도로 바꾸고 끊김을 재는
  일은 라이브러리(`useTwinLiveData`)가 한다
- 값 쓰기에서 host 가 하는 일은 요청 하나를 보내는 것뿐이다(`writeValues`). 쓰기를 묶고(슬라이더를 끄는 동안
  쏟아지지 않게) 답을 기다리는 동안 쓴 값을 먼저 그리고 실패 · 거절된 키를 되돌리는 일은 라이브러리
  (`useTwinValueControls`)가 한다. 아래 "채널 값의 꼴"
- **저장의 기대 버전은 편집 세션이 든다.** 씬을 세션에 실을 때의 `version` 에서 시작해, 저장의 답 · 다시 불러오기 ·
  덮어쓰기가 받은 버전으로 바뀐다. `useScene` 이 뒤에서 다시 읽혀 버전이 올라도 세션의 문서는 그대로이므로, 다음 저장은
  세션이 읽은 버전을 보내고 충돌로 거절된다(남의 저장을 조용히 덮지 않는다). host 가 저장 뒤 `useScene` 의 버전을 따라
  올리지 않아도 된다. 올리면 목록 · 제목 줄이 새 값을 보인다
- 주소 · 화면 이동은 host 가 맡는다(props 의 `onOpenEditor` · `onExit` 등). 제목 줄의 앞 · 끝(`headerStart` ·
  `headerEnd`)에 host 의 빵부스러기 · 단추를 둔다. 불러오는 중 · 읽기 실패 · 없는 씬은 화면이 그린다

## 올리기 한도

올리는 파일의 한도는 받는 쪽(host 의 저장소)이 정한다. host 는 그 값을 선택 항목 `limits` 로 준다. 주면 올리기 전
검사(`inspectGlb` · `inspectScreenImage`)가 그 값으로 거르고, 거절 문구와 그림 서랍의 안내가 그 값을 적는다. 그래서
서버의 한도를 바꿔도 라이브러리를 새로 내지 않는다.

| 항목                  | 뜻                               | 주지 않으면 |
| --------------------- | -------------------------------- | ----------- |
| `modelMaxBytes`       | 모델(GLB) 한 장의 바이트 상한    | 200 MiB     |
| `screenImageMaxBytes` | 화면 그림 한 장의 바이트 상한    | 10 MiB      |
| `screenImageMaxSide`  | 화면 그림의 가로 · 세로 상한(px) | 16384       |

- `limits` 는 `Partial<TwinLimits>`(`TwinHostLimits`)다. 일부만 줘도 되고 주지 않은 항목은 기본값이다. 기본값은 `core`
  의 `TWIN_DEFAULT_LIMITS` 다. 유한한 양수가 아닌 값(0 · 음수 · `NaN` · 무한대 · 글자)을 주면 편집기가 그리다가
  `RangeError`(`TwinHost.limits.<이름> must be a finite positive number`)를 던진다(`resolveTwinLimits`). 서버의 값을
  옮겨 적다 틀린 것을 조용히 기본값으로 바꾸면 서버가 거절할 크기를 화면이 받는다
- `limits` 는 host 객체와 수명이 같다. 렌더마다 새 객체를 주지 않는다
- 서버가 있는 host 는 서버가 쓰는 상수를 그대로 준다. 화면의 검사는 파일을 다 보낸 뒤에 거절당하지 않게 하려는
  것이므로, 받는 쪽도 같은 한도를 다시 본다
- 삼각형 수의 한도(경고 50만 · 거절 300만, `MODEL_LIMITS`)는 브라우저가 그릴 수 있는가의 판정이라 라이브러리가 든다
- 문구 다섯(`model.reject.tooLarge` · `model.reject.tooManyTriangles` · `screenImage.limits` ·
  `screenImage.rejected.tooLarge` · `screenImage.rejected.tooWide`)은 한도를 보간(`{{size}}` · `{{max}}` · `{{side}}`)으로
  받는다. 크기는 소수 한 자리까지 내림하고(`byteLimitText`), 삼각형 수는 그 언어의 짧은 표기로 내림한다
  (`countLimitText`). 문구를 자기 번역으로 덮어쓴 host 는 이 다섯에 같은 토큰을 넣는다
- 가져오기 창(`ModelImportDialog`)과 그림 서랍(`ScreenImageLibrary`)의 `maxBytes` 는 필수다. 검사가 쓴 한도와 문구의
  한도가 같아야 하므로 기본값을 두지 않는다. 훅(`useModelImport` · `useScreenImageLibrary`)이 내는 묶음에 들어 있어
  펼쳐 넘기면 된다

```ts
export const twinHost: TwinHost = {
  // …필수 항목
  limits: {
    modelMaxBytes: MODEL_MAX_BYTES,
    screenImageMaxBytes: SCREEN_IMAGE_MAX_BYTES,
    screenImageMaxSide: SCREEN_IMAGE_MAX_SIDE,
  },
};
```

## host 의 수명과 범위

| 규칙                     | 내용                                                                                                                                                                                                                                               |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 같은 객체                | `TwinHostProvider` 아래가 마운트되어 있는 동안 host 는 같은 객체다. 렌더마다 새로 만들지 않는다(모듈 상수이거나 `useMemo`). 새 객체면 주소 함수가 렌더마다 바뀌어 캔버스가 모델 주소를 다시 묻는다                                                 |
| 같은 구성                | 마운트되어 있는 동안 `use…` 항목과 선택 묶음의 있고 없음이 바뀌지 않는다. 화면은 묶음에 따라 다른 훅을 부르므로, 바뀌면 훅 호출 순서가 어긋난다                                                                                                    |
| `this` 없이 불린다       | 보통 함수(주소 · 오류 해석 · 조각 올리기 등)는 떼어 내어 불린다. 화살표 함수나 클로저로 둔다. 클래스의 메서드로 두지 않는다                                                                                                                        |
| 범위(프로젝트 등)가 있다 | 범위마다 host 를 만들어 클로저가 범위를 들게 한다. 보통 함수는 훅을 부를 수 없으므로 범위를 라우터에서 읽지 못한다. 범위가 바뀌면 `key` 로 다시 마운트한다. 편집 세션(되돌리기 기록) · 진행 중인 녹화 · 올리는 중인 모델이 앞 범위와 함께 사라진다 |

```tsx
function ProjectTwinViewer({projectId, sceneId}: {projectId: string; sceneId: string}) {
  // 프로젝트마다 한 번 만든다. 보통 함수(modelContentUrl 등)가 projectId 를 클로저로 든다.
  const host = useMemo(() => createProjectTwinHost(projectId), [projectId]);
  return (
    <TwinHostProvider key={projectId} host={host}>
      <TwinViewer sceneId={sceneId} />
    </TwinHostProvider>
  );
}
```

`src/host/scoped-host.test.tsx` 가 이 규칙을 본다. 데모의 host(`demo/host/host.ts`)는 범위가 없어 모듈 상수다.

## 행의 꼴

포트가 주고받는 행에는 화면이 읽는 열과 `core` 의 입력 스키마 · 내보내기 파일이 싣는 열만 있다. 타입은
`@cvprun/twin/core` 가 낸다.

| 타입                | 열                                                                                                     | 쓰는 곳                                                                                                                                                                           |
| ------------------- | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TwinScene`         | `id` · `name` · `version`                                                                              | 제목 줄의 이름, 세션에 실을 때의 `version`(첫 저장의 `expectedVersion`)                                                                                                           |
| `TwinSceneDetail`   | 위에 더해 `document` · `bindings`                                                                      | `useScene` 의 결과. 캔버스와 데이터 연결                                                                                                                                          |
| `TwinDocumentSaved` | `version`                                                                                              | `useSaveDocument` 의 결과. 편집기가 다음 저장의 `expectedVersion` 으로 보낸다                                                                                                     |
| `TwinScenario`      | `id` · `name` · `description` · `spec`                                                                 | 각본 목록 · 재생. `description` 은 화면이 읽지 않고 입력 스키마와 내보내기 파일의 각본 항목이 싣는다                                                                              |
| `TwinRecording`     | `id` · `name` · `ended_at` · `segment_count`                                                           | 기록 목록 · 되감기(조각을 0 번부터 `segment_count` 개 읽는다). 진행 중이면 `ended_at` 이 `null` 이다                                                                              |
| `TwinModel`         | `id` · `name` · `file_name` · `byte_size` · `triangle_count` · `bbox`                                  | 모델 탭의 카드 · 놓기(`file_name` 이 놓은 노드의 `key` 가 된다) · 바닥에 앉히기(`bbox`)                                                                                           |
| `TwinScreenImage`   | `id` · `name` · `width` · `height`                                                                     | 화면 그림 창의 카드                                                                                                                                                               |
| `TwinAsset`         | `slug` · `name` · `category` · `tags` · `author` · `license` · `is_parametric` · `builder_id` · `bbox` | 에셋 브라우저의 카드 · 분류 · 검색 · 놓기. `bbox` 는 썸네일이 없을 때 카드의 자리 표시 도형의 비율이다. 매개변수 칸 · 애니메이션 채널은 행이 아니라 빌더(`builder_id`)에서 읽는다 |

- **host 는 더 넓은 행을 넘겨도 된다.** 자기 저장소의 열(프로젝트 · 만든 사람 · 시각 · 크기 등)을 둔 행을 그대로
  돌려주면 된다. 라이브러리는 위의 열만 읽고 나머지를 건드리지 않는다. 자기 화면(목록 · 설정)이 쓰는 열은 host 가 자기
  타입으로 든다(예: `interface MyScene extends TwinScene {updated_at: string}`)
- 각본 · 기록이 어느 씬의 것인지는 host 가 가른다(`useScenarios(sceneId)` · `useRecordings(sceneId)` 가 그 씬의 것만
  돌려준다). 행에 씬을 가리키는 열이 없다
- 포트가 행을 host 로 되돌려 주는 자리는 `assetThumbnailUrl(asset)` 하나다. 나머지 변경은 id 를 받는다. 이때 인자는
  `useAssets` 가 준 객체 그대로다. host 가 넓은 행을 주었으면 그 열(썸네일의 갱신 표지 등)을 읽어 주소를 정한다
- `TwinAsset`(카탈로그의 한 줄)도 같다. 라이브러리가 스스로 만드는 행(`builtinTwinAssets()`)에는 위의 열만 있고,
  출처 주소 · 갱신 시각 · GLB 와 썸네일이 있는가처럼 host 의 저장소가 아는 것은 host 가 자기 타입에 얹는다(예:
  `interface MyAsset extends TwinAsset {thumbnail_version: string | null}`). GLB 가 있는가는 `assetModelUrl(slug)`
  이, 썸네일이 있는가는 `assetThumbnailUrl(asset)` 이 주소를 주는가로 정한다
- **열을 더할 때**: 화면이 새 열을 읽게 되면 `src/types/twin.ts` 와 열의 집합을 고정한 `src/types/twin.test.ts`, 이
  표, `CHANGELOG.md` 를 함께 고친다. 필수 열을 더하는 것은 host 의 타입을 어긋나게 하는 변경이다

## 카탈로그를 내는 법

내장 카탈로그(`@cvprun/twin/core` 의 `builtinTwinAssets()`)는 빌더 레지스트리에서 미리 만들어 둔 정적 자료다. 빌더를
실행하지 않고 React · three 에 닿지 않으므로 브라우저 · 서버 · CLI 어디서나 부른다. 부를 때마다 같은 배열이다.

| host                            | `useAssets` 가 돌려주는 것                                                                                                     |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 서버가 없다                     | `builtinTwinAssets()` 그대로                                                                                                   |
| 서버가 썸네일을 구워 둔다       | 서버가 `builtinTwinAssets()` 의 행에 자기 열(썸네일의 갱신 표지 등)을 얹어 답한다. 서버의 표에는 slug 와 썸네일의 키만 둔다    |
| 서버에 자기 에셋(GLB)이 더 있다 | 위에 자기 표의 행을 이어 붙인다. 그 행은 `is_parametric: false` · `builder_id: null` 이고 slug 가 내장 것과 겹치지 않아야 한다 |

- **내장 행을 자기 표에 베끼지 않는다.** 베끼면 라이브러리를 올릴 때마다 표를 다시 채워야 하고, 그 차례를 놓치면
  화면의 빌더와 표의 발자국 · 파라미터가 어긋난다. 라이브러리가 아는 열(이름 키 · 분류 · 파라미터 정의 · 발자국 ·
  채널)은 라이브러리의 버전을 따라가게 둔다
- 서버가 합쳐 답하면 화면과 서버가 같은 버전의 라이브러리를 쓰는지에 기대지 않는다. 화면이 따로 합치는 것보다 낫다
- 레지스트리에 없는 빌더를 host 가 따로 뒀으면 그 행은 `builtinTwinAsset(builder)` 로 만든다. 빌더를 실행하므로(기본
  파라미터의 메시로 발자국을 잰다) 요청마다 부르지 않고 만들어 둔다
- 생성 파일(`src/lib/twin/parametric/catalog-rows.ts`)이 레지스트리와 같은지는 `catalog.test.ts` 가 본다. 빌더 ·
  재질 · 썸네일 설정을 고치면 그 시험이 실패하고, `UPDATE_TWIN_CATALOG=1 ./test run src/lib/twin/parametric/catalog.test.ts`
  로 다시 쓴다. 생성 파일에는 행마다 모습 표지(`look`)도 적혀 있다(아래 "구워 둔 그림이 낡았는가")

## 채널 값의 꼴

`useValues` 가 돌려주는 `data`(`TwinValuesData`)에는 화면이 읽는 것만 있다.

| 필드       | 뜻                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------- |
| `values`   | 별칭 키 → `TwinValueReading`(`value` · `at`). 한 번도 쓰지 않은 채널은 없거나 `at` 이 `null` 이다 |
| `offsetMs` | 서버 시각 − 이 컴퓨터의 시각(ms). 서버가 없는 host 는 0 이다                                      |

- 값을 받아 오는 방법은 host 가 정한다(주기적으로 전부 읽기 · 변경분 읽기 · 밀어 넣기). 기준점 · 변경분 표시 · 서버
  시각 같은 응답의 필드와 응답을 합치는 계산은 host 의 것이고 라이브러리에 없다. host 는 자기 캐시의 객체를 그대로
  넘겨도 된다(더 넓어도 된다)
- **참조를 지킨다.** 값과 `at` 이 같은 채널은 앞의 객체를 그대로 두고, 바뀐 것이 없으면 `values` 도 앞의 객체여야
  한다. 화면은 그 참조로 다시 그릴지 정한다. 렌더마다 새 객체를 주면 값에 걸린 effect 가 되풀이된다
- `at` 은 서버가 받은 시각이다. 끊김 판정(`staleAfterSec`)과 값 패널의 갱신 시각을 이것과 `offsetMs` 로 잰다

`writeValues(sceneId, values)` 는 받은 값을 그대로 한 번 보낸다. 화면이 바라는 나머지는 라이브러리가 한다.

| 일             | 라이브러리가 하는 것                                                                                        |
| -------------- | ----------------------------------------------------------------------------------------------------------- |
| 묶기           | 첫 쓰기에서 창(150 ms)을 열고 창 안의 쓰기를 한 번에 넘긴다. 같은 키는 마지막 값이 남는다                   |
| 차례           | 앞 요청의 답이 온 뒤에 다음 요청을 넘긴다                                                                   |
| 먼저 그리기    | 쓴 값을 `useValues` 의 값 위에 얹어 그린다(값 패널 · 캔버스 · 기록). 받은 시각은 `Date.now() + offsetMs` 다 |
| 실패 · 거절    | 던지면 그 묶음의 키를, `rejected` 에 든 키를 곧바로 걷고(host 의 값으로 돌아간다) 값 패널에 까닭을 적는다   |
| 반영된 뒤      | host 가 `useValues` 로 값을 다시 줄 때 얹은 값을 걷는다. 답이 왔을 때 이미 쓴 값이 와 있으면 곧바로 걷는다  |
| 화면을 떠날 때 | 창에 남은 쓰기를 곧바로 넘긴다(그래서 훅이 아니라 함수다)                                                   |

- **반영된 값이 `useValues` 에 보이게 한다.** 답한 뒤 자기 캐시에 넣거나 다시 읽는다(서버가 변경을 알려 주면 그
  알림으로 읽어도 된다). 그때 `data` 가 새 객체가 되고 라이브러리가 얹은 값을 걷는다. `data` 는 값이 바뀌었거나
  다시 읽었을 때만 새 객체여야 한다
- 쓰기 전에 떠난 읽기가 답보다 늦게 닿으면 옛 값이 잠깐 보인다. 요청을 보낼 때 받는 중인 읽기를 멈추면 그런 일이
  없다
- 답을 기다리는 키의 값은 host 가 그사이 무엇을 주든 쓴 값으로 그린다
- `rejected` 의 항목은 `key` 만 읽는다. 거절한 까닭 같은 필드를 더 실어도 된다

## 선택 묶음

묶음을 주면 그 기능이 켜지고 빼면 꺼진다. L2 훅이 묶음의 있고 없음을 읽어, 없으면 조각에 그 데이터 · 콜백을
넘기지 않는다(조각은 그 UI 를 그리지 않는다). 직접 짠 화면은 `useHostFeatures()` 로 읽는다. 없는 묶음의 포트 훅은 빈
목록 · 거절하는 변경을 돌려준다.

| 묶음            | 항목                                                                                                                                                             | 없을 때                                |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `thumbnail?`    | `save(sceneId, dataUrl)`: 편집기가 저장할 때 찍은 캔버스(data URL). 문서 저장 뒤에 부르고, 실패해도 저장을 막지 않는다                                           | 찍지 않는다                            |
| `models?`       | `useModels()` · `stableContentUrl?` · `useImportModel()` · `useUpdateModel()`(`{modelId, name}`) · `useDeleteModel()`(`{modelId, force?}`) · `modelInUse(error)` | 편집기에 모델 탭 · GLB 가져오기가 없다 |
| `screenImages?` | `useScreenImages(options?)`(`TwinListQuery`) · `useUploadScreenImage()`(`{file, name, width, height}`) · `useDeleteScreenImage()` · `imageUrl(imageId)`          | 화면 바인딩 · 그림 서랍이 없다         |
| `scenarios?`    | `useScenarios(sceneId)` · `useCreateScenario(sceneId)` · `useUpdateScenario(sceneId)`(`{scenarioId, input}`) · `useDeleteScenario(sceneId)`                      | 뷰어에 시나리오 UI 가 없다             |
| `recordings?`   | `useRecordings(sceneId)` · `useCreateRecording(sceneId)`(이름) · `useDeleteRecording(sceneId)` · `putSegment` · `getSegment` · `finalize`                        | 뷰어에 녹화 · 다시 보기 UI 가 없다     |

- **모델 주소와 목록**(`models.stableContentUrl`): 올린 모델의 주소가 목록과 상관없이 `modelId` · `key` 만으로
  정해지는 host(서버의 내려받기 경로 등)는 참으로 둔다. 그러면 `useTwinModelUrls` 가 `useModels()` 를 부르지 않고 host
  가 같은 동안 같은 주소 함수를 낸다. 목록을 그리지 않는 화면(뷰어)이 쓰지 않을 목록을 받지 않는다. 없거나 거짓이면
  `0.4.0` 과 같이 목록이 바뀔 때마다 주소 함수가 바뀌고 캔버스가 주소를 다시 묻는다. 주소가 올린 뒤에야 생기는
  host(파일을 메모리에 두는 host 등)는 알리지 않는다. 알리면 자리 표시였던 노드가 파일을 받아도 채워지지 않는다
- **화면 그림 목록을 읽는 때**(`useScreenImages(options?)`): `options` 는 `TwinListOptions`(`{enabled?: boolean}`)다.
  `TwinSceneEditor` 는 노드의 데이터 연결을 처음 펼칠 때까지 `{enabled: false}` 로 부르고, 그 뒤로는 `{enabled: true}`
  로 부른다. `enabled` 가 거짓이면 읽지 않고 `data` 는 `undefined`, `isLoading` 은 거짓으로 돌려준다(React Query 라면
  `enabled` 를 그대로 넘긴다). 인자를 무시하는 host 도 타입이 맞고 동작은 `0.4.0` 과 같다(화면을 열 때 읽는다). 다른
  목록(`useModels` · `useScenarios` · `useRecordings`)에는 이 인자가 없다
- **화면 그림의 id 는 UUID 다.** 화면 바인딩의 저장 형식(`twinScreenImageTargetSchema`)이 `imageId` 를 UUID 로 본다.
  `useUploadScreenImage` 가 돌려주는 행의 `id` 가 UUID 가 아니면 그 그림을 건 바인딩이 미완성으로 남아 저장이 막힌다
- **모델 가져오기**: GLB 검사(`inspectGlb`)와 발자국 · 삼각형 수 계산은 라이브러리가 한다. host 는
  `{file, name, triangleCount, bbox, onProgress?, signal?}` 를 받아 올리고 모델 행을 돌려준다. 모델의 `key` 는 host
  가 정하는 글자다(라이브러리는 뜻을 모른다). 올리는 중에 편집기가 사라지면 `signal` 을 중단한다(`useModelImport`).
  중단을 따르지 않아도 되며, 그때 돌려준 모델은 놓지 않는다
- **모델 삭제**: 씬에 놓인 모델이면 거절하고, `modelInUse(error)` 가 `{scenes}`(놓인 씬 수)를 돌려준다. 편집기가
  확인을 받고 `force: true` 로 다시 부른다
- **녹화 조각**: `putSegment(recordingId, index, samples)` 는 번호 순서로 온다. 같은 번호를 다시 받아도 안전해야
  한다(재시도). `getSegment(recordingId, index)` 는 조각이 없으면(아직 올라오지 않았으면) `null` 이다. 뷰어는 `null`
  을 만나면 거기까지로 되감기를 연다. 조각의 직렬화(JSONL 등)는 host 가 정한다. `@cvprun/twin/core` 의
  `encodeSegment` · `decodeSegment` 를 써도 된다. `finalize(recordingId)` 는 기록을 닫는다(끝난 시각)

## 포트 항목을 부르는 L2 훅

직접 짠 화면이 어떤 훅을 쓰면 어떤 항목이 불리는지의 대응이다. 훅 이름은 공개 진입점의 것이다(`useTwinLiveData` 등
제공자는 묶음 훅이 안에서 부른다). 여기 없는 L2 훅(`usePlacement` · `useSceneTree` · `useWallDrawingTool` ·
`useFloorplanUnderlay` · `useFloorplanImport` · `useTwinReadings` · `useTwinTimeline` · `useTwinEditorHotkeys` 등)은 포트를
부르지 않는다.

| 포트 항목                                                                                     | 부르는 훅                                                                                                                                                                                                                        |
| --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useScene`                                                                                    | `useScenePhase`(`useTwinSceneEditing` · `useTwinViewerScene` 이 쓴다). `refetch` 는 충돌 뒤 다시 불러오기 · 다시 시도                                                                                                            |
| `useWritable`                                                                                 | `useTwinSceneEditing` · `useTwinViewerScene`                                                                                                                                                                                     |
| `useValues`                                                                                   | `useTwinLiveData`(`useTwinValueControls` 가 쓴다)                                                                                                                                                                                |
| `writeValues`                                                                                 | `useTwinValueControls`(쓰기를 묶어 보내고 답을 기다리는 동안 쓴 값을 먼저 그린다)                                                                                                                                                |
| `useAssets` · `assetThumbnailUrl`                                                             | `useTwinAssetCatalog`                                                                                                                                                                                                            |
| `assetModelUrl` · `modelContentUrl`                                                           | `useTwinModelUrls`(`modelContentUrl` 은 `models.useModels` 의 목록과 함께 읽는다. `models.stableContentUrl` 이 참이면 목록을 읽지 않는다)                                                                                        |
| `useFormatDateTime`                                                                           | `useTwinViewerScene` · `useFormatDateTime`                                                                                                                                                                                       |
| `errorText`                                                                                   | 실패 문구를 내는 훅 모두(`useTwinSceneEditing` · `useModelImport` · `useTwinModelLibrary` · `useScreenImageLibrary` · `useTwinValueControls` · `useTwinRecordingSet` · `useEntryDeletion` · `useTwinRecorder` · `useTwinReplay`) |
| `useSaveDocument` · `useReplaceBindings` · `saveConflict`                                     | `useTwinSceneEditing`                                                                                                                                                                                                            |
| `thumbnail.save`                                                                              | `useTwinSceneEditing`(캔버스 핸들의 `capture()`)                                                                                                                                                                                 |
| `models.useModels` · `useUpdateModel` · `useDeleteModel` · `modelInUse`                       | `useTwinModelLibrary` · `useTwinModelUrls`(`useModels` 만. `stableContentUrl` 이 참이면 부르지 않는다)                                                                                                                           |
| `limits`                                                                                      | `useModelImport` · `useScreenImageLibrary`(검사에 넘기고 `maxBytes` 로 돌려준다)                                                                                                                                                 |
| `models.useImportModel`                                                                       | `useModelImport`(`useEditorImports` 가 쓴다)                                                                                                                                                                                     |
| `screenImages.useScreenImages` · `useUploadScreenImage` · `useDeleteScreenImage` · `imageUrl` | `useScreenImageLibrary`(`useBindingScreenImages` 가 쓴다. 둘 다 `{enabled?}` 를 받아 `useScreenImages` 에 넘긴다) · `useTwinScreenMedia`(`imageUrl` 만)                                                                          |
| `scenarios.*`                                                                                 | `useTwinScenarioSet`                                                                                                                                                                                                             |
| `recordings.useRecordings` · `useCreateRecording` · `useDeleteRecording`                      | `useTwinRecordingSet`                                                                                                                                                                                                            |
| `recordings.putSegment` · `finalize`                                                          | `useTwinRecorder`(`useTwinRecordingSet` 이 쓴다)                                                                                                                                                                                 |
| `recordings.getSegment`                                                                       | `useTwinReplay`(`useTwinRecordingSet` 이 쓴다)                                                                                                                                                                                   |
| 선택 묶음의 있고 없음                                                                         | `useHostFeatures` · `useTwinModelLibrary` · `useScreenImageLibrary` · `useTwinScenarioSet` · `useTwinRecordingSet`                                                                                                               |

## 카탈로그 썸네일

에셋 브라우저의 카드는 세 단으로 그림을 고른다.

| 단  | 그림                                    | 쓰는 때                                                                 |
| --- | --------------------------------------- | ----------------------------------------------------------------------- |
| 1   | `assetThumbnailUrl(asset)` 이 준 주소   | 주소가 있고 읽힐 때. 구워 둔 그림이 늘 먼저다                           |
| 2   | 브라우저가 그 자리에서 그린 임시 썸네일 | 1 이 없는(`null` 이거나 읽지 못한) 파라메트릭 에셋                      |
| 3   | 발자국 비율의 도형                      | 2 를 굽는 중이거나 굽지 않을 때(GLB 에셋 · GPU 없이 그리는 브라우저 등) |

- 임시 썸네일은 화면에 들어온 카드만, 렌더러 하나로 한 장씩 굽는다. 카탈로그 전체를 한꺼번에 굽지 않는다(113 장에
  내장 GPU 로 2 초, 소프트웨어 WebGL 로 11 초가 든다)
- GPU 가 있는 브라우저에서만 굽는다. GPU 없이 그리는 브라우저(소프트웨어 WebGL)에서는 세션을 열고 첫 장을 굽는
  데 1 초가 넘게, 그 뒤로도 한 장에 100 ms 가까이 들고 그동안 씬 캔버스가 함께 느려진다. 판정은 브라우저에 맡긴다
  (`failIfMajorPerformanceCaveat` 를 건 WebGL2 컨텍스트가 만들어지는가)
- 페이지가 살아 있는 동안만 메모리에 둔다(blob 주소). 올리지 않고, 새로 고치면 다시 굽는다. CSP 는 `img-src blob:`
  이 필요하다
- host 가 나중에 주소를 주면(구운 뒤 카탈로그를 다시 읽어 `assetThumbnailUrl` 이 주소를 내면) 1 로 바뀐다. 읽지 못한
  주소는 그 주소로만 기억하므로, 다시 구워 주소(`?v=`)가 바뀌면 새 주소를 다시 건다
- 굽기를 서버에 올려 두는 일(1)은 여전히 host 의 것이다. 구워 두면 첫 화면이 WebGL 없이 `<img>` 로 끝난다.
  루트의 `createThumbnailSession(assetModelUrl?)` 으로 세션을 열어 에셋마다 `render(asset)` 이 준 `Blob` 을 올리고,
  다 구우면 `dispose()` 한다([공개 API](api.md) 의 "공용")

### 구워 둔 그림이 낡았는가

구워 둔 그림은 구울 때의 빌더 · 재질 · 썸네일 설정으로 그린 것이다. 라이브러리를 올려 그 가운데 하나가 바뀌면 카드의
그림과 씬에 놓은 설비가 달라지는데, 그림만 보고는 알 수 없다. `core` 의 `builtinAssetLook(slug)` 이 그 판정의 재료다.

- `builtinAssetLook(slug)` 은 내장 에셋의 **모습 표지**(16진 글자 16자)를 준다. 썸네일이 그리는 것의 지문이다: 기본
  매개변수로 지은 메시(정점 · 법선 · 재질 구간), 그 메시가 쓰는 three 재질(`parametricMaterial` 의 결과), 썸네일 설정
  (`THUMBNAIL_STYLE`), three 의 판. 이 가운데 하나가 바뀌면 값이 바뀌고, 썸네일에 그리지 않는 것(화면 사각형 · 하늘 ·
  지면 같은 환경)만 바뀌면 그대로다. 적어 둔 값을 읽을 뿐 빌더를 실행하지 않으므로 서버 · CLI 에서도 부른다
- 라이브러리는 썸네일을 그리는 코드(`asset-thumbnail.ts`)를 고쳐 그림이 달라지면 `THUMBNAIL_STYLE.revision` 을 올린다.
  그러면 모든 표지가 바뀐다
- **구울 때** 그 에셋의 표지를 그림과 함께 적어 둔다. **나중에** 적어 둔 표지가 지금의 `builtinAssetLook(slug)` 과 다르면
  그 그림은 낡은 것이다. 다시 굽고 표지를 새로 적는다. 표지를 적지 않고 구운 그림(이 기능 앞의 것)은 낡았는지 알 수
  없으므로 한 번 다시 굽는다
- 내장 에셋이 아니면 `null` 이다. host 가 더한 GLB 에셋은 host 가 자기 표지(파일의 해시 · 갱신 시각 등)를 쓴다
- 표지는 화면이 읽는 카탈로그 행(`TwinAsset`)에 싣지 않는다. 구운 그림을 관리하는 쪽만 읽는다
- 버전마다 바뀐 표지의 수는 `CHANGELOG.md` 의 `Upgrade notes` 에 적는다

```ts
import {builtinAssetLook} from '@cvprun/twin/core';

// 구울 때: 그림과 함께 표지를 적는다.
await putThumbnail(slug, blob, {look: builtinAssetLook(slug)});

// 나중에: 적어 둔 표지가 지금의 것과 다르면 다시 굽는다.
const stale = stored.look !== builtinAssetLook(slug);
```

## 가짜 host

시험 · 스토리는 `createFakeHost(seed?, overrides?)` 를 쓴다(`src/host/fake-host.ts`). 씬 · 값 · 모델 · 화면 그림 ·
시나리오 · 녹화를 메모리에 두고 포트대로 동작한다(쓰면 읽기에 곧바로 보인다). 선택 묶음은 모두 주고, 묶음을 빼려면
`overrides` 에 `{recordings: undefined}` 처럼 준다. `state` 로 메모리를 읽고 `setValues` 로 바깥의 값 변경을 흉내
낸다. 올리기 한도(`limits`)처럼 가짜 host 가 주지 않는 선택 항목도 `overrides` 로 준다.

서버가 하는 일 셋을 흉내 낸다.

- **요청이 도는 동안.** `hold()` 뒤의 변경(저장 · 바인딩 · 썸네일 · 값 쓰기 · 모델 · 화면 그림 · 각본 · 기록)은
  `release()` 까지 메모리에 닿지 않고, 훅으로 받은 변경은 그동안 `isPending` 이 참이다. `release()` 는 붙든 것을 부른
  차례대로 끝내고 붙들기를 그친다. 저장의 다음 단계도 붙들려면 `release()` 바로 뒤에 `hold()` 를 다시 부른다. `hold()`
  를 부르지 않으면 변경은 부른 자리에서 끝난다
- **값 쓰기의 거절.** 씨앗의 `rejectValueKeys` 에 든 키는 쓰지 않고 답의 `rejected` 에 싣는다
- **바인딩의 검사.** `useReplaceBindings` 는 `twinBindingsReplaceSchema` 로 검사해, 겹친 (노드, 채널) · 겹친 별칭 키 ·
  모르는 열이 있으면 `FakeHostError('invalid_bindings')` 로 통째로 거절한다

새로 매기는 id(바인딩 · 모델 · 화면 그림 · 각본 · 기록)는 UUID 꼴이다.

## 포트의 적합성 건

자기 host 가 포트의 약속을 지키는지는 `twinHostContract`(`@cvprun/twin/testing`)로 본다. 건의 목록을 돌려주고, 받은
쪽이 자기 시험 틀에 얹는다. 시험 틀을 가져오지 않으므로 훅을 그리는 도구를 인자로 준다.

```ts
import {act, renderHook} from '@testing-library/react';
import {twinHostContract} from '@cvprun/twin/testing';

const cases = twinHostContract({
  // 건마다 부른다. 쓸 수 있는 씬 하나를 가진 새 host 를 준다.
  create: () => ({host: createMyHost(), sceneId: 'scene-1'}),
  // Provider 가 필요한 host 는 감싼 renderHook 을 준다.
  harness: {renderHook, act},
});

for (const entry of cases) {
  it(entry.name, entry.run);
}
```

| 건                                                                                               | 약속                                                                   |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| `useScene` 이 씬을 내고 다시 그려도 같은 객체이며, 없는 id 는 `null` 이다                        | 위 "필수 항목" 의 `useScene`. 없는 씬은 읽기 실패(`isError`)가 아니다  |
| 읽은 버전으로 저장하면 더 큰 `version` 을 주고, 그 버전으로 다시 저장된다                        | `useSaveDocument`. 화면은 답의 버전을 다음 저장의 기대 버전으로 보낸다 |
| 낡은 버전의 저장은 거절되고 `saveConflict(error)` 가 지금 버전을 준다. 다른 오류에는 `null` 이다 | `saveConflict`                                                         |
| `useReplaceBindings` 가 id 를 매긴 바인딩을 주고 `useScene` 의 `bindings` 에 보인다              | `useReplaceBindings`                                                   |
| `writeValues` 의 답이 `{rejected}` 이고 쓴 값이 `useValues` 에 보인다                            | `writeValues` · `useValues`                                            |
| `useAssets().data` 가 다시 그려도 같은 배열이다                                                  | `useAssets`. 렌더마다 새 배열이면 카탈로그에 걸린 계산이 되풀이된다    |

- 건은 씬에 노드 하나(`twin-host-contract-node`)를 저장하고 그 노드에 값 바인딩 하나(`twin-host-contract.speed`)를 건다.
  서버를 읽는 host 는 시험용 씬을 준다
- 없는 씬의 id 가 정해진 꼴(UUID 등)이어야 하는 host 는 `create()` 가 `missingSceneId` 를 함께 준다
- 읽기가 늦게 오는 host(서버)는 값이 올 때까지 1초를 기다린다
- 이 저장소에서는 가짜 host(`src/host/fake-host.test.tsx`)와 데모 host(`demo/host/host.test.tsx`)에 돌린다

받아 쓰는 쪽은 진입점 `@cvprun/twin/testing` 에서 가져온다(`createFakeHost` · `fakeScene` · `FakeHostError`. 캔버스의
대역 `createTwinCanvasDouble` 도 같은 진입점이 낸다. [공개 API](api.md) 의 "시험 도구"). 포트를 구현한 자기 host 를
시험하는 것이 아니라, 뷰어 · 편집기를 그리는 화면의 시험에서 서버 없이 포트를 채울 때 쓴다.

이 저장소 안에서는 `renderWithHost(ui, host)`(`src/host/testing.tsx`)가 Provider 로 감싸 그리고, 스토리는 데코레이터
`withHost(host?)`(`src/host/story.tsx`)를 단다(`.storybook/` 은 공개 진입점만 가져오므로 기본 host 를 두지 않는다).

## twin.cvp.run 의 훅과의 대응

twin.cvp.run(React Query)이 이 포트를 구현할 때의 대응이다.

| 포트                                                | twin.cvp.run                                                                                                                                                              |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useScene`                                          | `useTwinScene(projectId, sceneId)`                                                                                                                                        |
| `useWritable`                                       | `useProjectRole(projectId).hasRoleAtLeast('editor')`                                                                                                                      |
| `useValues` · `writeValues`                         | `useTwinValues`(캐시의 객체를 그대로 넘긴다. `values` · `offsetMs` 가 들어 있다) · `patchTwinValues`(값 쓰기 요청 하나. 실패는 던지고 응답의 `rejected` 를 그대로 넘긴다) |
| `useAssets` · `assetModelUrl` · `assetThumbnailUrl` | `useTwinAssets` · 에셋의 GLB 경로 · `twinAssetThumbnailUrl(slug, thumbnail_version)`(`thumbnail_version` 은 앱이 얹은 열이다)                                             |
| `modelContentUrl`                                   | 프로젝트의 모델 내려받기 경로. 경로가 `modelId` · `key` 만으로 정해지므로 `models.stableContentUrl` 은 참이다                                                             |
| `useSaveDocument` · `useReplaceBindings`            | `useSaveTwinDocument` · `useReplaceTwinBindings`                                                                                                                          |
| `saveConflict` · `models.modelInUse`                | `ApiError` 의 `scene_conflict`(`body.version`) · `model_in_use`(`body.scenes`)                                                                                            |
| `thumbnail.save`                                    | `uploadSceneThumbnail(projectId, sceneId, dataUrl)`                                                                                                                       |
| `models`                                            | `useTwinModels` · `useUpdateTwinModel` · `useDeleteTwinModel` · 모델 멀티파트 올리기                                                                                      |
| `screenImages`                                      | `useTwinScreenImages`(`options.enabled` 를 질의의 `enabled` 로 넘긴다) · `useUploadTwinScreenImage` · `useDeleteTwinScreenImage` · `twinScreenImageUrl`                   |
| `scenarios`                                         | `useTwinScenarios` · `useCreateTwinScenario` · `useUpdateTwinScenario` · `useDeleteTwinScenario`                                                                          |
| `recordings`                                        | `useTwinRecordings` · 만들기 · 지우기 · 조각 올리기 · 읽기(404 → `null`) · `finalizeTwinRecording`                                                                        |
| `useFormatDateTime` · `errorText`                   | `useFormatDateTime` · `errorMessage`(`apiErrorText`)                                                                                                                      |

프로젝트 id 는 프로젝트마다 만든 host 가 클로저로 든다(위 "host 의 수명과 범위").

## host 가 갖출 것

| 항목      | 내용                                                                                                                                                                                                                                                                                       |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 피어 의존 | `react` · `react-dom` · `i18next` · `react-i18next` · `zod` 를 설치한다([게시](publishing.md) 의 "의존성")                                                                                                                                                                                 |
| host 포트 | `TwinHostProvider` 에 위 포트를 구현한 객체를 준다. 마운트 동안 같은 객체다(모듈 상수이거나 범위마다 만든 것)                                                                                                                                                                              |
| 문구      | `twinI18n`(`{ns, resources: {ko, en}}`)을 i18next 에 등록한다. 네임스페이스는 `cvpTwin` 이다                                                                                                                                                                                               |
| CSS       | Tailwind v4 를 쓰면 자기 CSS 에서 `@cvprun/twin/theme.css` 를 가져오고 `@source` 로 패키지를 가리킨다. 쓰지 않으면 컴파일한 `style.css` 를 가져온다. 어두운 화면은 `<html class="dark">`                                                                                                   |
| CSP       | GLB 의 meshopt 압축을 풀려면 `script-src 'wasm-unsafe-eval'`, GLB 안의 텍스처와 카탈로그의 임시 썸네일에 `img-src blob:`, 텍스처에 `connect-src blob:` 가 필요하다. `'unsafe-eval'` 이 없으면 `z.config({jitless: true})` 를 부르는 모듈을 다른 모듈보다 먼저 가져온다([공개 API](api.md)) |
| 화면 크기 | 화면은 받은 영역을 채운다. 부모에 높이를 준다                                                                                                                                                                                                                                              |
