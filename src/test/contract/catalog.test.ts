/**
 * 계약 시험 — 빌더의 순서 · 이름 키 · 분류 · 태그 · 매개변수 · 채널 · 기본값과 매개변수 보정.
 *
 * 이 폴더의 스냅숏은 저장된 형식과 빌더의 정의에 대한 약속이다. 받아 쓰는 쪽의 저장소에 들어 있는 씬 문서 · 바인딩 ·
 * 각본이 다음 버전에서도 같은 뜻으로 읽히는지를 본다. 시험이 실패하면 스냅숏을 고치기 전에 그 변경이 저장된 자료를
 * 어긋나게 하는지부터 본다. 형식이나 빌더의 정의를 일부러 바꿀 때만 `./test run src/test/contract -u` 로 고치고, 바뀐
 * 줄을 `CHANGELOG.md` 에 적는다(docs/guides/document-format.md 의 "계약 시험").
 *
 * 공개 진입점(`@/core`)에서만 가져온다. 받아 쓰는 쪽이 보는 이름으로 본다.
 */
import {describe, expect, it} from 'vitest';

import {stableJson} from '@/test/contract/stable';
import {
  PARAMETRIC_BUILDERS,
  buildParametric,
  defaultParams,
  getParametricBuilder,
  resolveParams,
  type ParamValues,
  type ParametricBuilder,
} from '@/core';

/** 빌더의 정의에서 값만 꺼낸다(함수는 싣지 않는다). 매개변수는 한 줄씩 키를 정렬해 적는다. */
function describeBuilder(builder: ParametricBuilder) {
  return {
    id: builder.id,
    nameKey: builder.nameKey,
    category: builder.category,
    tags: builder.tags.join(' '),
    anim: (builder.anim ?? []).map(channel =>
      [channel.name, channel.kind, channel.quantum]
        .filter(part => part !== undefined)
        .join(':')
    ),
    migrates: builder.migrateParams !== undefined,
    // 속성 칸이 이 순서로 그려진다.
    paramOrder: Object.keys(builder.params).join(' '),
    params: Object.fromEntries(
      Object.entries(builder.params).map(([key, def]) => [key, stableJson(def)])
    ),
    defaults: stableJson(defaultParams(builder)),
  };
}

/** 모든 칸이 범위를 벗어난 입력. 수는 한쪽 끝 너머, 불리언과 고르기는 다른 자료형 · 없는 값이다. */
function outOfRange(builder: ParametricBuilder, side: 'low' | 'high'): ParamValues {
  const values: ParamValues = {__unknown: 1};
  for (const [key, def] of Object.entries(builder.params)) {
    if (def.kind === 'number' || def.kind === 'integer') {
      values[key] = side === 'low' ? -1e9 : 1e9;
    } else if (def.kind === 'boolean') {
      values[key] = 'yes';
    } else {
      values[key] = '__none__';
    }
  }
  return values;
}

/** 모든 수가 범위 안쪽의 어중간한 값인 입력. 정수 칸은 반올림된다. */
function inRange(builder: ParametricBuilder): ParamValues {
  const values: ParamValues = {};
  for (const [key, def] of Object.entries(builder.params)) {
    if (def.kind === 'number' || def.kind === 'integer') {
      values[key] = def.min + (def.max - def.min) * 0.37;
    } else if (def.kind === 'boolean') {
      values[key] = !def.default;
    } else {
      values[key] = def.options[def.options.length - 1];
    }
  }
  return values;
}

describe('파라메트릭 카탈로그', () => {
  it('빌더는 113종이고 id 가 겹치지 않는다', () => {
    expect(PARAMETRIC_BUILDERS).toHaveLength(113);
    expect(new Set(PARAMETRIC_BUILDERS.map(builder => builder.id)).size).toBe(113);
  });

  it('빌더의 순서 · 이름 키 · 분류 · 태그 · 매개변수 · 채널 · 기본값', () => {
    expect(PARAMETRIC_BUILDERS.map(describeBuilder)).toMatchSnapshot();
  });

  it('id 로 빌더를 찾는다', () => {
    for (const builder of PARAMETRIC_BUILDERS) {
      expect(getParametricBuilder(builder.id)).toBe(builder);
    }
    expect(getParametricBuilder('no-such-builder')).toBeUndefined();
    expect(getParametricBuilder('')).toBeUndefined();
  });

  it('모르는 빌더는 만들지 않는다', () => {
    expect(buildParametric('no-such-builder', {})).toBeNull();
  });
});

describe('매개변수 보정', () => {
  it('값이 없으면 기본값이다', () => {
    for (const builder of PARAMETRIC_BUILDERS) {
      expect(resolveParams(builder, undefined)).toEqual(defaultParams(builder));
      expect(resolveParams(builder, {})).toEqual(defaultParams(builder));
    }
  });

  it('범위 밖의 수를 끝값으로 자르고, 자료형이 다른 값과 모르는 키를 버린다', () => {
    expect(
      Object.fromEntries(
        PARAMETRIC_BUILDERS.map(builder => [
          builder.id,
          {
            low: stableJson(resolveParams(builder, outOfRange(builder, 'low'))),
            high: stableJson(resolveParams(builder, outOfRange(builder, 'high'))),
          },
        ])
      )
    ).toMatchSnapshot();
  });

  it('범위 안의 값을 그대로 두고 정수 칸만 반올림한다', () => {
    expect(
      Object.fromEntries(
        PARAMETRIC_BUILDERS.map(builder => [
          builder.id,
          stableJson(resolveParams(builder, inRange(builder))),
        ])
      )
    ).toMatchSnapshot();
  });

  it('수가 아닌 수(NaN · 무한대 · 글자)는 기본값이다', () => {
    const builder = getParametricBuilder('conveyor-belt');
    if (!builder) {
      throw new Error('conveyor-belt 빌더가 없다.');
    }
    const broken: ParamValues = {};
    for (const key of Object.keys(builder.params)) {
      broken[key] = Number.NaN;
    }

    expect(resolveParams(builder, broken)).toEqual(defaultParams(builder));
    expect(
      resolveParams(builder, {length: Number.POSITIVE_INFINITY, width: '0.8'})
    ).toEqual(defaultParams(builder));
  });

  // 옛 씬 문서의 매개변수 이름을 지금 이름으로 옮긴다. 저장된 씬이 같은 모습으로 열려야 한다.
  it('옛 이름의 매개변수를 지금 이름으로 옮긴다', () => {
    const resolve = (id: string, values: ParamValues) => {
      const builder = getParametricBuilder(id);
      return builder ? stableJson(resolveParams(builder, values)) : null;
    };

    expect({
      'robot-arm · gripper 참': resolve('robot-arm', {gripper: true}),
      'robot-arm · gripper 거짓': resolve('robot-arm', {gripper: false}),
      'robot-arm · tool 이 이긴다': resolve('robot-arm', {gripper: true, tool: 'none'}),
      'gantry-crane · hookDrop': resolve('gantry-crane', {hookDrop: 0.8}),
      'gantry-crane · hoist 가 이긴다': resolve('gantry-crane', {
        hookDrop: 0.8,
        hoist: 0.1,
      }),
      'press-machine · strokeOpen': resolve('press-machine', {strokeOpen: 0.25}),
      'press-machine · stroke 가 이긴다': resolve('press-machine', {
        strokeOpen: 0.25,
        stroke: 0.9,
      }),
    }).toMatchSnapshot();
  });

  it('이관이 있는 빌더는 셋이다', () => {
    expect(
      PARAMETRIC_BUILDERS.filter(builder => builder.migrateParams)
        .map(builder => builder.id)
        .sort()
    ).toEqual(['gantry-crane', 'press-machine', 'robot-arm']);
  });
});
