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
