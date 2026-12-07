import {useMemo} from 'react';

import type {HostMutation} from '@cvprun/twin';

/**
 * 메모리에서 바로 끝나는 변경을 host 포트의 `HostMutation` 꼴로 감싼다. 기다릴 것이 없어 `isPending` 은 늘
 * 거짓이다. `fn` 이 던지거나 거절하면 `mutateAsync` 가 거절된다(`mutate` 는 결과를 돌려주지 않으므로 삼킨다).
 */
export function useMemoryMutation<V, R>(
  fn: (vars: V) => R | Promise<R>
): HostMutation<V, R> {
  return useMemo(
    () => ({
      mutate(vars: V) {
        // 실패는 `mutateAsync` 로 본다.
        void Promise.resolve()
          .then(() => fn(vars))
          .catch(() => {});
      },
      mutateAsync: async (vars: V): Promise<R> => fn(vars),
      isPending: false,
    }),
    [fn]
  );
}
