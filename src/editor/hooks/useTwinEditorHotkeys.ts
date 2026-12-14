import {useEffect, useRef} from 'react';

import type {TwinEditor} from '@/editor/hooks/useTwinEditor';
import {shouldIgnoreHotkey} from '@/lib/hotkeys';

/** `useTwinEditorHotkeys` 의 처리기. */
export interface TwinEditorHotkeyOptions {
  /**
   * Esc. 그리기 같은 "진행 중인 조작" 을 끊는다. 돌려주는 값이 `true` 면 그
   * 키를 여기서 소비한 것으로 보고 더 넘기지 않는다 — 다이얼로그가 함께 닫히면
   * 사용자는 한 번의 Esc 로 두 가지를 잃는다.
   */
  onEscape?: () => boolean;
}

/**
 * 편집 세션의 단축키. 삭제 키는 고른 노드를 지우고, Esc 는 `onEscape`(그리기 끊기 등)에 넘긴다.
 *
 * 삭제 키는 캔버스든 씬 트리든 어디를 클릭해 골랐든 같은
 * 키가 먹어야 해서 window 에 건다 — 캔버스에만 걸면 트리에서 고른 뒤 누른 Delete 가
 * 아무 일도 하지 않는다.
 *
 * `Backspace` 도 함께 받는다. 맥 키보드에서 `delete` 라고 적힌 키가 보내는 것이
 * 그 값이라, 이걸 빼면 맥 사용자에게는 삭제 키가 없는 셈이 된다.
 *
 * 키는 `window` 에 걸리므로 한 페이지에 편집기를 여럿 그리면 하나만 `enabled` 로 켠다. 둘을 켜면 한 키가 두
 * 세션에 함께 적용된다.
 */
export function useTwinEditorHotkeys(
  editor: TwinEditor,
  enabled: boolean,
  handlers: TwinEditorHotkeyOptions = {}
): void {
  // 콜백이 매 렌더 새로 오더라도 리스너를 다시 붙이지 않는다. 붙였다 떼는 사이에
  // 눌린 키는 아무 데도 닿지 않는다. 갱신을 효과에 두는 이유는 렌더 중 ref 를
  // 만지면 안 되기 때문이다(React Compiler 가 막는다).
  const escapeRef = useRef(handlers.onEscape);
  useEffect(() => {
    escapeRef.current = handlers.onEscape;
  });

  useEffect(() => {
    if (!enabled) {
      return;
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        if (shouldIgnoreHotkey(event.target)) {
          return;
        }
        if (escapeRef.current?.()) {
          event.preventDefault();
        }
        return;
      }
      if (event.key !== 'Delete' && event.key !== 'Backspace') {
        return;
      }
      // 수정키가 얹힌 조합은 브라우저·OS 몫이다(맥의 Cmd+Delete 등).
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      if (shouldIgnoreHotkey(event.target)) {
        return;
      }
      if (editor.store.getState().selectedIds.length === 0) {
        return;
      }
      // 막지 않으면 Backspace 가 뒤로 가기로 새는 브라우저가 있다. 저장하지 않은
      // 배치를 들고 페이지를 떠나는 것이라 되돌릴 수 없다.
      event.preventDefault();
      editor.actions.removeSelected();
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editor, enabled]);
}
