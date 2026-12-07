import type {ComponentType} from 'react';

import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost} from '@/host/fake-host';
import type {TwinHost} from '@/host/host';

/**
 * 스토리를 host 안에서 그리는 데코레이터. 포트를 읽는 부품(시각 표시 · 화면 그림 주소 등)은 Provider 밖에서
 * 던진다. `.storybook/` 은 데모처럼 공개 진입점만 가져오므로 기본 host 를 그곳에 두지 않고 스토리가 단다.
 */
export function withHost(host: TwinHost = createFakeHost()) {
  return function HostDecorator(Story: ComponentType) {
    return (
      <TwinHostProvider host={host}>
        <Story />
      </TwinHostProvider>
    );
  };
}
