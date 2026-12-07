import type {ReactElement} from 'react';

import {fireEvent, render as draw, screen, waitFor} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({t: (key: string) => key}),
}));

vi.mock('@/i18n/useTwinI18n', () => ({
  twinNs: 'cvpTwin',
  useTwinI18n: () => ({t: (key: string) => key}),
}));

const h = vi.hoisted(() => ({
  inspectGlb: vi.fn(),
  importTwinModel: vi.fn(),
}));

vi.mock('@/lib/twin/model-import', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/twin/model-import')>();
  return {
    ...actual,
    inspectGlb: h.inspectGlb,
  };
});

import ModelImportDialog from '@/components/editor/ModelImportDialog';
import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost} from '@/host/fake-host';

/** 올리기는 host 의 `models.useImportModel` 이다. 그 변경의 `mutateAsync` 를 대역으로 둔다. */
function render(ui: ReactElement) {
  const base = createFakeHost();
  const host = createFakeHost(
    {},
    {
      models: {
        ...base.models!,
        useImportModel: () => ({
          mutate: () => {},
          mutateAsync: h.importTwinModel,
          isPending: false,
        }),
      },
    }
  );
  return draw(<TwinHostProvider host={host}>{ui}</TwinHostProvider>);
}

function glb(name = 'hall.glb'): File {
  return new File(['GLB'], name, {type: 'model/gltf-binary'});
}

function pick(file: File) {
  const input = screen.getByLabelText('model.fileLabel') as HTMLInputElement;
  fireEvent.change(input, {target: {files: [file]}});
}

beforeEach(() => {
  h.inspectGlb.mockReset();
  h.importTwinModel.mockReset();
  h.inspectGlb.mockResolvedValue({
    ok: true,
    reasons: [],
    warnings: [],
    bbox: {w: 12.4, h: 3.2, d: 8, minY: 0},
    triangles: 1200,
    byteSize: 1024,
  });
  h.importTwinModel.mockResolvedValue({id: 'm1', name: 'hall'});
});

describe('ModelImportDialog', () => {
  it('파일을 고르기 전에는 가져오기가 잠겨 있다', () => {
    render(<ModelImportDialog open />);

    expect(screen.getByText('model.import').closest('button')).toBeDisabled();
  });

  it('검사에 통과하면 치수와 삼각형 수를 보인다', async () => {
    render(<ModelImportDialog open />);
    pick(glb());

    expect(await screen.findByText('model.sizeValue')).toBeInTheDocument();
    expect(screen.getByText('1,200')).toBeInTheDocument();
  });

  it('바깥에서 받은 파일로 열리면 고르지 않아도 그 파일을 검사한다', async () => {
    const file = glb('line.glb');
    render(<ModelImportDialog open file={file} />);

    expect(await screen.findByText('model.sizeValue')).toBeInTheDocument();
    expect(h.inspectGlb).toHaveBeenCalledWith(file);
    expect(screen.getByDisplayValue('line')).toBeInTheDocument();
  });

  // 거부 사유를 보여 주지 않으면 사용자는 왜 버튼이 안 눌리는지 알 수 없다.
  it('거부되면 사유를 보이고 가져오기를 잠근다', async () => {
    h.inspectGlb.mockResolvedValue({
      ok: false,
      reasons: ['draco'],
      warnings: [],
      bbox: {},
      triangles: 0,
      byteSize: 1024,
    });

    render(<ModelImportDialog open />);
    pick(glb());

    expect(await screen.findByText('model.reject.draco')).toBeInTheDocument();
    expect(screen.getByText('model.import').closest('button')).toBeDisabled();
  });

  it('경고는 보이되 가져오기를 막지 않는다', async () => {
    h.inspectGlb.mockResolvedValue({
      ok: true,
      reasons: [],
      warnings: ['unitSuspect'],
      bbox: {w: 12400, h: 3200, d: 8000},
      triangles: 100,
      byteSize: 1024,
    });

    render(<ModelImportDialog open />);
    pick(glb());

    expect(await screen.findByText('model.warn.unitSuspect')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByText('model.import').closest('button')).toBeEnabled()
    );
  });

  it('가져오면 모델과 단위 배율을 함께 올려 보낸다', async () => {
    const onImported = vi.fn();
    render(<ModelImportDialog open onImported={onImported} />);
    pick(glb());

    await screen.findByText('model.sizeValue');
    fireEvent.click(screen.getByText('model.import'));

    await waitFor(() =>
      expect(onImported).toHaveBeenCalledWith({id: 'm1', name: 'hall'}, 1)
    );
    // 검사한 삼각형 수 · 경계 상자를 실어 host 에 올린다.
    expect(h.importTwinModel).toHaveBeenCalledWith(
      expect.objectContaining({
        file: expect.any(File),
        name: 'hall',
        triangleCount: 1200,
        bbox: {w: 12.4, h: 3.2, d: 8, minY: 0},
        onProgress: expect.any(Function),
      })
    );
  });

  it('업로드가 실패하면 오류를 보인다', async () => {
    h.importTwinModel.mockRejectedValue(new Error('quota exceeded'));

    render(<ModelImportDialog open />);
    pick(glb());

    await screen.findByText('model.sizeValue');
    fireEvent.click(screen.getByText('model.import'));

    expect(await screen.findByText('quota exceeded')).toBeInTheDocument();
  });
});
