import {describe, expect, it} from 'vitest';

import {errorMessage, isAbortError} from '@/lib/errors';

describe('errorMessage', () => {
  it('Error 는 메시지를, 글자는 그 글자를 앞뒤 공백 없이 준다', () => {
    expect(errorMessage(new Error('  disk full  '))).toBe('disk full');
    expect(errorMessage('offline')).toBe('offline');
  });

  // 서버의 JSON 오류 본문은 Error 가 아니라 객체다. `String(error)` 는 `[object Object]` 를 남긴다.
  it('객체는 message → error → details → hint 의 차례로 글자를 찾는다', () => {
    expect(errorMessage({message: 'bad request', error: 'x'})).toBe('bad request');
    expect(errorMessage({error: 'invalid_token'})).toBe('invalid_token');
    expect(errorMessage({message: '  ', details: 'row locked'})).toBe('row locked');
    expect(errorMessage({hint: 'retry later'})).toBe('retry later');
    expect(errorMessage({message: 3, error: 'scene_conflict'})).toBe('scene_conflict');
  });

  it('건질 글자가 없으면 대신할 문구를 준다', () => {
    expect(errorMessage(new Error())).toBe('Unknown error');
    expect(errorMessage({})).toBe('Unknown error');
    expect(errorMessage('   ')).toBe('Unknown error');
    expect(errorMessage(null, '알 수 없는 오류')).toBe('알 수 없는 오류');
    expect(errorMessage(undefined)).toBe('Unknown error');
  });

  it('수 · 참거짓처럼 글자로 바꿔도 뜻이 남는 값은 글자로 준다', () => {
    expect(errorMessage(404)).toBe('404');
    expect(errorMessage(false)).toBe('false');
  });
});

describe('isAbortError', () => {
  it('취소 · 시간 초과로 끝난 실패만 참이다', () => {
    expect(isAbortError(new DOMException('aborted', 'AbortError'))).toBe(true);
    expect(isAbortError(new DOMException('timeout', 'TimeoutError'))).toBe(true);
    expect(isAbortError({name: 'AbortError'})).toBe(true);
    expect(isAbortError(new Error('aborted'))).toBe(false);
    expect(isAbortError('AbortError')).toBe(false);
    expect(isAbortError(null)).toBe(false);
  });
});
