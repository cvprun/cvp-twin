import {renderHook} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {createTwinEditor, type TwinEditor} from '@/editor/hooks/useTwinEditor';
import {useTwinEditorHotkeys} from '@/editor/hooks/useTwinEditorHotkeys';
import {createTwinNode} from '@/lib/twin/document';

let editor: TwinEditor;

function seed(): void {
  editor = createTwinEditor({
    nodes: [
      createTwinNode(
        {kind: 'parametric', builderId: 'conveyor-belt', params: {}},
        {
          id: 'n1',
        }
      ),
      createTwinNode(
        {kind: 'parametric', builderId: 'pallet-rack', params: {}},
        {
          id: 'n2',
        }
      ),
    ],
  });
}

function fireKey(init: KeyboardEventInit, target: EventTarget = window): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

function ids(): string[] {
  return editor.store.getState().nodes.map(node => node.id);
}

describe('useTwinEditorHotkeys', () => {
  beforeEach(() => {
    seed();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it.each(['Delete', 'Backspace'])('%s 가 선택된 노드를 지운다', key => {
    const {unmount} = renderHook(() => useTwinEditorHotkeys(editor, true));
    editor.actions.selectNode('n1');

    const event = fireKey({key});
    unmount();

    expect(ids()).toEqual(['n2']);
    expect(event.defaultPrevented).toBe(true);
  });

  it('다중 선택을 한 번에 지운다', () => {
    const {unmount} = renderHook(() => useTwinEditorHotkeys(editor, true));
    editor.actions.selectNode('n1');
    editor.actions.selectNode('n2', true);

    fireKey({key: 'Delete'});
    unmount();

    expect(ids()).toEqual([]);
  });

  /**
   * 이름 필드에서 Backspace 는 글자를 지우는 키다. 여기서 막지 못하면 이름을
   * 고치다가 설비가 통째로 사라진다 — 화면만 봐서는 원인도 알기 어렵다.
   */
  it('입력 중에는 무시한다', () => {
    const {unmount} = renderHook(() => useTwinEditorHotkeys(editor, true));
    editor.actions.selectNode('n1');
    const input = document.createElement('input');
    document.body.append(input);
    input.focus();

    const event = fireKey({key: 'Backspace'}, input);
    unmount();

    expect(ids()).toEqual(['n1', 'n2']);
    expect(event.defaultPrevented).toBe(false);
  });

  it('편집 권한이 없으면 키를 걸지 않는다', () => {
    const {unmount} = renderHook(() => useTwinEditorHotkeys(editor, false));
    editor.actions.selectNode('n1');

    fireKey({key: 'Delete'});
    unmount();

    expect(ids()).toEqual(['n1', 'n2']);
  });

  it('선택이 없으면 아무 일도 하지 않는다', () => {
    const {unmount} = renderHook(() => useTwinEditorHotkeys(editor, true));

    const event = fireKey({key: 'Delete'});
    unmount();

    expect(ids()).toEqual(['n1', 'n2']);
    // 막지 않아야 브라우저의 기본 동작(뒤로 가기 등)이 그대로 남는다.
    expect(event.defaultPrevented).toBe(false);
  });

  it('수정키가 얹힌 조합은 넘긴다', () => {
    const {unmount} = renderHook(() => useTwinEditorHotkeys(editor, true));
    editor.actions.selectNode('n1');

    fireKey({key: 'Backspace', metaKey: true});
    fireKey({key: 'Delete', ctrlKey: true});
    unmount();

    expect(ids()).toEqual(['n1', 'n2']);
  });

  it('언마운트하면 키가 풀린다', () => {
    const {unmount} = renderHook(() => useTwinEditorHotkeys(editor, true));
    editor.actions.selectNode('n1');
    unmount();

    fireKey({key: 'Delete'});

    expect(ids()).toEqual(['n1', 'n2']);
  });
});

describe('Esc', () => {
  beforeEach(seed);

  // 그리는 중이 아닐 때 Esc 를 삼키면 다이얼로그가 안 닫힌다 — 한 번의 Esc 로
  // 두 가지를 잃게 하지 않으려고 콜백이 소비 여부를 돌려준다.
  it('콜백이 true 를 주면 기본 동작을 막는다', () => {
    const onEscape = vi.fn(() => true);
    renderHook(() => useTwinEditorHotkeys(editor, true, {onEscape}));

    const event = fireKey({key: 'Escape'});

    expect(onEscape).toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(true);
  });

  it('콜백이 false 를 주면 그대로 흘려 보낸다', () => {
    renderHook(() => useTwinEditorHotkeys(editor, true, {onEscape: () => false}));

    expect(fireKey({key: 'Escape'}).defaultPrevented).toBe(false);
  });

  // 이름 필드에서 Esc 는 입력을 되돌리는 키다.
  it('입력 위젯에서는 무시한다', () => {
    const onEscape = vi.fn(() => true);
    renderHook(() => useTwinEditorHotkeys(editor, true, {onEscape}));

    const input = document.createElement('input');
    document.body.appendChild(input);
    fireKey({key: 'Escape'}, input);
    input.remove();

    expect(onEscape).not.toHaveBeenCalled();
  });

  it('Esc 는 노드를 지우지 않는다', () => {
    renderHook(() => useTwinEditorHotkeys(editor, true, {onEscape: () => true}));
    editor.actions.selectNode('n1');

    fireKey({key: 'Escape'});

    expect(ids()).toEqual(['n1', 'n2']);
  });
});

describe('여러 세션', () => {
  // 키는 window 에 걸린다. 켠 세션만 지워야 한 페이지의 다른 편집기가 함께 잃지 않는다.
  it('켠 세션의 선택만 지운다', () => {
    seed();
    const other = createTwinEditor({nodes: editor.store.getState().nodes});
    renderHook(() => {
      useTwinEditorHotkeys(editor, true);
      useTwinEditorHotkeys(other, false);
    });
    editor.actions.selectNode('n1');
    other.actions.selectNode('n1');

    fireKey({key: 'Delete'});

    expect(ids()).toEqual(['n2']);
    expect(other.store.getState().nodes.map(node => node.id)).toEqual(['n1', 'n2']);
  });
});
