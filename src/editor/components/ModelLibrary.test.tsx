import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({t: (key: string) => key}),
}));

vi.mock('@/i18n/useTwinI18n', () => ({
  twinNs: 'cvpTwin',
  useTwinI18n: () => ({t: (key: string) => key}),
}));

import ModelLibrary from '@/editor/components/ModelLibrary';
import type {TwinModel} from '@/types/twin';

function model(overrides: Partial<TwinModel> = {}): TwinModel {
  return {
    id: 'm1',
    project_id: 'p1',
    name: 'Hall',
    file_name: 'hall.glb',
    byte_size: 1024 * 1024,
    triangle_count: 1200,
    bbox: {w: 12.4, h: 3.2, d: 8, minY: 0},
    created_by: null,
    created_at: '',
    updated_at: '',
    ...overrides,
  };
}

describe('ModelLibrary', () => {
  // 빈 목록에서 "여기가 무엇을 하는 곳인가" 와 "파일을 옮기면 안 된다" 를 함께
  // 말해야, 파일 브라우저에서 Twin/models 를 지우는 사고를 막을 수 있다.
  it('비어 있으면 안내와 주의를 함께 보인다', () => {
    render(<ModelLibrary models={[]} canAuthor />);

    expect(screen.getByText('model.library.empty')).toBeInTheDocument();
    expect(screen.getByText('model.library.hint')).toBeInTheDocument();
  });

  it('모델 이름을 나열한다', () => {
    render(<ModelLibrary models={[model(), model({id: 'm2', name: 'Booth'})]} />);

    expect(screen.getByText('Hall')).toBeInTheDocument();
    expect(screen.getByText('Booth')).toBeInTheDocument();
  });

  it('배치 버튼이 그 모델을 올려 보낸다', () => {
    const onPlace = vi.fn();
    render(<ModelLibrary models={[model()]} canAuthor onPlace={onPlace} />);

    fireEvent.click(screen.getByLabelText('model.library.place'));

    expect(onPlace).toHaveBeenCalledWith(expect.objectContaining({id: 'm1'}));
  });

  it('가져오기 버튼을 알린다', () => {
    const onImport = vi.fn();
    render(<ModelLibrary models={[]} canAuthor onImport={onImport} />);

    fireEvent.click(screen.getByText('editor.importGlb'));

    expect(onImport).toHaveBeenCalled();
  });

  // 저작 권한이 없는 사람에게 배치·삭제 버튼을 보여 주면, 눌러 본 사람이 이유
  // 모를 서버 오류를 본다(RPC 는 developer 이상을 요구한다).
  it('저작 권한이 없으면 손댈 버튼이 없다', () => {
    render(<ModelLibrary models={[model()]} canAuthor={false} />);

    expect(screen.getByText('Hall')).toBeInTheDocument();
    expect(screen.queryByText('editor.importGlb')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('model.library.place')).not.toBeInTheDocument();
  });
});

/** 메뉴 항목과 확인 버튼이 같은 문구를 쓴다 — 확인 버튼은 늘 마지막이다. */
function lastOf(elements: HTMLElement[]): HTMLElement {
  return elements[elements.length - 1];
}

describe('ModelLibrary — 이름 변경 · 삭제', () => {
  function openMenu(name: string) {
    fireEvent.pointerDown(
      screen.getByLabelText(name),
      new MouseEvent('pointerdown', {bubbles: true})
    );
  }

  it('이름 변경 다이얼로그가 새 이름을 올려 보낸다', async () => {
    const onRename = vi.fn();
    render(<ModelLibrary models={[model()]} canAuthor onRename={onRename} />);

    openMenu('Hall');
    fireEvent.click(await screen.findByText('model.library.rename'));

    const input = await screen.findByLabelText('model.nameLabel');
    fireEvent.change(input, {target: {value: '1층 공장동'}});
    fireEvent.click(screen.getByText('common.save'));

    expect(onRename).toHaveBeenCalledWith(
      expect.objectContaining({id: 'm1'}),
      '1층 공장동'
    );
  });

  // 지우면 그 모델을 놓은 씬이 빈 상자가 된다 — 곧바로 지우지 않는다.
  it('삭제는 먼저 묻고, force 없이 보낸다', async () => {
    const onDelete = vi.fn();
    render(<ModelLibrary models={[model()]} canAuthor onDelete={onDelete} />);

    openMenu('Hall');
    fireEvent.click(await screen.findByText('model.library.delete'));

    const confirm = await screen.findByText('model.library.deleteTitle');
    expect(confirm).toBeInTheDocument();

    fireEvent.click(lastOf(screen.getAllByText('model.library.delete')));

    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({id: 'm1'}), false);
  });

  // 몇 개가 손상되는지 모른 채 강행하게 두지 않는다.
  it('서버가 거절하면 개수를 들고 다시 묻고 force 로 보낸다', () => {
    const onDelete = vi.fn();
    const target = model();
    render(
      <ModelLibrary
        models={[target]}
        canAuthor
        onDelete={onDelete}
        blockedDelete={{model: target, count: 3}}
      />
    );

    expect(screen.getByText('model.library.deleteInUse')).toBeInTheDocument();

    fireEvent.click(lastOf(screen.getAllByText('model.library.delete')));

    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({id: 'm1'}), true);
  });

  // 메뉴 항목이 대화상자를 열면 메뉴가 닫히기 전에 대화상자가 먼저 열린다. Radix 는 열린 층을 한 목록으로
  // 세어 마지막 층이 닫힐 때 body 의 pointer-events 를 되돌린다. 메뉴와 대화상자가 그 목록을 따로 가지면
  // (dismissable-layer 가 두 벌 설치되면) 대화상자가 닫히며 `none` 을 남기고, 페이지 전체가 눌리지 않는다
  // (src/dependencies.test.ts).
  describe('메뉴에서 연 대화상자를 닫으면 페이지를 다시 누를 수 있다', () => {
    // 앞 시험이 남긴 값이 다음 시험의 "원래 값" 이 되지 않게 한다.
    beforeEach(() => {
      document.body.style.pointerEvents = '';
    });

    async function expectPageClickable(role: 'dialog' | 'alertdialog') {
      await waitFor(() => expect(screen.queryByRole(role)).not.toBeInTheDocument());
      expect(document.body.style.pointerEvents).not.toBe('none');
    }

    it('이름을 바꿔 저장한 뒤', async () => {
      render(<ModelLibrary models={[model()]} canAuthor onRename={vi.fn()} />);

      openMenu('Hall');
      fireEvent.click(await screen.findByText('model.library.rename'));
      fireEvent.change(await screen.findByLabelText('model.nameLabel'), {
        target: {value: '1층 공장동'},
      });
      fireEvent.click(screen.getByText('common.save'));

      await expectPageClickable('dialog');
    });

    it('이름 변경을 취소한 뒤', async () => {
      render(<ModelLibrary models={[model()]} canAuthor onRename={vi.fn()} />);

      openMenu('Hall');
      fireEvent.click(await screen.findByText('model.library.rename'));
      await screen.findByLabelText('model.nameLabel');
      fireEvent.click(screen.getByText('common.cancel'));

      await expectPageClickable('dialog');
    });

    it('삭제를 확인한 뒤', async () => {
      render(<ModelLibrary models={[model()]} canAuthor onDelete={vi.fn()} />);

      openMenu('Hall');
      fireEvent.click(await screen.findByText('model.library.delete'));
      await screen.findByText('model.library.deleteTitle');
      fireEvent.click(lastOf(screen.getAllByText('model.library.delete')));

      await expectPageClickable('alertdialog');
    });

    it('삭제를 취소한 뒤', async () => {
      render(<ModelLibrary models={[model()]} canAuthor onDelete={vi.fn()} />);

      openMenu('Hall');
      fireEvent.click(await screen.findByText('model.library.delete'));
      await screen.findByText('model.library.deleteTitle');
      fireEvent.click(screen.getByText('common.cancel'));

      await expectPageClickable('alertdialog');
    });
  });
});
