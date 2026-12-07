import {createContext, useContext} from 'react';

import type {TwinHost} from '@/host/host';

export const HostContext = createContext<TwinHost | null>(null);

/** host 포트. `TwinHostProvider` 밖에서 부르면 던진다. */
export function useTwinHost(): TwinHost {
  const host = useContext(HostContext);
  if (!host) {
    throw new Error('디지털 트윈 화면은 TwinHostProvider 안에서 그린다.');
  }
  return host;
}
