import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import ModelImportDialog from '@/editor/components/ModelImportDialog';
import {TWIN_DEFAULT_LIMITS, byteLimitText, countLimitText} from '@/lib/twin/limits';
import {MODEL_LIMITS, type GlbInspection} from '@/lib/twin/model-import';

/** 키를 그대로 돌려주되, 무엇을 보간했는지 시험이 볼 수 있게 호출을 남긴다. */
const translate = vi.hoisted(() => vi.fn((key: string, _options?: object) => key));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({t: translate, i18n: {language: 'ko'}}),
}));

vi.mock('@/i18n/useTwinI18n', () => ({
  twinNs: 'cvpTwin',
  useTwinI18n: () => ({t: (key: string) => key}),
}));

/** 기본 한도. 부품은 한도를 받기만 한다(검사가 쓴 값과 같아야 한다). */
const MAX_BYTES = TWIN_DEFAULT_LIMITS.modelMaxBytes;

/** 검사에 통과한 GLB(`useModelImport` 의 `inspection`). */
const PASSED: GlbInspection = {
  ok: true,
  reasons: [],
  warnings: [],
  bbox: {w: 12.4, h: 3.2, d: 8, minY: 0},
  triangles: 1200,
  byteSize: 1024,
};

function importButton() {
  return screen.getByText('model.import').closest('button');
}

describe('ModelImportDialog', () => {
  it('파일을 고르기 전에는 가져오기가 잠겨 있다', () => {
    render(<ModelImportDialog maxBytes={MAX_BYTES} open />);

    expect(importButton()).toBeDisabled();
  });

  it('고른 파일을 넘긴다', () => {
    const onFileChange = vi.fn();
    render(<ModelImportDialog maxBytes={MAX_BYTES} open onFileChange={onFileChange} />);

    const file = new File(['GLB'], 'hall.glb', {type: 'model/gltf-binary'});
    fireEvent.change(screen.getByLabelText('model.fileLabel'), {
      target: {files: [file]},
    });

    expect(onFileChange).toHaveBeenCalledWith(file);
  });

  it('검사하는 중이면 그렇다고 말하고 가져오기를 잠근다', () => {
    render(<ModelImportDialog maxBytes={MAX_BYTES} open inspecting name="hall" />);

    expect(screen.getByText('model.inspecting')).toBeInTheDocument();
    expect(importButton()).toBeDisabled();
  });

  it('검사에 통과하면 치수와 삼각형 수를 보인다', () => {
    render(
      <ModelImportDialog maxBytes={MAX_BYTES} open inspection={PASSED} name="hall" />
    );

    expect(screen.getByText('model.sizeValue')).toBeInTheDocument();
    expect(screen.getByText('1,200')).toBeInTheDocument();
    expect(screen.getByDisplayValue('hall')).toBeInTheDocument();
  });

  // 거부 사유를 보여 주지 않으면 사용자는 왜 버튼이 안 눌리는지 알 수 없다.
  it('거부되면 사유를 보이고 가져오기를 잠근다', () => {
    render(
      <ModelImportDialog
        maxBytes={MAX_BYTES}
        open
        name="hall"
        inspection={{
          ok: false,
          reasons: ['draco'],
          warnings: [],
          bbox: {},
          triangles: 0,
          byteSize: 1024,
        }}
      />
    );

    expect(screen.getByText('model.reject.draco')).toBeInTheDocument();
    expect(importButton()).toBeDisabled();
  });

  // 한도는 host 가 준다. 문구가 글자로 한도를 적으면 host 가 한도를 바꾼 날 문구만 옛 값을 말한다.
  it('크기 · 삼각형 거절은 받은 한도를 문구에 보간한다', () => {
    const maxBytes = 50 * 1024 * 1024;
    render(
      <ModelImportDialog
        maxBytes={maxBytes}
        open
        name="hall"
        inspection={{
          ok: false,
          reasons: ['tooLarge', 'tooManyTriangles'],
          warnings: [],
          bbox: {},
          triangles: 3_000_000,
          byteSize: maxBytes + 1,
        }}
      />
    );

    expect(screen.getByText('model.reject.tooLarge')).toBeInTheDocument();
    expect(screen.getByText('model.reject.tooManyTriangles')).toBeInTheDocument();
    const calls = translate.mock.calls.filter(([key]) =>
      key.startsWith('model.reject.too')
    );
    expect(calls).toContainEqual([
      'model.reject.tooLarge',
      expect.objectContaining({size: byteLimitText(maxBytes)}),
    ]);
    expect(byteLimitText(maxBytes)).toBe('50 MiB');
    expect(calls).toContainEqual([
      'model.reject.tooManyTriangles',
      expect.objectContaining({max: countLimitText(MODEL_LIMITS.maxTriangles, 'ko')}),
    ]);
  });

  it('경고는 보이되 가져오기를 막지 않는다', () => {
    render(
      <ModelImportDialog
        maxBytes={MAX_BYTES}
        open
        name="hall"
        inspection={{
          ok: true,
          reasons: [],
          warnings: ['unitSuspect'],
          bbox: {w: 12400, h: 3200, d: 8000},
          triangles: 100,
          byteSize: 1024,
        }}
      />
    );

    expect(screen.getByText('model.warn.unitSuspect')).toBeInTheDocument();
    expect(importButton()).toBeEnabled();
  });

  it('이름이 비면 가져오기를 잠근다', () => {
    render(
      <ModelImportDialog maxBytes={MAX_BYTES} open inspection={PASSED} name="  " />
    );

    expect(importButton()).toBeDisabled();
  });

  it('가져오기 단추와 이름 칸의 Enter 가 제출을 알린다', () => {
    const onSubmit = vi.fn();
    const onNameChange = vi.fn();
    render(
      <ModelImportDialog
        maxBytes={MAX_BYTES}
        open
        inspection={PASSED}
        name="hall"
        onNameChange={onNameChange}
        onSubmit={onSubmit}
      />
    );

    fireEvent.click(screen.getByText('model.import'));
    fireEvent.keyDown(screen.getByLabelText('model.nameLabel'), {key: 'Enter'});
    fireEvent.change(screen.getByLabelText('model.nameLabel'), {
      target: {value: 'line'},
    });

    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(onNameChange).toHaveBeenCalledWith('line');
  });

  // 올리는 중에 닫으면 결과를 받을 곳이 없다.
  it('올리는 중이면 진행률을 보이고 입력 · 취소 · 닫기를 잠근다', () => {
    const onOpenChange = vi.fn();
    render(
      <ModelImportDialog
        maxBytes={MAX_BYTES}
        open
        inspection={PASSED}
        name="hall"
        percent={40}
        onOpenChange={onOpenChange}
      />
    );

    expect(screen.getByText('model.uploading')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40');
    expect(screen.getByLabelText('model.fileLabel')).toBeDisabled();
    expect(screen.getByRole('combobox', {name: 'model.unitLabel'})).toBeDisabled();
    expect(importButton()).toBeDisabled();
    expect(screen.getByText('common.cancel').closest('button')).toBeDisabled();
    expect(screen.getByLabelText('model.nameLabel')).toBeDisabled();

    fireEvent.keyDown(document.activeElement ?? document.body, {key: 'Escape'});
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('업로드가 실패하면 오류를 보인다', () => {
    render(
      <ModelImportDialog
        maxBytes={MAX_BYTES}
        open
        inspection={PASSED}
        name="hall"
        error="quota exceeded"
      />
    );

    expect(screen.getByText('quota exceeded')).toBeInTheDocument();
  });

  it('취소는 닫기를 알린다', () => {
    const onOpenChange = vi.fn();
    render(<ModelImportDialog maxBytes={MAX_BYTES} open onOpenChange={onOpenChange} />);

    fireEvent.click(screen.getByText('common.cancel'));

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
