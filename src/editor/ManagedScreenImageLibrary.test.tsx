import {screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import ManagedScreenImageLibrary from '@/editor/ManagedScreenImageLibrary';
import {createFakeHost, renderWithHost} from '@/host/testing';
import type {TwinScreenImage} from '@/types/twin';

const IMAGE: TwinScreenImage = {
  id: 'image-1',
  name: '안내판',
  width: 640,
  height: 360,
};

const SLOT = {open: true, onOpenChange: vi.fn(), selectedId: null, onPick: vi.fn()};

describe('ManagedScreenImageLibrary', () => {
  it('host 의 화면 그림으로 라이브러리 창을 그린다', () => {
    renderWithHost(
      <ManagedScreenImageLibrary {...SLOT} />,
      createFakeHost({screenImages: [IMAGE]})
    );

    expect(screen.getByRole('dialog')).toHaveTextContent('안내판');
  });

  it('host 에 화면 그림 묶음이 없으면 그리지 않는다', () => {
    renderWithHost(
      <ManagedScreenImageLibrary {...SLOT} />,
      createFakeHost({}, {screenImages: undefined})
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
