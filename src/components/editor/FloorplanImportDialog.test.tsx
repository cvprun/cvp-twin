import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({t: (key: string) => key}),
}));

vi.mock('@/i18n/useTwinI18n', () => ({
  twinNs: 'cvpTwin',
  useTwinI18n: () => ({t: (key: string) => key}),
}));

import FloorplanImportDialog from '@/components/editor/FloorplanImportDialog';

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

function pick(file: File) {
  fireEvent.change(screen.getByLabelText('floorplan.fileLabel'), {
    target: {files: [file]},
  });
}

describe('FloorplanImportDialog', () => {
  it('도면을 고르기 전에는 가져오기가 잠겨 있다', () => {
    render(<FloorplanImportDialog open />);

    expect(screen.getByText('floorplan.import').closest('button')).toBeDisabled();
  });

  it('레이어와 요약을 보인다', async () => {
    render(<FloorplanImportDialog open />);
    pick(dxfFile());

    expect(await screen.findByLabelText('A-WALL')).toBeInTheDocument();
    expect(screen.getByText('floorplan.summary')).toBeInTheDocument();
  });

  it('바깥에서 받은 파일로 열리면 고르지 않아도 그 도면을 읽는다', async () => {
    render(<FloorplanImportDialog open file={dxfFile()} />);

    expect(await screen.findByLabelText('A-WALL')).toBeInTheDocument();
  });

  // 형식 문제를 조용히 넘기면 사용자는 레이어 매핑만 헛되이 바꿔 본다.
  it('바이너리 DXF 는 이유를 보인다', async () => {
    render(<FloorplanImportDialog open />);
    pick(dxfFile('AutoCAD Binary DXF\r\n', 'binary.dxf'));

    expect(await screen.findByText('floorplan.error.binary')).toBeInTheDocument();
  });

  it('가져오면 벽 노드를 올려 보낸다', async () => {
    const onImport = vi.fn();
    render(<FloorplanImportDialog open onImport={onImport} />);
    pick(dxfFile());

    await screen.findByText('floorplan.summary');
    await waitFor(() =>
      expect(screen.getByText('floorplan.import').closest('button')).toBeEnabled()
    );
    fireEvent.click(screen.getByText('floorplan.import'));

    expect(onImport).toHaveBeenCalledTimes(1);
    const nodes = onImport.mock.calls[0][0] as {source: {builderId: string}}[];
    expect(nodes.length).toBeGreaterThan(0);
    expect(nodes.some(node => node.source.builderId === 'interior-wall')).toBe(true);
  });

  // 레이어 역할이 곧 결과다 — 벽 레이어를 무시로 바꾸면 세울 것이 없다.
  it('레이어 역할을 바꾸면 결과가 따라 바뀐다', async () => {
    render(<FloorplanImportDialog open />);
    pick(dxfFile());

    const select = await screen.findByLabelText('A-WALL');
    await waitFor(() =>
      expect(screen.getByText('floorplan.import').closest('button')).toBeEnabled()
    );

    // Radix Select 는 포인터 이벤트를 요구한다. 키보드로 연다.
    fireEvent.keyDown(select, {key: 'Enter'});
    fireEvent.click(await screen.findByRole('option', {name: 'floorplan.role.ignore'}));

    await waitFor(() =>
      expect(screen.getByText('floorplan.warn.noWalls')).toBeInTheDocument()
    );
    expect(screen.getByText('floorplan.import').closest('button')).toBeDisabled();
  });
});
