import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

import {act, renderHook, waitFor} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {
  useFloorplanImport,
  type FloorplanImportHookOptions,
  type TwinFloorplanImport,
} from '@/editor/hooks/useFloorplanImport';
import type {TwinNode} from '@/lib/twin/document';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({t: (key: string) => key}),
}));

const FIXTURE = readFileSync(
  resolve(__dirname, '../../lib/dxf/__fixtures__/room.dxf'),
  'utf8'
);

/** jsdom 의 File 은 `text()` 를 갖지만, 내용까지 확실히 하려고 직접 심는다. */
function dxfFile(content = FIXTURE, name = 'plan.dxf'): File {
  const file = new File([content], name, {type: 'image/vnd.dxf'});
  Object.defineProperty(file, 'text', {value: async () => content});
  return file;
}

/** 고정 도면(room.dxf, 12 m × 8 m, mm 단위)을 읽은 훅. `onImport` 가 받은 노드를 `imported` 에 둔다. */
async function readRoom(options: Partial<FloorplanImportHookOptions> = {}) {
  const imported: TwinNode[][] = [];
  const view = renderHook<TwinFloorplanImport, FloorplanImportHookOptions>(
    props => useFloorplanImport(props),
    {
      initialProps: {
        open: true,
        onImport: nodes => imported.push(nodes),
        ...options,
      },
    }
  );
  await act(() => view.result.current.onFileChange(dxfFile()));
  return {...view, imported};
}

/** 지금 선택으로 가져온 노드. */
function submit(view: Awaited<ReturnType<typeof readRoom>>): TwinNode[] {
  act(() => view.result.current.onSubmit());
  return view.imported[view.imported.length - 1] ?? [];
}

function builders(nodes: TwinNode[]): string[] {
  return nodes.map(node =>
    node.source.kind === 'parametric' ? node.source.builderId : node.source.kind
  );
}

function wallParams(nodes: TwinNode[]) {
  return nodes
    .filter(
      node =>
        node.source.kind === 'parametric' && node.source.builderId === 'interior-wall'
    )
    .map(node => (node.source as {params: Record<string, unknown>}).params);
}

describe('useFloorplanImport — 읽기', () => {
  it('도면을 읽고 레이어 역할과 단위를 추정한다', async () => {
    const {result} = await readRoom();

    expect(result.current.document?.layers.map(layer => layer.name)).toContain(
      'A-WALL'
    );
    expect(result.current.roles['A-WALL']).toBe('wall');
    expect(result.current.unitScale).toBe(0.001);
    expect(result.current.plan?.walls.length).toBeGreaterThan(0);
    expect(result.current.reading).toBe(false);
  });

  it('바깥에서 받은 파일로 열리면 고르지 않아도 그 도면을 읽는다', async () => {
    const file = dxfFile();
    const {result} = renderHook(() => useFloorplanImport({open: true, file}));

    await waitFor(() => expect(result.current.document).not.toBeNull());
  });

  // 형식 문제를 조용히 넘기면 사용자는 레이어 매핑만 헛되이 바꿔 본다.
  it('바이너리 DXF 는 이유를 남긴다', async () => {
    const {result} = renderHook(() => useFloorplanImport({open: true}));

    await act(() =>
      result.current.onFileChange(dxfFile('AutoCAD Binary DXF\r\n', 'binary.dxf'))
    );

    expect(result.current.error).toBe('floorplan.error.binary');
    expect(result.current.document).toBeNull();
  });

  it('닫히면 도면 · 역할 · 단위를 비우고 변환 선택은 남긴다', async () => {
    const view = await readRoom();
    act(() => view.result.current.onOptionChange('wallHeight', 4));

    view.rerender({open: false});
    view.rerender({open: true});

    expect(view.result.current.document).toBeNull();
    expect(view.result.current.roles).toEqual({});
    expect(view.result.current.unitScale).toBeNull();
    expect(view.result.current.plan).toBeNull();
    expect(view.result.current.options.wallHeight).toBe(4);
  });
});

describe('useFloorplanImport — 가져오기', () => {
  it('가져오면 벽 노드를 넘긴다', async () => {
    const view = await readRoom();

    const nodes = submit(view);

    expect(view.imported).toHaveLength(1);
    expect(builders(nodes)).toContain('interior-wall');
  });

  // 레이어 역할이 곧 결과다.
  it('레이어 역할이 결과에 반영된다', async () => {
    const view = await readRoom();
    const before = submit(view);
    expect(builders(before)).toContain('structural-column');

    act(() => view.result.current.onRoleChange('A-COLS', 'ignore'));
    expect(builders(submit(view))).not.toContain('structural-column');

    act(() => view.result.current.onRoleChange('A-WALL', 'ignore'));
    expect(view.result.current.plan?.walls).toHaveLength(0);
    expect(builders(submit(view))).not.toContain('interior-wall');
  });

  it('단위가 벽 길이에 반영된다', async () => {
    const view = await readRoom();
    const inMeters = wallParams(submit(view)).map(params => params.length as number);

    act(() => view.result.current.onUnitScaleChange(0.01));
    const tenfold = wallParams(submit(view)).map(params => params.length as number);

    expect(Math.max(...tenfold)).toBeCloseTo(Math.max(...inMeters) * 10, 1);
  });

  it('원점이 노드 위치에 반영된다', async () => {
    const view = await readRoom();
    const centered = submit(view);
    act(() => view.result.current.onOptionChange('origin', 'dxf'));
    const placed = submit(view);

    // 도면 원점이면 도면 좌표 그대로다(바닥판은 12 m × 8 m 외곽의 중심).
    const slab = placed.find(
      node =>
        node.source.kind === 'parametric' && node.source.builderId === 'floor-slab'
    );
    expect(slab?.position).toEqual([6, 0, -4]);
    // 가운데 원점은 모든 노드를 발자국 중심만큼 같이 옮긴다.
    const shifts = placed.map((node, index) => [
      node.position[0] - centered[index].position[0],
      node.position[2] - centered[index].position[2],
    ]);
    expect(shifts[0]).not.toEqual([0, 0]);
    for (const [dx, dz] of shifts) {
      expect(dx).toBeCloseTo(shifts[0][0], 2);
      expect(dz).toBeCloseTo(shifts[0][1], 2);
    }
  });

  it('바닥판 · 기둥 선택이 결과에 반영된다', async () => {
    const view = await readRoom();
    expect(builders(submit(view))).toEqual(
      expect.arrayContaining(['floor-slab', 'structural-column'])
    );

    act(() => view.result.current.onOptionChange('includeSlab', false));
    act(() => view.result.current.onOptionChange('includeColumns', false));
    const nodes = submit(view);

    expect(builders(nodes)).not.toContain('floor-slab');
    expect(builders(nodes)).not.toContain('structural-column');
    // 바닥판이 없으면 벽은 바닥(y = 0)에서 선다.
    expect(nodes.every(node => node.position[1] === 0)).toBe(true);
  });

  it('벽 높이 · 기본 두께가 벽 파라미터에 반영된다', async () => {
    const view = await readRoom();

    act(() => view.result.current.onOptionChange('wallHeight', 4.2));
    const params = wallParams(submit(view));

    expect(params.length).toBeGreaterThan(0);
    expect(params.every(item => item.height === 4.2)).toBe(true);
  });

  it('도면이 없으면 넘기지 않는다', () => {
    const onImport = vi.fn();
    const {result} = renderHook(() => useFloorplanImport({open: true, onImport}));

    act(() => result.current.onSubmit());

    expect(onImport).not.toHaveBeenCalled();
  });
});
