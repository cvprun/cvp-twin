import {describe, expect, it} from 'vitest';

import {
  TWIN_DEFAULT_LIMITS,
  byteLimitText,
  countLimitText,
  resolveTwinLimits,
} from '@/lib/twin/limits';

describe('resolveTwinLimits', () => {
  it('한도를 주지 않으면 기본값이다', () => {
    expect(resolveTwinLimits()).toEqual({
      modelMaxBytes: 200 * 1024 * 1024,
      screenImageMaxBytes: 10 * 1024 * 1024,
      screenImageMaxSide: 16384,
    });
    expect(resolveTwinLimits({})).toEqual(TWIN_DEFAULT_LIMITS);
  });

  it('일부만 주면 나머지는 기본값이다', () => {
    expect(resolveTwinLimits({modelMaxBytes: 1024})).toEqual({
      ...TWIN_DEFAULT_LIMITS,
      modelMaxBytes: 1024,
    });
    expect(
      resolveTwinLimits({screenImageMaxBytes: 2048, screenImageMaxSide: 512})
    ).toEqual({
      ...TWIN_DEFAULT_LIMITS,
      screenImageMaxBytes: 2048,
      screenImageMaxSide: 512,
    });
  });

  it('항목이 undefined 이면 그 항목만 기본값이다', () => {
    expect(
      resolveTwinLimits({modelMaxBytes: undefined, screenImageMaxSide: 512})
    ).toEqual({...TWIN_DEFAULT_LIMITS, screenImageMaxSide: 512});
  });

  // 한도는 host 가 서버의 값을 옮겨 적은 것이다. 쓸 수 없는 값을 조용히 기본값으로 바꾸면 서버가 거절할 크기를 화면이
  // 받아 올리고, 어느 쪽 설정이 틀렸는지 드러나지 않는다.
  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, '1024', null])(
    '쓸 수 없는 값(%s)은 그 항목의 이름을 적어 던진다',
    value => {
      for (const name of [
        'modelMaxBytes',
        'screenImageMaxBytes',
        'screenImageMaxSide',
      ]) {
        expect(() => resolveTwinLimits({[name]: value} as never)).toThrow(RangeError);
        expect(() => resolveTwinLimits({[name]: value} as never)).toThrow(
          `TwinHost.limits.${name} must be a finite positive number`
        );
      }
    }
  );

  it('기본값 객체를 돌려주지 않는다(받은 쪽이 고쳐도 기본값이 그대로다)', () => {
    expect(resolveTwinLimits()).not.toBe(TWIN_DEFAULT_LIMITS);
    expect(Object.isFrozen(TWIN_DEFAULT_LIMITS)).toBe(true);
  });
});

describe('byteLimitText', () => {
  it.each([
    [200 * 1024 * 1024, '200 MiB'],
    [10 * 1024 * 1024, '10 MiB'],
    [1.5 * 1024 * 1024, '1.5 MiB'],
    [1024 * 1024, '1 MiB'],
    [512 * 1024, '512 KiB'],
    [1024, '1 KiB'],
    [1536, '1.5 KiB'],
  ])('%d 바이트는 %s 다', (bytes, text) => {
    expect(byteLimitText(bytes)).toBe(text);
  });

  // 문구는 "이 크기까지 된다" 는 약속이다. 올림하면 문구의 값보다 작은 파일이 거절된다.
  it('소수는 한 자리까지 내림한다', () => {
    expect(byteLimitText(1.26 * 1024 * 1024)).toBe('1.2 MiB');
    expect(byteLimitText(5_000_000)).toBe('4.7 MiB');
    expect(byteLimitText(1023)).toBe('0.9 KiB');
  });

  it.each([5_000_000, 1.26 * 1024 * 1024, 1_000_000, 10_000, 1536, 1023])(
    '%d 바이트 한도의 문구에 적힌 크기의 파일은 한도 안이다',
    limit => {
      const [amount, unit] = byteLimitText(limit).split(' ');
      const bytes = Number(amount) * (unit === 'MiB' ? 1024 * 1024 : 1024);
      expect(bytes).toBeLessThanOrEqual(limit);
    }
  );
});

describe('countLimitText', () => {
  it.each([
    [3_000_000, 'ko', '300만'],
    [3_000_000, 'en', '3 million'],
    [500_000, 'ko', '50만'],
    [500_000, 'en', '500 thousand'],
  ])('%d 는 %s 에서 %s 다', (count, locale, text) => {
    expect(countLimitText(count, locale)).toBe(text);
  });

  // 문구는 "이 수까지 된다" 는 약속이라 올려 적지 않는다.
  it('짧게 적을 때 내림한다', () => {
    expect(countLimitText(1_299_999, 'en')).toBe('1.2 million');
    expect(countLimitText(1_299_999, 'ko')).toBe('129만');
  });
});
