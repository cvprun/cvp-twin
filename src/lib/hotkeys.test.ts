import {afterEach, describe, expect, it} from 'vitest';

import {shouldIgnoreHotkey} from '@/lib/hotkeys';

describe('shouldIgnoreHotkey', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('입력 · 글 칸 · 고르기 · 편집 가능한 요소에서 온 키는 거른다', () => {
    const input = document.createElement('input');
    const textarea = document.createElement('textarea');
    const select = document.createElement('select');
    const editable = document.createElement('div');
    editable.contentEditable = 'true';
    // jsdom 에는 isContentEditable 이 없다.
    Object.defineProperty(editable, 'isContentEditable', {value: true});

    for (const element of [input, textarea, select, editable]) {
      expect(shouldIgnoreHotkey(element)).toBe(true);
    }
  });

  it('입력에 포커스가 있으면 이벤트가 document 로 와도 거른다', () => {
    const input = document.createElement('input');
    document.body.append(input);
    input.focus();

    expect(shouldIgnoreHotkey(document)).toBe(true);
  });

  it('입력 밖의 키는 거르지 않는다', () => {
    const button = document.createElement('button');
    document.body.append(button);
    button.focus();

    // jsdom 에는 isContentEditable 이 없어 거짓 대신 undefined 가 나온다.
    expect(shouldIgnoreHotkey(button)).toBeFalsy();
    expect(shouldIgnoreHotkey(null)).toBeFalsy();
  });
});
