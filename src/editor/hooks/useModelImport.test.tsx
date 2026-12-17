import type {ReactNode} from 'react';

import {act, renderHook, waitFor} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import {useModelImport, type ModelImportOptions} from '@/editor/hooks/useModelImport';
import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost} from '@/host/fake-host';
import type {TwinHost, TwinImportModelInput} from '@/host/host';
import {TWIN_DEFAULT_LIMITS} from '@/lib/twin/limits';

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

/** 올리기는 host 의 `models.useImportModel` 이다. 그 변경의 `mutateAsync` 를 대역으로 둔다. */
function renderImport(initial: ModelImportOptions, overrides: Partial<TwinHost> = {}) {
  const base = createFakeHost();
  const host = createFakeHost(
    {},
    {
      ...overrides,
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
  return renderHook((options: ModelImportOptions) => useModelImport(options), {
    initialProps: initial,
    wrapper: ({children}: {children: ReactNode}) => (
      <TwinHostProvider host={host}>{children}</TwinHostProvider>
    ),
  });
}

function glb(name = 'hall.glb'): File {
  return new File(['GLB'], name, {type: 'model/gltf-binary'});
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

describe('useModelImport — 검사', () => {
  it('고른 파일을 검사하고 이름을 파일 이름으로 채운다', async () => {
    const {result} = renderImport({open: true});

    await act(() => result.current.onFileChange(glb()));

    expect(result.current.inspection?.triangles).toBe(1200);
    expect(result.current.name).toBe('hall');
    expect(result.current.inspecting).toBe(false);
  });

  it('바깥에서 받은 파일로 열리면 고르지 않아도 그 파일을 검사한다', async () => {
    const file = glb('line.glb');
    const {result} = renderImport({open: true, file});

    await waitFor(() => expect(result.current.inspection).not.toBeNull());
    expect(h.inspectGlb).toHaveBeenCalledWith(file, TWIN_DEFAULT_LIMITS);
    expect(result.current.name).toBe('line');
  });

  it('host 가 한도를 주지 않으면 기본 한도로 검사하고 그 값을 낸다', async () => {
    const {result} = renderImport({open: true});
    const file = glb();

    await act(() => result.current.onFileChange(file));

    expect(h.inspectGlb).toHaveBeenCalledWith(file, TWIN_DEFAULT_LIMITS);
    expect(result.current.maxBytes).toBe(200 * 1024 * 1024);
  });

  it('host 가 한도를 주면 그 한도로 검사하고 그 값을 낸다', async () => {
    const {result} = renderImport(
      {open: true},
      {limits: {modelMaxBytes: 50 * 1024 * 1024}}
    );
    const file = glb();

    await act(() => result.current.onFileChange(file));

    expect(h.inspectGlb).toHaveBeenCalledWith(file, {
      ...TWIN_DEFAULT_LIMITS,
      modelMaxBytes: 50 * 1024 * 1024,
    });
    expect(result.current.maxBytes).toBe(50 * 1024 * 1024);
  });

  // 큰 파일의 검사가 끝나기 전에 다른 파일을 고를 수 있다. 늦게 끝난 앞 검사가 뒤 파일의 결과를 덮으면 "가져오기" 가
  // 화면에 보이는 것과 다른 검사로 뒤 파일을 올린다.
  it('검사가 늦게 끝나는 A 를 고른 뒤 B 를 고르면 파일과 검사가 모두 B 의 것이다', async () => {
    let finishA: (value: unknown) => void = () => {};
    h.inspectGlb
      .mockImplementationOnce(() => new Promise(resolve => (finishA = resolve)))
      .mockResolvedValueOnce({
        ok: true,
        reasons: [],
        warnings: [],
        bbox: {w: 2, h: 2, d: 2, minY: 0},
        triangles: 22,
        byteSize: 22,
      });
    const {result} = renderImport({open: true});

    let choosingA = Promise.resolve();
    act(() => {
      choosingA = result.current.onFileChange(glb('a.glb'));
    });
    await act(() => result.current.onFileChange(glb('b.glb')));
    expect(result.current.inspection?.triangles).toBe(22);

    await act(async () => {
      finishA({
        ok: false,
        reasons: [{code: 'tooManyTriangles'}],
        warnings: [],
        bbox: null,
        triangles: 11,
        byteSize: 11,
      });
      await choosingA;
    });

    expect(result.current.inspection?.triangles).toBe(22);
    expect(result.current.name).toBe('b');
    expect(result.current.inspecting).toBe(false);
    await act(() => result.current.onSubmit());
    expect(h.importTwinModel).toHaveBeenCalledWith(
      expect.objectContaining({file: expect.objectContaining({name: 'b.glb'})})
    );
  });

  it('뒤 파일을 검사하는 동안에는 앞 파일의 검사로 올리지 않는다', async () => {
    const {result} = renderImport({open: true});
    await act(() => result.current.onFileChange(glb('a.glb')));
    h.inspectGlb.mockImplementationOnce(() => new Promise(() => {}));

    act(() => void result.current.onFileChange(glb('b.glb')));

    expect(result.current.inspection).toBeNull();
    expect(result.current.inspecting).toBe(true);
    await act(() => result.current.onSubmit());
    expect(h.importTwinModel).not.toHaveBeenCalled();
  });

  it('앞 검사가 늦게 실패해도 뒤 파일의 검사를 지우지 않는다', async () => {
    let failA: (error: Error) => void = () => {};
    h.inspectGlb.mockImplementationOnce(
      () => new Promise((_, reject) => (failA = reject))
    );
    const {result} = renderImport({open: true});

    let choosingA = Promise.resolve();
    act(() => {
      choosingA = result.current.onFileChange(glb('a.glb'));
    });
    await act(() => result.current.onFileChange(glb('b.glb')));
    await act(async () => {
      failA(new Error('unreadable'));
      await choosingA;
    });

    expect(result.current.error).toBeNull();
    expect(result.current.inspection?.triangles).toBe(1200);
  });

  it('검사 중에 닫으면 늦게 끝난 검사가 비운 상태를 채우지 않는다', async () => {
    let finishA: (value: unknown) => void = () => {};
    h.inspectGlb.mockImplementationOnce(
      () => new Promise(resolve => (finishA = resolve))
    );
    const {result, rerender} = renderImport({open: true});

    let choosingA = Promise.resolve();
    act(() => {
      choosingA = result.current.onFileChange(glb('a.glb'));
    });
    rerender({open: false});
    await act(async () => {
      finishA({
        ok: true,
        reasons: [],
        warnings: [],
        bbox: null,
        triangles: 11,
        byteSize: 11,
      });
      await choosingA;
    });
    rerender({open: true});

    expect(result.current.inspection).toBeNull();
    expect(result.current.inspecting).toBe(false);
  });

  it('닫혀 있으면 받은 파일을 검사하지 않는다', () => {
    renderImport({open: false, file: glb()});

    expect(h.inspectGlb).not.toHaveBeenCalled();
  });

  it('검사가 던지면 오류를 남긴다', async () => {
    h.inspectGlb.mockRejectedValue(new Error('unreadable'));
    const {result} = renderImport({open: true});

    await act(() => result.current.onFileChange(glb()));

    expect(result.current.error).toBe('unreadable');
    expect(result.current.inspection).toBeNull();
  });

  // 닫았다 다시 열면 앞사람의 파일이 남아 있지 않아야 한다.
  it('닫히면 고른 파일 · 검사 · 이름 · 단위를 비운다', async () => {
    const {result, rerender} = renderImport({open: true});
    await act(() => result.current.onFileChange(glb()));
    act(() => result.current.onScaleChange(0.001));

    rerender({open: false});
    rerender({open: true});

    expect(result.current.inspection).toBeNull();
    expect(result.current.name).toBe('');
    expect(result.current.scale).toBe(1);
    // 파일도 비웠다 — 제출해도 올리지 않는다.
    await act(() => result.current.onSubmit());
    expect(h.importTwinModel).not.toHaveBeenCalled();
  });
});

describe('useModelImport — 올리기', () => {
  it('거부된 파일은 올리지 않는다', async () => {
    h.inspectGlb.mockResolvedValue({
      ok: false,
      reasons: ['draco'],
      warnings: [],
      bbox: {},
      triangles: 0,
      byteSize: 1024,
    });
    const {result} = renderImport({open: true});
    await act(() => result.current.onFileChange(glb()));

    await act(() => result.current.onSubmit());

    expect(h.importTwinModel).not.toHaveBeenCalled();
  });

  it('가져오면 모델과 단위 배율을 함께 올려 보낸다', async () => {
    const onImported = vi.fn();
    const {result} = renderImport({open: true, onImported});
    await act(() => result.current.onFileChange(glb()));
    act(() => result.current.onScaleChange(0.01));

    await act(() => result.current.onSubmit());

    expect(onImported).toHaveBeenCalledWith({id: 'm1', name: 'hall'}, 0.01);
    // 검사한 삼각형 수 · 경계 상자를 실어 host 에 올린다.
    expect(h.importTwinModel).toHaveBeenCalledWith(
      expect.objectContaining({
        file: expect.any(File),
        name: 'hall',
        triangleCount: 1200,
        bbox: {w: 12.4, h: 3.2, d: 8, minY: 0},
        onProgress: expect.any(Function),
        signal: expect.any(AbortSignal),
      })
    );
    expect(result.current.percent).toBeNull();
  });

  it('고친 이름으로 올린다', async () => {
    const {result} = renderImport({open: true});
    await act(() => result.current.onFileChange(glb()));
    act(() => result.current.onNameChange('1층 공장동'));

    await act(() => result.current.onSubmit());

    expect(h.importTwinModel).toHaveBeenCalledWith(
      expect.objectContaining({name: '1층 공장동'})
    );
  });

  it('host 가 알린 진행률을 백분율로 낸다', async () => {
    let progress: TwinImportModelInput['onProgress'];
    let finish: (model: unknown) => void = () => {};
    h.importTwinModel.mockImplementation((input: TwinImportModelInput) => {
      progress = input.onProgress;
      return new Promise(resolve => {
        finish = resolve;
      });
    });
    const {result} = renderImport({open: true});
    await act(() => result.current.onFileChange(glb()));

    let submitted: Promise<void> = Promise.resolve();
    act(() => {
      submitted = result.current.onSubmit();
    });
    expect(result.current.percent).toBe(0);
    act(() => progress?.({loaded: 1, total: 3}));
    expect(result.current.percent).toBe(33);

    await act(async () => {
      finish({id: 'm1', name: 'hall'});
      await submitted;
    });
    expect(result.current.percent).toBeNull();
  });

  it('업로드가 실패하면 오류를 남긴다', async () => {
    h.importTwinModel.mockRejectedValue(new Error('quota exceeded'));
    const onImported = vi.fn();
    const {result} = renderImport({open: true, onImported});
    await act(() => result.current.onFileChange(glb()));

    await act(() => result.current.onSubmit());

    expect(result.current.error).toBe('quota exceeded');
    expect(result.current.percent).toBeNull();
    expect(onImported).not.toHaveBeenCalled();
  });

  // 편집기를 떠나면 올리기를 받을 곳이 없다. host 에 중단을 알리고 결과는 버린다.
  it('올리는 중에 사라지면 중단 신호를 보내고 결과를 버린다', async () => {
    let signal: AbortSignal | undefined;
    let finish: (model: unknown) => void = () => {};
    h.importTwinModel.mockImplementation((input: TwinImportModelInput) => {
      signal = input.signal;
      return new Promise(resolve => {
        finish = resolve;
      });
    });
    const onImported = vi.fn();
    const {result, unmount} = renderImport({open: true, onImported});
    await act(() => result.current.onFileChange(glb()));

    let submitted: Promise<void> = Promise.resolve();
    act(() => {
      submitted = result.current.onSubmit();
    });
    expect(signal?.aborted).toBe(false);
    unmount();

    expect(signal?.aborted).toBe(true);
    finish({id: 'm1', name: 'hall'});
    await submitted;
    expect(onImported).not.toHaveBeenCalled();
  });
});
