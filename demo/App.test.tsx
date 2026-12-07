import {fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {writeValues} from '~/host/actions';
import {demoStore, EMPTY_STATE} from '~/host/store';
import type {WorkspaceProps} from '~/Workspace';

// 작업 화면(뷰어 · 편집기)은 WebGL 이 있어야 그린다. 앱이 넘기는 것만 보이는 대역으로 둔다.
vi.mock('~/Workspace', () => ({
  default: ({mode, importFile, onModeChange, onDirtyChange}: WorkspaceProps) => (
    <div data-testid="workspace">
      <span>{`mode:${mode}`}</span>
      <span>{`import:${importFile?.name ?? ''}`}</span>
      <button
        type="button"
        onClick={() => onModeChange(mode === 'view' ? 'edit' : 'view')}
      >
        switch
      </button>
      <button type="button" onClick={() => onDirtyChange(true)}>
        dirty
      </button>
    </div>
  ),
}));
const download = vi.hoisted(() => vi.fn());
vi.mock('~/chrome/download', () => ({downloadJson: download}));

// GLB 검사는 브라우저의 디코더가 있어야 돈다. 새 모델은 검사하지 않고 편집기로 넘기므로 부르지 않는다.
vi.mock('@cvprun/twin', () => ({
  inspectGlb: vi.fn(),
  inspectScreenImage: vi.fn(async () => ({ok: false, reason: 'unreadable'})),
  modelImportOf: vi.fn(),
}));

import App from '~/App';
import {setTheme} from '~/chrome/theme';
import {i18n} from '~/i18n';

beforeEach(() => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:demo/1');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
});
afterEach(() => {
  setTheme('system');
  void i18n.changeLanguage('ko');
  demoStore.setState(() => EMPTY_STATE);
  download.mockReset();
  vi.restoreAllMocks();
});

function sceneFile(name: string, fileName = 'line.twin.json') {
  return new File(
    [
      JSON.stringify({
        format: 'cvp-twin',
        version: 1,
        name,
        document: {version: 2, units: 'meter', nodes: []},
        bindings: [],
        channels: {},
        scenarios: [],
      }),
    ],
    fileName
  );
}

function drop(...files: File[]) {
  fireEvent.change(screen.getByTestId('file-input'), {target: {files}});
}

describe('App', () => {
  it('shows the drop hint when no scene is open', () => {
    render(<App />);
    expect(screen.getByRole('heading', {name: '디지털 트윈'})).toBeInTheDocument();
    expect(screen.getByText(/끌어다 놓으면/)).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: '내보내기'})).not.toBeInTheDocument();
  });

  it('links the CVP logo and the repository', () => {
    render(<App />);
    expect(screen.getByRole('link', {name: 'CVP 홈페이지'})).toHaveAttribute(
      'href',
      'https://www.cvp.run'
    );
    expect(screen.getByRole('link', {name: 'GitHub 저장소'})).toHaveAttribute(
      'href',
      'https://github.com/cvprun/cvp-twin'
    );
  });

  it('switches the language and the theme from the icon menus', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('combobox', {name: '테마'}));
    await user.click(screen.getByRole('option', {name: '어둡게'}));
    expect(document.documentElement).toHaveClass('dark');

    await user.click(screen.getByRole('combobox', {name: '언어'}));
    await user.click(screen.getByRole('option', {name: 'English'}));
    expect(await screen.findByRole('combobox', {name: 'Language'})).toBeInTheDocument();
  });

  it('opens an empty scene in the editor', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', {name: '빈 씬으로 시작'}));

    expect(await screen.findByText('mode:edit')).toBeInTheDocument();
    expect(demoStore.getState().scene?.name).toBe('새 씬');
  });

  it('opens a dropped scene file in the viewer', async () => {
    render(<App />);
    drop(sceneFile('1공장'));

    expect(await screen.findByText('mode:view')).toBeInTheDocument();
    expect(await screen.findByText('씬을 열었습니다: 1공장')).toBeInTheDocument();
    expect(demoStore.getState().scene?.name).toBe('1공장');
  });

  it('tells why a scene file cannot be opened', async () => {
    render(<App />);
    drop(new File(['{"format":"cvp-twin","version":9}'], 'old.twin.json'));

    expect(
      await screen.findByText('이 데모가 모르는 파일 버전입니다: old.twin.json')
    ).toBeInTheDocument();
    expect(demoStore.getState().scene).toBeNull();
  });

  it('asks before replacing a scene with changes that were not exported', async () => {
    const user = userEvent.setup();
    render(<App />);
    drop(sceneFile('처음'));
    await screen.findByText('mode:view');
    writeValues(demoStore, {'belt-1.speed': 1});

    drop(sceneFile('다음'));
    const dialog = await screen.findByRole('dialog', {name: '지금 씬을 닫습니다'});
    await user.click(within(dialog).getByRole('button', {name: '취소'}));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(demoStore.getState().scene?.name).toBe('처음');

    drop(sceneFile('다음'));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {name: '닫고 계속'})
    );
    await waitFor(() => expect(demoStore.getState().scene?.name).toBe('다음'));
  });

  it('asks before a new scene when the editor has unsaved edits', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', {name: '빈 씬으로 시작'}));
    await user.click(await screen.findByRole('button', {name: 'dirty'}));

    await user.click(screen.getByRole('button', {name: '새 씬'}));
    expect(
      await screen.findByRole('dialog', {name: '지금 씬을 닫습니다'})
    ).toBeInTheDocument();
  });

  it('hands a dropped GLB or DXF to the editor, one at a time', async () => {
    render(<App />);
    drop(sceneFile('라인'));
    await screen.findByText('mode:view');

    drop(new File(['glb'], 'press.glb'), new File(['0'], 'plan.dxf'));

    expect(await screen.findByText('mode:edit')).toBeInTheDocument();
    expect(await screen.findByText('import:press.glb')).toBeInTheDocument();
    expect(
      await screen.findByText(
        '가져오기는 한 번에 하나입니다. 다음 파일은 다시 놓으세요: plan.dxf'
      )
    ).toBeInTheDocument();
  });

  it('opens an empty scene for a model dropped on the empty screen', async () => {
    render(<App />);
    drop(new File(['glb'], 'press.glb'));

    expect(await screen.findByText('import:press.glb')).toBeInTheDocument();
    expect(demoStore.getState().scene?.name).toBe('새 씬');
  });

  it('skips files it cannot open', async () => {
    render(<App />);
    drop(new File(['x'], 'notes.txt'));

    expect(
      await screen.findByText('열 수 없는 형식이라 건너뛰었습니다: notes.txt')
    ).toBeInTheDocument();
  });

  it('opens a sample from its card on the empty screen', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (url: string) =>
      url.endsWith('line/line.twin.json')
        ? new Response(await sceneFile('Small production line').text())
        : new Response('', {status: 404})
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);

    await user.click(screen.getByRole('button', {name: /Small production line/}));

    expect(await screen.findByText('mode:view')).toBeInTheDocument();
    expect(demoStore.getState().scene?.name).toBe('Small production line');
    expect(fetchMock).toHaveBeenCalledWith('/samples/line/line.twin.json');
    vi.unstubAllGlobals();
  });

  it('tells when a sample cannot be fetched', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', {status: 500}))
    );
    render(<App />);

    await user.click(screen.getByRole('button', {name: /From a floor plan/}));

    expect(
      await screen.findByText('From a floor plan 견본을 열지 못했습니다.')
    ).toBeInTheDocument();
    expect(demoStore.getState().scene).toBeNull();
    vi.unstubAllGlobals();
  });

  it('picks another sample from the top bar once a scene is open', async () => {
    const user = userEvent.setup();
    render(<App />);
    drop(sceneFile('라인'));
    await screen.findByText('mode:view');

    await user.click(screen.getByRole('button', {name: '견본'}));

    const dialog = await screen.findByRole('dialog', {name: '견본'});
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(3);
    expect(
      within(dialog).getByRole('link', {name: 'floorplan.dxf 받기'})
    ).toHaveAttribute('href', '/samples/floorplan/floorplan.dxf');
  });

  it('exports the scene file and clears the unexported mark', async () => {
    const user = userEvent.setup();
    render(<App />);
    drop(sceneFile('1공장 / 조립'));
    await screen.findByText('mode:view');
    writeValues(demoStore, {'belt-1.speed': 1.5});

    await user.click(screen.getByRole('button', {name: '내보내기'}));

    expect(download).toHaveBeenCalledWith(
      '1공장 조립.twin.json',
      expect.objectContaining({format: 'cvp-twin', channels: {'belt-1.speed': 1.5}})
    );
    expect(demoStore.getState().dirtySinceExport).toBe(false);
    expect(
      await screen.findByText('내보냈습니다: 1공장 조립.twin.json')
    ).toBeInTheDocument();
  });

  it('warns that unsaved editor edits are not exported', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', {name: '빈 씬으로 시작'}));
    await user.click(await screen.findByRole('button', {name: 'dirty'}));

    await user.click(screen.getByRole('button', {name: '내보내기'}));

    expect(
      await screen.findByText('편집기에서 저장하지 않은 변경은 담지 않았습니다.')
    ).toBeInTheDocument();
  });
});
