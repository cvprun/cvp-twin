import type {ReactNode} from 'react';

import {HostContext} from '@/host/context';
import type {TwinHost} from '@/host/host';

export interface TwinHostProviderProps {
  /** 모듈 상수로 둔다. 렌더마다 바뀌면 훅 호출 순서가 보장되지 않는다. */
  host: TwinHost;
  children: ReactNode;
}

/** 뷰어 · 씬 편집기에 host 포트를 준다(docs/guides/host-port.md). */
export default function TwinHostProvider({host, children}: TwinHostProviderProps) {
  return <HostContext.Provider value={host}>{children}</HostContext.Provider>;
}
