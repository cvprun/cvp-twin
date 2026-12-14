import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import type {ReactNode} from 'react';

import {act, renderHook, waitFor} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {
  useEditorImports,
  type EditorImportsOptions,
} from '@/editor/hooks/useEditorImports';
import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost} from '@/host/fake-host';
import type {TwinModel} from '@/types/twin';

const h = vi.hoisted(() => ({inspectGlb: vi.fn()}));

vi.mock('@/lib/twin/model-import', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/twin/model-import')>()),
  inspectGlb: h.inspectGlb,
}));

const ROOM = readFileSync(
  resolve(__dirname, '../../lib/dxf/__fixtures__/room.dxf'),
  'utf8'
);

function dxf(name = 'plan.dxf', content = ROOM): File {
  const file = new File([content], name, {type: 'image/vnd.dxf'});
  Object.defineProperty(file, 'text', {value: async () => content});
  return file;
}

const GLB = new File(['GLB'], 'press.glb', {type: 'model/gltf-binary'});

function renderImports(initial: Partial<EditorImportsOptions> = {}) {
  const host = createFakeHost();
  return renderHook((options: EditorImportsOptions) => useEditorImports(options), {
    initialProps: {importFile: null, canAuthor: true, modelsEnabled: true, ...initial},
    wrapper: ({children}: {children: ReactNode}) => (
      <TwinHostProvider host={host}>{children}</TwinHostProvider>
    ),
  });
}

describe('useEditorImports', () => {
  it('처음에는 둘 다 닫혀 있고, 열고 닫을 수 있다', () => {
    const {result} = renderImports();
    expect(result.current.model.open).toBe(false);
    expect(result.current.floorplan.open).toBe(false);

    act(() => result.current.floorplan.onOpenChange(true));
    expect(result.current.floorplan.open).toBe(true);
    act(() => result.current.floorplan.onOpenChange(false));
    expect(result.current.floorplan.open).toBe(false);
  });

  it('바깥에서 받은 GLB 는 모델 가져오기를, DXF 는 평면도 가져오기를 연다', () => {
    const {result, rerender} = renderImports();
    const props = {canAuthor: true, modelsEnabled: true};

    rerender({...props, importFile: GLB});
    expect(result.current.model.open).toBe(true);
    expect(result.current.floorplan.open).toBe(false);

    rerender({...props, importFile: dxf()});
    expect(result.current.floorplan.open).toBe(true);
  });

  it('같은 파일 객체를 다시 받으면 다시 열지 않는다', () => {
    const file = dxf();
    const {result, rerender} = renderImports({importFile: file});
    expect(result.current.floorplan.open).toBe(true);

    act(() => result.current.floorplan.onOpenChange(false));
    rerender({importFile: file, canAuthor: true, modelsEnabled: true});

    expect(result.current.floorplan.open).toBe(false);
  });

  it('쓸 수 없거나 모델 묶음이 없으면 GLB 를 무시하고, 다른 확장자도 무시한다', () => {
    expect(
      renderImports({importFile: GLB, canAuthor: false}).result.current.model.open
    ).toBe(false);
    expect(
      renderImports({importFile: GLB, modelsEnabled: false}).result.current.model.open
    ).toBe(false);
    const other = renderImports({importFile: new File(['x'], 'notes.txt')}).result;
    expect(other.current.model.open).toBe(false);
    expect(other.current.floorplan.open).toBe(false);
  });

  it('받은 DXF 를 곧바로 읽고, 가져오면 노드를 넘기고 닫는다', async () => {
    const onFloorplanImported = vi.fn();
    const {result} = renderImports({importFile: dxf(), onFloorplanImported});

    await waitFor(() => expect(result.current.floorplan.document).not.toBeNull());
    act(() => result.current.floorplan.onSubmit());

    expect(onFloorplanImported).toHaveBeenCalledTimes(1);
    expect(onFloorplanImported.mock.calls[0][0].length).toBeGreaterThan(0);
    expect(result.current.floorplan.open).toBe(false);
  });

  it('모델을 올리면 올린 모델과 배율을 넘기고 닫는다', async () => {
    h.inspectGlb.mockResolvedValue({
      ok: true,
      reasons: [],
      warnings: [],
      bbox: {w: 2, h: 3, d: 1, minY: 0},
      triangles: 1200,
      byteSize: 1024,
    });
    const onModelImported = vi.fn<(model: TwinModel, scale: number) => void>();
    const {result} = renderImports({importFile: GLB, onModelImported});
    await waitFor(() => expect(result.current.model.inspection).not.toBeNull());

    await act(() => result.current.model.onSubmit());

    expect(onModelImported).toHaveBeenCalledWith(
      expect.objectContaining({name: 'press', file_name: 'press.glb'}),
      1
    );
    expect(result.current.model.open).toBe(false);
  });
});
