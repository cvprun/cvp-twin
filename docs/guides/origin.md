# 이식 기준

라이브러리의 코드는 twin.cvp.run(비공개 앱)의 디지털 트윈에서 옮겼다. 기준 커밋 뒤에 앱에서 바뀐 것은 따라가지
않는다.

| 원본                          | 커밋      |
| ----------------------------- | --------- |
| twin.cvp.run                  | `a9f092f` |
| cvp-labeling-timeseries(뼈대) | `b22c100` |
| cvp-labeling-3d(three · CSP)  | `146f482` |

## 경로 대응

| twin.cvp.run                               | 이 저장소                 |
| ------------------------------------------ | ------------------------- |
| `src/shared/types/twin.ts` · `users.ts`    | `src/types/`              |
| `src/shared/schemas/twin.ts` · `common.ts` | `src/schemas/`            |
| `src/shared/twin-noise.ts`                 | `src/lib/twin-noise.ts`   |
| `src/react-app/lib/…`                      | `src/lib/…`               |
| `src/react-app/lib/utils.ts`(`cn`)         | `src/ui/cn.ts`            |
| `src/react-app/components/ui/…`            | `src/ui/…`                |
| `src/react-app/components/vision/…`        | `src/components/…`        |
| `src/react-app/components/twin/…`          | `src/components/…`        |
| `src/react-app/stores/…`                   | `src/store/…`             |
| `src/react-app/hooks/…`                    | `src/hooks/…`             |
| `src/react-app/i18n/locales/*/twin.json`   | `src/i18n/locales/*.json` |

가져오기는 모두 `@/…` 로 바꿨다(`@shared/…` · 상대 경로 포함).

## 옮기며 바꾼 것

- **내장 카탈로그**: `lib/twin/parametric/seed.ts` 에 `builtinTwinAsset` · `builtinTwinAssets` 를 더했다. 앱은
  같은 파일의 `renderParametricSeedSql` 로 카탈로그 표의 시드를 만들고, 서버가 없는 host 는 같은 값의 행을
  그대로 쓴다. 처음 부를 때 빌더마다 메시를 한 번 만들어 발자국을 재므로 상수가 아니라 함수다
- **시드의 출처 주소**(`source_url`)를 이 저장소의 주소로 바꿨다. 앱의 주소는 비공개 저장소를 가리킨다
- **`seed.test.ts`**: 생성한 SQL 을 앱의 커밋된 마이그레이션과 대조하던 건을 "SQL 과 내장 카탈로그가 같은 행을 낸다"
  로 바꿨다. 내장 카탈로그의 건(빌더마다 하나 · slug 가 겹치지 않음 · 한 번만 만듦)을 더했다
- **주소**: 라이브러리는 서버 경로를 만들지 않는다. `asset-loader` 의 `loadTwinAsset(url)` · `model-loader` 의
  `loadTwinModel(url)` 은 주소를 받고 주소로 캐시한다. `TwinCanvas` 의 `projectId` 를 주소 함수 둘
  (`assetModelUrl(slug)` · `modelContentUrl({modelId, key})`)로 바꿨다. 주소가 없거나 `null` 이면 그 노드는 자리
  표시로 남는다. 썸네일 세션(`createThumbnailSession`)도 `assetModelUrl` 을 받는다
- **모델 올리기**: `model-import` 에서 올리기(`importTwinModel` · 멀티파트)를 뗐다. 검사(`inspectGlb`)와 올릴 입력을
  만드는 `modelImportOf(file, inspection, name?)` 가 남는다. 올리기는 host 포트가 한다
- **화면 이미지**: `TwinScreenMedia` 에서 `projectId` 를 뺐다(`{imageId, url}`). 같은 이미지를 가르는 키는 이미지
  id 다
- **공개 타입이 three · WebXR 의 타입을 끌어오지 않게**: `ImmersiveHud` 를 `xr-panel` 로, `TwinScreenMedia` 를
  `screen-media` 로 옮겼다(원래 모듈은 다시 낸다). `TwinCanvas` 의 `xrSession` 은 구조 타입 `TwinXrSession` 이다.
  소비자는 `@types/three` · `@types/webxr` 없이 `@cvprun/twin` 의 타입을 읽는다
- **문구**: 네임스페이스는 `cvpTwin` 이다(`twinI18n`). 앱의 `twin.json` · 공용 문구에서 라이브러리가 쓰는 키만
  옮겼다. `lib/errors` 의 `apiErrorText`(서버 오류 코드의 문구)는 옮기지 않았다
- **`ui/button`**: `ButtonLink`(`react-router-dom`)를 지웠다
- **주석**: 비공개 앱의 로드맵 경로와 API 경로를 가리키던 주석을 지우거나 일반 설명으로 바꿨다
- **서버 훅 → host 포트**(`docs/guides/host-port.md`): 라이브러리의 훅은 `projectId` 를 받지 않고 포트를 읽는다.
  `useTwinLiveData(sceneId, bindings)`(값은 `useValues`) · `useTwinScreenMedia(bindings)`(주소는
  `screenImages.imageUrl`) · `useTwinRecorder(values)`(조각 올리기 · 닫기는 `recordings.putSegment` · `finalize`) ·
  `useTwinReplay(recording)`(조각 읽기는 `recordings.getSegment`). `TwinStatusOverlay` 의 시각 표시는 포트의
  `useFormatDateTime` 이다
- **값을 가른 자리**: `useTwinValues` · `useWriteTwinValues`(서버 호출 · 캐시 · 폴링 · 쓰기 묶기 · 낙관적 갱신)는
  host 의 것이라 옮기지 않았다. 포트의 `useValues` · `useWriteValues` 가 그 꼴(`offsetMs` 를 실은 스냅숏 ·
  `TwinValuesWriter`)을 그대로 받는다. 스냅숏 계산(`lib/twin/values.ts`)과 `useTwinLiveData` 는 라이브러리에 있다
- **녹화 조각**: `recording-client.ts` 의 `putSegment`(Worker 경로)는 포트로 넘기고, `loadTimeline(getSegment,
recordingId, segmentCount)` 만 남겼다. 없는 조각은 404 대신 `null` 이다
