import {describe, expect, it} from 'vitest';

import {isoDateTime} from '@/lib/datetime';

describe('isoDateTime', () => {
  it('시각 · 문자열 · 밀리초를 ISO 문자열로 적는다', () => {
    const at = Date.UTC(2026, 10, 17, 9, 0, 0);

    expect(isoDateTime(at)).toBe('2026-11-17T09:00:00.000Z');
    expect(isoDateTime(new Date(at))).toBe('2026-11-17T09:00:00.000Z');
    expect(isoDateTime('2026-11-17T18:00:00+09:00')).toBe('2026-11-17T09:00:00.000Z');
  });

  it('읽을 수 없으면 빈 문자열이다', () => {
    expect(isoDateTime('not a date')).toBe('');
    expect(isoDateTime(null)).toBe('');
    expect(isoDateTime(undefined)).toBe('');
  });
});
