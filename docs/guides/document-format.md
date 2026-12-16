# 문서 형식

씬은 **문서**(노드 목록) · **바인딩**(노드의 채널 ↔ 값) · **시나리오**(값을 시간에 따라 바꾸는 각본)로 이뤄진다. 셋
모두 JSON 이고, 모양은 `@cvprun/twin/core` 의 타입 · zod 스키마가 정한다. 형식은 twin.cvp.run 과 같다(앱의 서버가
보관한 것을 그대로 읽는다).

## 씬 문서 v2

```json
{
  "version": 2,
  "units": "meter",
  "nodes": [
    {
      "id": "node_1a2b3c4d",
      "name": "Conveyor 1",
      "position": [0, 0, 0],
      "rotation": [0, 90, 0],
      "scale": [1, 1, 1],
      "color": "#6366f1",
      "visible": true,
      "locked": false,
      "source": {
        "kind": "parametric",
        "builderId": "conveyor-belt",
        "params": {"length": 4}
      }
    }
  ]
}
```

| 필드       | 뜻                                                                     |
| ---------- | ---------------------------------------------------------------------- |
| `position` | 위치(meter). Y 가 위다                                                 |
| `rotation` | 회전(오일러, degree). 그릴 때 radian 으로 바꾼다                       |
| `scale`    | 크기 배율                                                              |
| `color`    | 표면 색(`#rrggbb`). 에셋 · 파라메트릭은 재질이 따로 있어 틴트로만 쓴다 |
| `visible`  | 거짓이면 그리지 않는다                                                 |
| `locked`   | 참이면 편집기에서 옮기지 못한다                                        |
| `source`   | 무엇으로 그리는가(아래 넷)                                             |

`parseTwinDocument` 는 모르는 필드를 버리고, 깨진 노드는 건너뛰며, 빠진 값은 기본값으로 채운다. 옛 형식(v1 의
`kind` · `params`)도 기본 도형 노드로 읽는다. `serializeTwinDocument` 가 저장할 꼴을 만든다. 새 씬의 첫 문서는 `serializeTwinDocument(defaultTwinNodes())` 다(하늘 ·
지면의 파라메트릭 노드 둘. 지우면 빈 씬이 된다).

`core` 의 `TwinDocument` 는 노드까지 본 이 꼴이다. 저장된 문서를 구조만 보는 쪽(서버)은 느슨한 꼴
`TwinDocumentJson`(`{version, units?, nodes: unknown[]}`)과 `twinDocumentSchema`(객체 · 버전 · `nodes` 배열만 보고
나머지 키는 그대로 둔다)를 쓴다. `TwinSceneDetail.document` 가 느슨한 꼴이고, 화면은 `parseTwinDocument` 로 노드를
고른다.

### 노드 원본 넷

| `kind`       | 필드                   | 그리는 법                                                                                                           |
| ------------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `primitive`  | `primitive` · `params` | 기본 도형(`box` · `plane` · `cylinder` · `sphere` · `cone`)                                                         |
| `parametric` | `builderId` · `params` | 파라메트릭 빌더(`PARAMETRIC_BUILDERS`)가 파라미터로 메시를 만든다. 빠진 파라미터는 빌더의 기본값이다                |
| `asset`      | `slug`                 | 에셋 카탈로그의 항목. 파라메트릭 항목이면 그 빌더로, GLB 가 있는 항목이면 host 가 준 주소(`assetModelUrl`)의 GLB 로 |
| `model`      | `modelId` · `key`      | host 가 올린 GLB. 주소는 host 의 `modelContentUrl({modelId, key})` 가 정한다. 없으면 자리 표시 상자로 그린다        |

`model` 의 `key` 는 twin.cvp.run 의 저장소 키다. 라이브러리는 뜻을 모르는 글자로 다루고 host 에 그대로 넘긴다.

## 바인딩

```json
{
  "id": "b-1",
  "nodeId": "node_1a2b3c4d",
  "slot": "speed",
  "kind": "value",
  "key": "conveyor-1.speed",
  "target": {
    "initial": 0,
    "input": {"kind": "number", "min": 0, "max": 2, "step": 0.1}
  },
  "rules": {"warnAbove": 1.5, "alarmAbove": 1.8, "unit": "m/s"}
}
```

| 종류           | `target`                                     | 뜻                                                                                                                                                                              |
| -------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `value`        | `{initial, input?, staleAfterSec?}` 와 `key` | 값 채널. `key` 로 값을 쓰고 읽는다. 아무도 쓰지 않았으면 `initial` 이다. 처음 값의 자료형이 채널의 자료형이다. 입력 형태는 숫자(최소 · 최대 · 간격) · 켜고 끄기 · 글자 · 고르기 |
| `screen_image` | `{imageId}`                                  | 화면 노드(디스플레이 패널 · 비디오 월 · 키오스크 · HMI 패널)에 거는 그림                                                                                                        |

- `slot` 은 노드가 값을 받는 자리다. 빌더가 아는 이름(`state` · `speed` · `rpm` · `position` · `travel` …)이 움직임을 낸다
- `rules` 는 값 → 표시 규칙이다(경고 · 알람 초과 · 미만, 게이지 최소 · 최대, 단위, 소수 자릿수). `parseDisplayRules` 가
  읽고 `evaluateBinding` 이 상태(`ok` · `warn` · `alarm` · `unknown`)를 낸다. 노드의 상태색은 그 노드 채널 가운데
  가장 나쁜 것이다(`worstStatus`)
- 한 씬에서 (노드, 채널) 쌍과 `key` 는 겹치지 않는다(`twinBindingsReplaceSchema`)

## 채널 값

값은 `key` → 값(수 · 참거짓 · 글자)이다. host 가 보관하고(`useValues`), 화면은 키마다의 값과 받은 시각
(`TwinValueReading`)을 받아 바인딩마다 그린다(끊김 판정은 `staleKeysAt`). 값을 주고받는 응답의 꼴은 host 의 것이다
([host 포트](host-port.md)의 "채널 값의 꼴"). 값 하나의 검사는
`twinChannelValueSchema` 다(글자는 `TWIN_VALUE_TEXT_MAX`, 256자까지). host 는 쓰기 요청의 스키마에 이것을 끼워 쓴다.

## 시나리오

```json
{
  "version": 1,
  "durationMs": 60000,
  "seed": 1,
  "initial": {"conveyor-1.speed": 0.5},
  "events": [
    {
      "kind": "ramp",
      "t": 5000,
      "key": "conveyor-1.speed",
      "from": 0.5,
      "to": 1.9,
      "durationMs": 10000
    },
    {
      "kind": "noise",
      "t": 20000,
      "key": "conveyor-1.speed",
      "center": 1,
      "amplitude": 0.2,
      "periodMs": 4000
    },
    {"kind": "set", "t": 50000, "key": "conveyor-1.state", "value": "stopped"}
  ]
}
```

`scenarioValuesAt(spec, t)` 가 시각 `t` 의 값을 계산한다. 같은 시각은 언제나 같은 값이라 되감아도 어긋나지 않는다.
`parseScenario` 는 깨진 사건을 버린다.

## 녹화 조각

녹화는 바뀐 값만 담은 표본(`{t, values}`)을 조각(JSON Lines)으로 나눠 둔다(`encodeSegment` · `decodeSegment`).
다시 보기는 조각을 이어(`buildTimeline`) 같은 시각의 값을 다시 그린다(`sampleAt`).

## 내보내기 파일

데모 앱이 내보내고 읽는 파일이다(`<이름>.twin.json`).

```json
{
  "format": "cvp-twin",
  "version": 1,
  "name": "Small line",
  "document": {"version": 2, "units": "meter", "nodes": []},
  "bindings": [],
  "channels": {},
  "scenarios": []
}
```

| 필드        | 뜻                                          |
| ----------- | ------------------------------------------- |
| `format`    | 언제나 `cvp-twin`                           |
| `version`   | 이 파일 형식의 버전. 모르는 버전은 거절한다 |
| `name`      | 씬 이름                                     |
| `document`  | 씬 문서 v2                                  |
| `bindings`  | 바인딩 목록                                 |
| `channels`  | 내보낼 때의 채널 값(`key` → 값)             |
| `scenarios` | 시나리오 목록(`{name, description, spec}`)  |

놓은 GLB · 화면 그림은 싣지 않는다. 데모의 모델 id 는 파일 내용의 SHA-256 앞부분이라, 같은 GLB 를 다시 놓으면
자리 표시로 남아 있던 노드가 저절로 채워진다.
