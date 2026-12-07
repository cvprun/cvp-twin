import type {ReactElement} from 'react';

import {render} from '@testing-library/react';

import TwinHostProvider from '@/host/HostProvider';
import type {TwinHost} from '@/host/host';

export {createFakeHost, fakeScene} from '@/host/fake-host';

/** `host` 를 준 채로 그린다. */
export function renderWithHost(ui: ReactElement, host: TwinHost) {
  return render(<TwinHostProvider host={host}>{ui}</TwinHostProvider>);
}
