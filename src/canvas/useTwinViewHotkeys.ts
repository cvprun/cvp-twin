import {useEffect, useRef} from 'react';

import type {PresetAxis} from '@/lib/twin/view-presets';

import {shouldIgnoreHotkey} from '@/editor/hooks/useTwinEditorHotkeys';

export interface TwinViewHotkeyHandlers {
  preset: (view: PresetAxis, opposite: boolean) => void;
  /** Numpad 5 — 전체 맞춤. */
  fit: () => void;
  /** Numpad 0 — 첫 카메라 또는 다음 카메라. */
  nextCamera: () => void;
  /** Esc — 카메라 뷰 해제. 활성 카메라가 없으면 아무 일도 하지 않아야 한다. */
  exitCamera: () => void;
  /** Ctrl+Alt+Numpad 0 — 현재 시점을 선택한 카메라에 맞추기. 에디터만 넘긴다. */
  alignCameraToView?: () => void;
}

const PRESET_BY_CODE: Record<string, PresetAxis> = {
  Numpad7: 'top',
  Numpad1: 'front',
  Numpad3: 'side',
};

/**
 * View 단축키 — Blender·점군 에디터와 같은 숫자 키패드 배치.
 *
 * `event.key` 가 아니라 `event.code` 를 본다. NumLock 이 꺼지면 같은 키가
 * `Home`·`End` 를 내지만 물리 키(`Numpad7`)는 그대로라, Blender 처럼 NumLock 과
 * 무관하게 동작한다. 숫자열(위쪽 1·3·7)은 매핑하지 않는다 — 앞으로 도구 전환 키로
 * 쓸 여지를 남기고, 키패드 없는 노트북은 메뉴로 간다.
 *
 * `window` 에 거는 이유는 편집 단축키와 같다 — 캔버스·씬 트리·인스펙터 어디에
 * 포커스가 있든 뷰 키는 같은 뷰를 움직여야 한다.
 */
export function useTwinViewHotkeys(
  enabled: boolean,
  handlers: TwinViewHotkeyHandlers
): void {
  // 최신 핸들러를 ref 로 든다 — 리스너는 한 번만 걸고, 페이지가 매 렌더 새 함수를
  // 넘겨도 다시 걸지 않는다.
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  });

  useEffect(() => {
    if (!enabled) {
      return;
    }

    function onKeyDown(event: KeyboardEvent) {
      if (shouldIgnoreHotkey(event.target)) {
        return;
      }
      const current = handlersRef.current;

      if (event.key === 'Escape') {
        if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
          return;
        }
        // preventDefault 하지 않는다 — 카메라 뷰가 아닐 때의 Esc 는 다른 것(다이얼로그
        // 닫기 등)의 몫이다. 핸들러가 활성 카메라 유무를 판단한다.
        current.exitCamera();
        return;
      }

      const code = event.code;
      if (!code.startsWith('Numpad')) {
        return;
      }

      if (code === 'Numpad0') {
        if (event.ctrlKey && event.altKey && !event.metaKey && !event.shiftKey) {
          if (!current.alignCameraToView) {
            return;
          }
          event.preventDefault();
          current.alignCameraToView();
          return;
        }
        if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
          return;
        }
        event.preventDefault();
        current.nextCamera();
        return;
      }

      // 나머지는 Shift(반대면)만 허용한다. Ctrl/Alt 조합은 브라우저·OS 몫이다.
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      if (code === 'Numpad5') {
        event.preventDefault();
        current.fit();
        return;
      }
      const preset = PRESET_BY_CODE[code];
      if (preset) {
        event.preventDefault();
        current.preset(preset, event.shiftKey);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}
