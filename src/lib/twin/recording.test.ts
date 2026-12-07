import {describe, expect, it} from 'vitest';

import {
  buildTimeline,
  decodeSegment,
  diffValues,
  encodeSegment,
  sampleAt,
  segmentKey,
  timelineKeys,
} from '@/lib/twin/recording';

describe('diffValues', () => {
  // 태그 50개를 초당 한 번 통째로 적으면 대부분이 직전과 같은 값의 반복이고,
  // 한 시간이 수십 MB 가 된다.
  it('달라진 값만 남긴다', () => {
    expect(diffValues({a: 1, b: 2}, {a: 1, b: 3})).toEqual({b: 3});
  });

  it('새로 생긴 키도 남긴다', () => {
    expect(diffValues({a: 1}, {a: 1, c: 5})).toEqual({c: 5});
  });

  it('바뀐 것이 없으면 빈 객체다', () => {
    expect(diffValues({a: 1}, {a: 1})).toEqual({});
  });

  it('null 로 바뀐 것도 변화다', () => {
    expect(diffValues({a: 1}, {a: null})).toEqual({a: null});
  });
});

describe('세그먼트 인코딩', () => {
  it('왕복해도 같다', () => {
    const samples = [
      {t: 0, v: {'n1::speed': 1}},
      {t: 500, v: {'n1::speed': 2}},
    ];

    expect(decodeSegment(encodeSegment(samples))).toEqual(samples);
  });

  it('빈 세그먼트는 빈 문자열이다', () => {
    expect(encodeSegment([])).toBe('');
    expect(decodeSegment('')).toEqual([]);
  });

  // 기록은 프로세스가 죽는 순간 잘린다. 마지막 줄이 반쯤 쓰인 채 남는 것이
  // 정상이고, 그 한 줄 때문에 한 시간을 못 여는 것이 손해다.
  it('반쯤 쓰인 마지막 줄을 버리고 나머지를 읽는다', () => {
    const text = '{"t":0,"v":{"a":1}}\n{"t":100,"v":{"a":';

    expect(decodeSegment(text)).toEqual([{t: 0, v: {a: 1}}]);
  });

  it('모양이 어긋난 줄도 버린다', () => {
    const text = '{"t":"zero","v":{}}\n{"v":{}}\n{"t":10,"v":{"a":1}}\n';

    expect(decodeSegment(text)).toEqual([{t: 10, v: {a: 1}}]);
  });
});

describe('buildTimeline', () => {
  it('세그먼트를 시간순으로 잇는다', () => {
    const timeline = buildTimeline([[{t: 200, v: {a: 2}}], [{t: 0, v: {a: 1}}]]);

    expect(timeline.samples.map(sample => sample.t)).toEqual([0, 200]);
    expect(timeline.durationMs).toBe(200);
  });

  it('빈 기록은 길이가 0 이다', () => {
    expect(buildTimeline([])).toEqual({samples: [], durationMs: 0});
  });
});

describe('sampleAt', () => {
  const timeline = buildTimeline([
    [
      {t: 0, v: {a: 1, b: 'x'}},
      {t: 100, v: {a: 2}},
      {t: 200, v: {b: 'y'}},
      {t: 300, v: {a: 3}},
    ],
  ]);

  it('델타를 접어 그 시점의 전체 값을 만든다', () => {
    expect(sampleAt(timeline, 250).values).toEqual({a: 2, b: 'y'});
  });

  it('시작 전에는 아무 값도 없다', () => {
    expect(sampleAt(timeline, -1).values).toEqual({});
  });

  it('끝을 넘으면 마지막 값이다', () => {
    expect(sampleAt(timeline, 99999).values).toEqual({a: 3, b: 'y'});
  });

  // 매번 처음부터 접으면 긴 기록에서 슬라이더 반응이 둔해진다.
  it('앞으로 움직일 때는 직전 결과에서 이어 접는다', () => {
    const first = sampleAt(timeline, 100);
    const second = sampleAt(timeline, 250, first);

    expect(second.values).toEqual({a: 2, b: 'y'});
    expect(second.index).toBe(2);
  });

  // 뒤로 스크럽할 때 이어 접으면 이미 지나간 값이 남아 화면이 과거를 잘못 그린다.
  it('뒤로 움직이면 처음부터 다시 접는다', () => {
    const late = sampleAt(timeline, 300);
    const early = sampleAt(timeline, 50, late);

    expect(early.values).toEqual({a: 1, b: 'x'});
  });

  it('이어 접어도 직전 결과를 훼손하지 않는다', () => {
    const first = sampleAt(timeline, 100);
    const snapshot = {...first.values};
    sampleAt(timeline, 300, first);

    expect(first.values).toEqual(snapshot);
  });
});

describe('보조', () => {
  it('세그먼트 키는 인덱스 순으로 정렬된다', () => {
    expect([segmentKey('p', 10), segmentKey('p', 2)].sort()).toEqual([
      'p/000002.jsonl',
      'p/000010.jsonl',
    ]);
  });

  it('타임라인에 담긴 값 키를 모은다', () => {
    const timeline = buildTimeline([
      [
        {t: 0, v: {b: 1}},
        {t: 1, v: {a: 2}},
      ],
    ]);

    expect(timelineKeys(timeline)).toEqual(['a', 'b']);
  });
});
