/**
 * 계약 시험 — 스키마 열하나의 판정표(통과한 값 · 거절한 경로와 코드).
 *
 * 이 폴더의 스냅숏은 저장된 형식과 빌더의 정의에 대한 약속이다. 받아 쓰는 쪽의 저장소에 들어 있는 씬 문서 · 바인딩 ·
 * 각본이 다음 버전에서도 같은 뜻으로 읽히는지를 본다. 시험이 실패하면 스냅숏을 고치기 전에 그 변경이 저장된 자료를
 * 어긋나게 하는지부터 본다. 형식이나 빌더의 정의를 일부러 바꿀 때만 `./test run src/test/contract -u` 로 고치고, 바뀐
 * 줄을 `CHANGELOG.md` 에 적는다(docs/guides/document-format.md 의 "계약 시험").
 *
 * 공개 진입점(`@/core`)에서만 가져온다. 받아 쓰는 쪽이 보는 이름으로 본다.
 */
import {describe, expect, it} from 'vitest';
import type {ZodType} from 'zod';

import {
  DOOR,
  IMAGE_ID,
  MODE,
  SCREEN,
  SPEED,
  STORED_BINDINGS,
  TEMPERATURE,
} from '@/test/contract/fixtures/bindings';
import {EVERY_SOURCE_DOCUMENT} from '@/test/contract/fixtures/documents';
import {EVERY_EVENT_SCENARIO} from '@/test/contract/fixtures/scenarios';
import {
  EMPTY_SCENARIO,
  twinBindingInputSchema,
  twinBindingsReplaceSchema,
  twinChannelKeySchema,
  twinChannelValueSchema,
  twinDocumentSchema,
  twinScenarioCreateSchema,
  twinScenarioSpecSchema,
  twinScenarioUpdateSchema,
  twinScreenImageTargetSchema,
  twinValueInputSchema,
  twinValueTargetSchema,
  type TwinBinding,
} from '@/core';

/** 입력 하나의 판정. 통과하면 좁힌 값을, 실패하면 오류마다 `경로 · 코드 · 문구` 한 줄을 싣는다. */
function verdict(schema: ZodType, input: unknown) {
  const result = schema.safeParse(input);
  if (result.success) {
    return {pass: result.data};
  }
  return {
    fail: result.error.issues.map(
      issue => `${issue.path.join('.') || '(뿌리)'} · ${issue.code} · ${issue.message}`
    ),
  };
}

/** 이름표를 붙인 입력들의 판정표. */
function verdicts(schema: ZodType, cases: Readonly<Record<string, unknown>>) {
  return Object.fromEntries(
    Object.entries(cases).map(([label, input]) => [label, verdict(schema, input)])
  );
}

/** 저장된 바인딩에서 id 를 뗀 입력. 저장 요청이 보내는 꼴이다. */
function asInput<T extends TwinBinding>({id: _id, ...input}: T): Omit<T, 'id'> {
  return input;
}

const text = (length: number) => 'a'.repeat(length);

describe('twinDocumentSchema', () => {
  it('판정', () => {
    expect(
      verdicts(twinDocumentSchema, {
        '빈 문서': {version: 2, units: 'meter', nodes: []},
        '단위가 없는 v1': {version: 1, nodes: []},
        '모르는 키와 아무 노드': {
          version: 2,
          theme: 'dark',
          nodes: [1, 'x', null, {a: 1}],
        },
        'version 0': {version: 0, nodes: []},
        'version 소수': {version: 1.5, nodes: []},
        'version 글자': {version: '2', nodes: []},
        '모르는 단위': {version: 2, units: 'mm', nodes: []},
        'nodes 없음': {version: 2},
        'nodes 객체': {version: 2, nodes: {}},
        null: null,
        배열: [],
      })
    ).toMatchSnapshot();
  });

  it('저장된 문서를 그대로 통과시킨다', () => {
    expect(twinDocumentSchema.parse(EVERY_SOURCE_DOCUMENT)).toEqual(
      EVERY_SOURCE_DOCUMENT
    );
  });
});

describe('twinChannelValueSchema', () => {
  it('판정', () => {
    expect(
      verdicts(twinChannelValueSchema, {
        '0': 0,
        음수: -1.5,
        참: true,
        '빈 글자': '',
        '글자 256자': text(256),
        '글자 257자': text(257),
        NaN: Number.NaN,
        무한대: Number.POSITIVE_INFINITY,
        null: null,
        객체: {},
        배열: [1],
      })
    ).toMatchSnapshot();
  });
});

describe('twinChannelKeySchema', () => {
  it('판정', () => {
    expect(
      verdicts(twinChannelKeySchema, {
        '보통의 키': 'oven-1.temp',
        '한 글자': 'a',
        '숫자로 시작': '0.a',
        '128자': text(128),
        '129자': text(129),
        '빈 글자': '',
        대문자: 'Oven',
        '점으로 시작': '.oven',
        공백: 'oven 1',
        한글: '오븐',
        숫자: 5,
      })
    ).toMatchSnapshot();
  });
});

describe('twinValueInputSchema', () => {
  it('판정', () => {
    expect(
      verdicts(twinValueInputSchema, {
        수: {kind: 'number'},
        '수: 범위와 걸음': {kind: 'number', min: 0, max: 10, step: 0.5},
        '수: 걸음 0': {kind: 'number', step: 0},
        '수: 걸음 음수': {kind: 'number', step: -1},
        '수: 최소가 글자': {kind: 'number', min: '0'},
        토글: {kind: 'toggle'},
        '토글: 모르는 키를 버린다': {kind: 'toggle', extra: 1},
        글자: {kind: 'text'},
        고르기: {kind: 'select', options: ['a', 'b']},
        '고르기: 앞뒤 공백을 뗀다': {kind: 'select', options: ['  low  ', 'high']},
        '고르기: 빈 목록': {kind: 'select', options: []},
        '고르기: 빈 항목': {kind: 'select', options: ['a', '   ']},
        '고르기: 항목 65자': {kind: 'select', options: [text(65)]},
        '고르기: 33개': {
          kind: 'select',
          options: Array.from({length: 33}, (_, index) => `o${index}`),
        },
        '고르기: 목록 없음': {kind: 'select'},
        '모르는 종류': {kind: 'slider'},
        '종류 없음': {},
      })
    ).toMatchSnapshot();
  });
});

describe('twinValueTargetSchema', () => {
  it('판정', () => {
    expect(
      verdicts(twinValueTargetSchema, {
        '처음 값만(수)': {initial: 0},
        '처음 값만(글자)': {initial: 'auto'},
        '처음 값만(불리언)': {initial: false},
        '저장된 온도': TEMPERATURE.target,
        '저장된 문': DOOR.target,
        '저장된 모드': MODE.target,
        '저장된 속도': SPEED.target,
        '모르는 키를 버린다': {initial: 1, unit: 'm'},
        '토글에 수': {initial: 1, input: {kind: 'toggle'}},
        '수에 글자': {initial: '1', input: {kind: 'number'}},
        '글자에 수': {initial: 1, input: {kind: 'text'}},
        '고르기에 불리언': {initial: true, input: {kind: 'select', options: ['a']}},
        '최소가 최대보다 크다': {initial: 5, input: {kind: 'number', min: 9, max: 1}},
        '최소보다 작다': {initial: -1, input: {kind: 'number', min: 0}},
        '최대보다 크다': {initial: 11, input: {kind: 'number', max: 10}},
        '경계의 값': {initial: 10, input: {kind: 'number', min: 10, max: 10}},
        '목록에 없는 값': {initial: 'c', input: {kind: 'select', options: ['a', 'b']}},
        '끊김 기준 1초': {initial: 0, staleAfterSec: 1},
        '끊김 기준 하루': {initial: 0, staleAfterSec: 86400},
        '끊김 기준 0': {initial: 0, staleAfterSec: 0},
        '끊김 기준 하루 넘음': {initial: 0, staleAfterSec: 86401},
        '끊김 기준 소수': {initial: 0, staleAfterSec: 1.5},
        '처음 값 없음': {input: {kind: 'number'}},
        '처음 값 null': {initial: null},
        '빈 객체': {},
      })
    ).toMatchSnapshot();
  });
});

describe('twinScreenImageTargetSchema', () => {
  it('판정', () => {
    expect(
      verdicts(twinScreenImageTargetSchema, {
        UUID: {imageId: IMAGE_ID},
        '대문자 UUID': {imageId: IMAGE_ID.toUpperCase()},
        '모르는 키를 버린다': {imageId: IMAGE_ID, fit: 'cover'},
        'UUID 가 아니다': {imageId: 'image-1'},
        '빈 객체': {},
        '값의 target': {initial: 0},
      })
    ).toMatchSnapshot();
  });
});

describe('twinBindingInputSchema', () => {
  it('저장된 바인딩을 다시 보낼 수 있다', () => {
    expect(
      STORED_BINDINGS.map(binding => verdict(twinBindingInputSchema, asInput(binding)))
    ).toEqual(STORED_BINDINGS.map(binding => ({pass: asInput(binding)})));
  });

  it('판정', () => {
    const temperature = asInput(TEMPERATURE);
    const screen = asInput(SCREEN);

    expect(
      verdicts(twinBindingInputSchema, {
        'id 가 실린 값 바인딩': TEMPERATURE,
        'id 가 실린 이미지 바인딩': SCREEN,
        '규칙이 없으면 빈 규칙': {
          nodeId: 'n1',
          slot: 'temp',
          kind: 'value',
          key: 'n1.temp',
          target: {initial: 0},
        },
        '노드 id 와 슬롯의 공백을 뗀다': {
          ...temperature,
          nodeId: '  n1  ',
          slot: ' temp ',
        },
        '빈 노드 id': {...temperature, nodeId: '   '},
        '노드 id 65자': {...temperature, nodeId: text(65)},
        '슬롯 65자': {...temperature, slot: text(65)},
        '모르는 종류': {...temperature, kind: 'signal'},
        '종류 없음': {nodeId: 'n1', slot: 'temp', target: {initial: 0}},
        '키가 없는 값 바인딩': {...temperature, key: undefined},
        '키가 틀린 값 바인딩': {...temperature, key: 'Oven 1'},
        '키가 실린 이미지 바인딩': {...screen, key: 'panel.screen'},
        '값의 target 을 든 이미지 바인딩': {...screen, target: {initial: 0}},
        '처음 값이 형태와 다르다': {
          ...temperature,
          target: {initial: 'hot', input: {kind: 'number'}},
        },
        'target 이 너무 크다': {
          ...temperature,
          target: {
            initial: 'a0',
            input: {
              kind: 'select',
              options: Array.from({length: 32}, (_, index) =>
                `a${index}`.padEnd(64, 'x')
              ),
            },
          },
        },
        '규칙이 너무 크다': {...temperature, rules: {note: text(16384)}},
        '규칙이 배열이다': {...temperature, rules: [1, 2]},
        null: null,
      })
    ).toMatchSnapshot();
  });
});

describe('twinBindingsReplaceSchema', () => {
  it('저장된 바인딩 전체를 다시 보낼 수 있다', () => {
    const bindings = STORED_BINDINGS.map(asInput);

    expect(verdict(twinBindingsReplaceSchema, {bindings})).toEqual({pass: {bindings}});
  });

  it('판정', () => {
    const temperature = asInput(TEMPERATURE);
    const door = asInput(DOOR);

    expect(
      verdicts(twinBindingsReplaceSchema, {
        '빈 목록': {bindings: []},
        '같은 노드의 같은 슬롯': {
          bindings: [temperature, {...door, slot: temperature.slot}],
        },
        '같은 키': {bindings: [temperature, {...door, key: temperature.key}]},
        '슬롯과 키가 모두 같다': {bindings: [temperature, temperature]},
        '다른 노드의 같은 슬롯은 된다': {
          bindings: [temperature, {...temperature, nodeId: 'n2', key: 'oven-2.temp'}],
        },
        '한 줄이 틀렸다': {bindings: [temperature, {...door, nodeId: ''}]},
        '목록 없음': {},
        '목록이 객체': {bindings: {}},
      })
    ).toMatchSnapshot();
  });
});

describe('twinScenarioSpecSchema', () => {
  it('저장된 각본을 통과시킨다', () => {
    expect(twinScenarioSpecSchema.parse(EVERY_EVENT_SCENARIO)).toEqual(
      EVERY_EVENT_SCENARIO
    );
    expect(twinScenarioSpecSchema.parse(EMPTY_SCENARIO)).toEqual(EMPTY_SCENARIO);
  });

  it('판정', () => {
    const base = {version: 1, durationMs: 1000, seed: 1, initial: {}, events: []};
    const event = (fields: Record<string, unknown>) => ({...base, events: [fields]});

    expect(
      verdicts(twinScenarioSpecSchema, {
        '빈 각본': base,
        '모르는 키를 버린다': {...base, note: 'x'},
        'version 2': {...base, version: 2},
        '길이 음수': {...base, durationMs: -1},
        '씨앗 글자': {...base, seed: '1'},
        '처음 값: 수 · 불리언 · 글자 · null': {
          ...base,
          initial: {'n::a': 1, 'n::b': true, 'n::c': 'x', 'n::d': null},
        },
        '처음 값: 객체': {...base, initial: {'n::a': {x: 1}}},
        '처음 값: 키 131자': {...base, initial: {[text(131)]: 1}},
        '처음 값: 글자 257자': {...base, initial: {'n::a': text(257)}},
        'set: 통과': event({kind: 'set', t: 0, key: 'n::a', value: 'on'}),
        'set: 값 null': event({kind: 'set', t: 0, key: 'n::a', value: null}),
        'set: 시각 음수': event({kind: 'set', t: -1, key: 'n::a', value: 1}),
        'set: 빈 키': event({kind: 'set', t: 0, key: '', value: 1}),
        'ramp: 통과': event({
          kind: 'ramp',
          t: 0,
          key: 'n::a',
          from: 0,
          to: 9,
          durationMs: 1,
        }),
        'ramp: 길이 0': event({
          kind: 'ramp',
          t: 0,
          key: 'n::a',
          from: 0,
          to: 9,
          durationMs: 0,
        }),
        'ramp: from 없음': event({
          kind: 'ramp',
          t: 0,
          key: 'n::a',
          to: 9,
          durationMs: 1,
        }),
        'noise: 음수 진폭은 크기로 읽는다': event({
          kind: 'noise',
          t: 0,
          key: 'n::a',
          center: 1,
          amplitude: -2,
          periodMs: 500,
        }),
        'noise: 주기 0': event({
          kind: 'noise',
          t: 0,
          key: 'n::a',
          center: 1,
          amplitude: 2,
          periodMs: 0,
        }),
        '모르는 사건': event({kind: 'jump', t: 0, key: 'n::a'}),
        '사건 10,001개': {
          ...base,
          events: Array.from({length: 10_001}, () => ({
            kind: 'set',
            t: 0,
            key: 'n::a',
            value: 1,
          })),
        },
        '사건이 객체': {...base, events: {}},
        null: null,
      })
    ).toMatchSnapshot();
  });
});

describe('twinScenarioCreateSchema', () => {
  it('판정', () => {
    const spec = {version: 1, durationMs: 1000, seed: 1, initial: {}, events: []};

    expect(
      verdicts(twinScenarioCreateSchema, {
        '이름의 공백을 떼고 설명은 빈 글자로 채운다': {name: '  승온  ', spec},
        '설명의 공백을 뗀다': {name: '승온', description: '  30초 동안  ', spec},
        '이름 200자': {name: text(200), spec},
        '이름 201자': {name: text(201), spec},
        '빈 이름': {name: '', spec},
        '공백뿐인 이름': {name: '   ', spec},
        '설명 2000자': {name: 'a', description: text(2000), spec},
        '설명 2001자': {name: 'a', description: text(2001), spec},
        '각본 없음': {name: 'a'},
        '각본이 틀렸다': {name: 'a', spec: {...spec, version: 2}},
      })
    ).toMatchSnapshot();
  });
});

describe('twinScenarioUpdateSchema', () => {
  it('판정', () => {
    const spec = {version: 1, durationMs: 1000, seed: 1, initial: {}, events: []};

    expect(
      verdicts(twinScenarioUpdateSchema, {
        '빈 객체': {},
        이름만: {name: ' 냉각 '},
        설명만: {description: ''},
        각본만: {spec},
        '빈 이름': {name: ''},
        '각본이 틀렸다': {spec: {...spec, durationMs: -1}},
        '모르는 키를 버린다': {name: 'a', id: 'x'},
      })
    ).toMatchSnapshot();
  });
});
