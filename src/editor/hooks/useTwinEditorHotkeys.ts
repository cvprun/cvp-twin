import {useEffect, useRef} from 'react';

import {useTwinEditorStore} from '@/editor/state/store';

/**
 * 입력 위젯에 포커스가 있는가.
 *
 * 노드 이름·좌표 필드에서 Backspace 는 **글자를 지우는 키**다. 여기서 걸러 내지
 * 않으면 이름을 고치다가 설비가 통째로 사라진다.
 */
function isEditable(element: Element | null): boolean {
  if (!(element instanceof HTMLElement)) {
    return false;
  }
  const tag = element.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    element.isContentEditable
  );
}

/** 입력 위젯이 키를 먹어야 하는 상황인가. 트윈 단축키 훅들이 같은 판정을 쓴다. */
export function shouldIgnoreHotkey(target: EventTarget | null): boolean {
  if (target instanceof HTMLElement && isEditable(target)) {
    return true;
  }
  // 포커스가 입력에 있는데 이벤트는 document 로 오는 경우(IME 조합 중 등)가 있다.
  return isEditable(document.activeElement);
}

/**
 * 트윈 씬 에디터 단축키.
 *
 * 지금 거는 것은 **삭제 키 하나**다. 캔버스든 씬 트리든 어디를 클릭해 골랐든 같은
 * 키가 먹어야 해서 window 에 건다 — 캔버스에만 걸면 트리에서 고른 뒤 누른 Delete 가
 * 아무 일도 하지 않는다.
 *
 * `Backspace` 도 함께 받는다. 맥 키보드에서 `delete` 라고 적힌 키가 보내는 것이
 * 그 값이라, 이걸 빼면 맥 사용자에게는 삭제 키가 없는 셈이 된다.
 */
export interface TwinEditorHotkeyOptions {
  /**
   * Esc. 그리기 같은 "진행 중인 조작" 을 끊는다. 돌려주는 값이 `true` 면 그
   * 키를 여기서 소비한 것으로 보고 더 넘기지 않는다 — 다이얼로그가 함께 닫히면
   * 사용자는 한 번의 Esc 로 두 가지를 잃는다.
   */
  onEscape?: () => boolean;
}

export function useTwinEditorHotkeys(
  enabled: boolean,
  options: TwinEditorHotkeyOptions = {}
): void {
  // 콜백이 매 렌더 새로 오더라도 리스너를 다시 붙이지 않는다. 붙였다 떼는 사이에
  // 눌린 키는 아무 데도 닿지 않는다. 갱신을 효과에 두는 이유는 렌더 중 ref 를
  // 만지면 안 되기 때문이다(React Compiler 가 막는다).
  const escapeRef = useRef(options.onEscape);
  useEffect(() => {
    escapeRef.current = options.onEscape;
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
      const store = useTwinEditorStore.getState();
      if (store.selectedIds.length === 0) {
        return;
      }
      // 막지 않으면 Backspace 가 뒤로 가기로 새는 브라우저가 있다. 저장하지 않은
      // 배치를 들고 페이지를 떠나는 것이라 되돌릴 수 없다.
      event.preventDefault();
      store.removeSelected();
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}
