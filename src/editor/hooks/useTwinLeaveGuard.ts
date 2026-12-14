import {useEffect, useLayoutEffect, useRef, useState} from 'react';

export interface TwinLeaveGuardOptions {
  /** 저장하지 않은 변경이 있다. */
  dirty: boolean;
  /** 바뀜 상태가 바뀔 때(처음 그릴 때 포함). 떠나기 확인 등 host 의 일에 쓴다. */
  onDirtyChange?: (dirty: boolean) => void;
}

export interface TwinLeaveGuard {
  /** 떠난다. 저장하지 않은 변경이 있으면 곧바로 가지 않고 확인을 기다린다(`pending`). */
  leave: (go: () => void) => void;
  /** 확인을 기다린다 — 떠나기 확인 창을 연다. */
  pending: boolean;
  /** 기다리던 떠나기를 한다. */
  confirm: () => void;
  /** 기다리던 떠나기를 버린다. */
  cancel: () => void;
}

/**
 * 저장하지 않은 변경을 들고 떠나는 것을 막는다. 편집기 안의 단추(나가기 · 뷰어)는 `leave` 로 묻고, 탭 닫기 ·
 * 새로고침은 `beforeunload` 로 막는다. host 의 화면 이동(라우터)은 `onDirtyChange` 로 받은 상태로 host 가 막는다.
 */
export function useTwinLeaveGuard({
  dirty,
  onDirtyChange,
}: TwinLeaveGuardOptions): TwinLeaveGuard {
  const [pending, setPending] = useState<{go: () => void} | null>(null);

  // 바뀜 상태를 host 에 알린다. 처리기가 렌더마다 새 함수여도 다시 알리지 않는다.
  const onDirtyChangeRef = useRef(onDirtyChange);
  useLayoutEffect(() => {
    onDirtyChangeRef.current = onDirtyChange;
  });
  useEffect(() => {
    onDirtyChangeRef.current?.(dirty);
  }, [dirty]);

  // 저장하지 않은 배치를 들고 탭을 닫는 것은 되돌릴 수 없다.
  useEffect(() => {
    if (!dirty) {
      return;
    }
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  return {
    leave: go => {
      if (dirty) {
        setPending({go});
        return;
      }
      go();
    },
    pending: pending !== null,
    confirm: () => {
      setPending(null);
      pending?.go();
    },
    cancel: () => setPending(null),
  };
}
