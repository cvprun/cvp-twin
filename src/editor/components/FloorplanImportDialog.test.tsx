import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import FloorplanImportDialog from '@/editor/components/FloorplanImportDialog';
import {parseDxf} from '@/lib/dxf';
import {guessLayerRoles, readFloorplan} from '@/lib/twin/floorplan';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({t: (key: string) => key}),
}));

vi.mock('@/i18n/useTwinI18n', () => ({
  twinNs: 'cvpTwin',
  useTwinI18n: () => ({t: (key: string) => key}),
}));

const DOCUMENT = parseDxf(
  readFileSync(resolve(__dirname, '../../lib/dxf/__fixtures__/room.dxf'), 'utf8')
);
const ROLES = guessLayerRoles(DOCUMENT.layers);

/** 읽은 도면의 props(`useFloorplanImport` 의 값과 같은 꼴). 역할은 이름으로 추정한 것이다. */
function readProps(roles = ROLES) {
  const unitScale = DOCUMENT.unitScale ?? 0.001;
  return {
    document: DOCUMENT,
    roles,
    unitScale,
    plan: readFloorplan(DOCUMENT, {
      unitScale,
      roles,
      defaultThickness: 0.15,
      includeSlab: true,
      includeColumns: true,
    }),
  };
}

function importButton() {
  return screen.getByText('floorplan.import').closest('button');
}

describe('FloorplanImportDialog', () => {
  it('도면을 고르기 전에는 가져오기가 잠겨 있다', () => {
    render(<FloorplanImportDialog open />);

    expect(importButton()).toBeDisabled();
  });

  it('고른 파일을 넘긴다', () => {
    const onFileChange = vi.fn();
    render(<FloorplanImportDialog open onFileChange={onFileChange} />);

    const file = new File(['0\nEOF\n'], 'plan.dxf');
    fireEvent.change(screen.getByLabelText('floorplan.fileLabel'), {
      target: {files: [file]},
    });

    expect(onFileChange).toHaveBeenCalledWith(file);
  });

  it('읽는 중이면 그렇다고 말한다', () => {
    render(<FloorplanImportDialog open reading />);

    expect(screen.getByText('floorplan.reading')).toBeInTheDocument();
  });

  it('레이어와 요약을 보인다', () => {
    render(<FloorplanImportDialog open {...readProps()} />);

    expect(screen.getByLabelText('A-WALL')).toBeInTheDocument();
    expect(screen.getByText('floorplan.summary')).toBeInTheDocument();
    expect(importButton()).toBeEnabled();
  });

  // 형식 문제를 조용히 넘기면 사용자는 레이어 매핑만 헛되이 바꿔 본다.
  it('읽지 못한 이유를 보인다', () => {
    render(<FloorplanImportDialog open error="floorplan.error.binary" />);

    expect(screen.getByText('floorplan.error.binary')).toBeInTheDocument();
  });

  it('가져오기 단추가 제출을 알린다', () => {
    const onSubmit = vi.fn();
    render(<FloorplanImportDialog open {...readProps()} onSubmit={onSubmit} />);

    fireEvent.click(screen.getByText('floorplan.import'));

    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('레이어 역할을 고르면 그 레이어와 역할을 알린다', async () => {
    const onRoleChange = vi.fn();
    render(<FloorplanImportDialog open {...readProps()} onRoleChange={onRoleChange} />);

    // Radix Select 는 포인터 이벤트를 요구한다. 키보드로 연다.
    fireEvent.keyDown(screen.getByLabelText('A-WALL'), {key: 'Enter'});
    fireEvent.click(await screen.findByRole('option', {name: 'floorplan.role.ignore'}));

    expect(onRoleChange).toHaveBeenCalledWith('A-WALL', 'ignore');
  });

  // 레이어 역할이 곧 결과다 — 벽 레이어를 무시로 바꾸면 세울 것이 없다.
  it('벽이 없는 결과는 알리고 가져오기를 잠근다', () => {
    render(
      <FloorplanImportDialog open {...readProps({...ROLES, 'A-WALL': 'ignore'})} />
    );

    expect(screen.getByText('floorplan.warn.noWalls')).toBeInTheDocument();
    expect(importButton()).toBeDisabled();
  });

  it('선택 칸은 받은 값을 그리고 바꾸면 그 키로 알린다', () => {
    const onOptionChange = vi.fn();
    render(
      <FloorplanImportDialog
        open
        {...readProps()}
        options={{
          wallHeight: 4,
          defaultThickness: 0.2,
          origin: 'dxf',
          includeSlab: false,
          includeColumns: true,
        }}
        onOptionChange={onOptionChange}
      />
    );

    expect(screen.getByLabelText('floorplan.wallHeight')).toHaveValue(4);
    expect(screen.getByLabelText('floorplan.includeSlab')).not.toBeChecked();

    fireEvent.change(screen.getByLabelText('floorplan.wallHeight'), {
      target: {value: '2.5'},
    });
    fireEvent.click(screen.getByLabelText('floorplan.includeColumns'));

    expect(onOptionChange).toHaveBeenCalledWith('wallHeight', 2.5);
    expect(onOptionChange).toHaveBeenCalledWith('includeColumns', false);
  });
});
