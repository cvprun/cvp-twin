import type {ReactNode} from 'react';

import {HostContext} from '@/host/context';
import type {TwinHost} from '@/host/host';

export interface TwinHostProviderProps {
  /**
   * 마운트되어 있는 동안 같은 객체여야 한다. 모듈 상수로 두거나, 범위(프로젝트 등)마다 만들어 `useMemo` 로 들고 범위가
   * 바뀌면 `key` 로 다시 마운트한다(docs/guides/host-port.md 의 "host 의 수명과 범위").
   */
  host: TwinHost;
  children: ReactNode;
}

/** 뷰어 · 씬 편집기에 host 포트를 준다(docs/guides/host-port.md). */
export default function TwinHostProvider({host, children}: TwinHostProviderProps) {
  return <HostContext.Provider value={host}>{children}</HostContext.Provider>;
}
