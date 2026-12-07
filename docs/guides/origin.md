# 이식 기준

라이브러리의 코드는 twin.cvp.run(비공개 앱)의 디지털 트윈에서 옮겼다. 기준 커밋 뒤에 앱에서 바뀐 것은 따라가지
않는다.

| 원본                          | 커밋      |
| ----------------------------- | --------- |
| twin.cvp.run                  | `a9f092f` |
| cvp-labeling-timeseries(뼈대) | `b22c100` |
| cvp-labeling-3d(three · CSP)  | `146f482` |

## 경로 대응

| twin.cvp.run                               | 이 저장소               |
| ------------------------------------------ | ----------------------- |
| `src/shared/types/twin.ts` · `users.ts`    | `src/types/`            |
| `src/shared/schemas/twin.ts` · `common.ts` | `src/schemas/`          |
| `src/shared/twin-noise.ts`                 | `src/lib/twin-noise.ts` |
| `src/react-app/lib/…`                      | `src/lib/…`             |

가져오기는 모두 `@/…` 로 바꿨다(`@shared/…` · 상대 경로 포함).

## 옮기며 바꾼 것

- **내장 카탈로그**: `lib/twin/parametric/seed.ts` 에 `builtinTwinAsset` · `builtinTwinAssets` 를 더했다. 앱은
  같은 파일의 `renderParametricSeedSql` 로 카탈로그 표의 시드를 만들고, 서버가 없는 host 는 같은 값의 행을
  그대로 쓴다. 처음 부를 때 빌더마다 메시를 한 번 만들어 발자국을 재므로 상수가 아니라 함수다
- **시드의 출처 주소**(`source_url`)를 이 저장소의 주소로 바꿨다. 앱의 주소는 비공개 저장소를 가리킨다
- **`seed.test.ts`**: 생성한 SQL 을 앱의 커밋된 마이그레이션과 대조하던 건을 "SQL 과 내장 카탈로그가 같은 행을 낸다"
  로 바꿨다. 내장 카탈로그의 건(빌더마다 하나 · slug 가 겹치지 않음 · 한 번만 만듦)을 더했다
