import {render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import ScreenImageLibrary from '@/editor/components/ScreenImageLibrary';
import {TWIN_DEFAULT_LIMITS} from '@/lib/twin/limits';

// 문구는 시험 준비가 등록한 한국어 묶음으로 그린다(`src/test/setup.ts`).
describe('ScreenImageLibrary — 크기 한도의 안내', () => {
  it('기본 한도를 주면 10 MiB 를 적는다', () => {
    render(
      <ScreenImageLibrary
        open
        canManage
        images={[]}
        maxBytes={TWIN_DEFAULT_LIMITS.screenImageMaxBytes}
      />
    );

    expect(screen.getByText('PNG · JPEG · WebP, 10 MiB 까지')).toBeInTheDocument();
  });

  it('한도를 주면 그 값을 적는다', () => {
    render(<ScreenImageLibrary open canManage images={[]} maxBytes={512 * 1024} />);

    expect(screen.getByText('PNG · JPEG · WebP, 512 KiB 까지')).toBeInTheDocument();
  });
});
