import {describe, expect, it} from 'vitest';

import {TWIN_DEFAULT_LIMITS, byteLimitText, resolveTwinLimits} from '@/lib/twin/limits';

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

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    '쓸 수 없는 값(%s)은 기본값으로 바꾼다',
    value => {
      expect(
        resolveTwinLimits({
          modelMaxBytes: value,
          screenImageMaxBytes: value,
          screenImageMaxSide: value,
        })
      ).toEqual(TWIN_DEFAULT_LIMITS);
    }
  );

  it('수가 아닌 값도 기본값으로 바꾼다', () => {
    expect(
      resolveTwinLimits({modelMaxBytes: '1024' as unknown as number}).modelMaxBytes
    ).toBe(TWIN_DEFAULT_LIMITS.modelMaxBytes);
  });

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

  it('소수는 한 자리까지다', () => {
    expect(byteLimitText(1.26 * 1024 * 1024)).toBe('1.3 MiB');
  });
});
