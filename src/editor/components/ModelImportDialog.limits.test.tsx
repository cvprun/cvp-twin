import {render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import ModelImportDialog from '@/editor/components/ModelImportDialog';
import {TWIN_DEFAULT_LIMITS} from '@/lib/twin/limits';
import type {GlbInspection} from '@/lib/twin/model-import';

/** 크기로 거절된 검사. 문구는 시험 준비가 등록한 한국어 묶음으로 그린다(`src/test/setup.ts`). */
const TOO_LARGE: GlbInspection = {
  ok: false,
  reasons: ['tooLarge'],
  warnings: [],
  bbox: {},
  triangles: 0,
  byteSize: 0,
};

describe('ModelImportDialog — 크기 한도의 문구', () => {
  it('기본 한도를 주면 200 MiB 를 적는다', () => {
    render(
      <ModelImportDialog
        open
        inspection={TOO_LARGE}
        maxBytes={TWIN_DEFAULT_LIMITS.modelMaxBytes}
      />
    );

    expect(
      screen.getByText(
        '200 MiB 를 넘습니다. 3D 도구나 gltf-transform 으로 줄여서 올려 주세요.'
      )
    ).toBeInTheDocument();
  });

  it('한도를 주면 그 값을 적는다', () => {
    render(
      <ModelImportDialog open inspection={TOO_LARGE} maxBytes={50 * 1024 * 1024} />
    );

    expect(
      screen.getByText(
        '50 MiB 를 넘습니다. 3D 도구나 gltf-transform 으로 줄여서 올려 주세요.'
      )
    ).toBeInTheDocument();
  });
});
