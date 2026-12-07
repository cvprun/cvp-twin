import {fireEvent, render, screen, within} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';

import {createTwinNode} from '@/lib/twin/document';
import SceneTree from '@/components/editor/SceneTree';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({t: (key: string) => key}),
}));

// 환경 카테고리 빌더는 Phase 1 에서 들어온다. 트리가 보는 것은 카테고리 하나뿐이다.
vi.mock('@/lib/twin/environment', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/twin/environment')>();
  return {
    ...actual,
    isEnvironmentNode: (node: {source: {kind: string; builderId?: string}}) =>
      node.source.kind === 'parametric' && node.source.builderId === 'test-sky',
  };
});

const nodes = [
  createTwinNode({kind: 'asset', slug: 'press'}, {id: 'a', name: 'Press'}),
  createTwinNode(
    {kind: 'parametric', builderId: 'pallet', params: {}},
    {id: 'b', name: 'Pallet', visible: false, locked: true}
  ),
];

const renderDetails = (node: {name: string}) => <p>{`DETAILS ${node.name}`}</p>;

describe('SceneTree', () => {
  it('노드 이름을 나열한다', () => {
    render(<SceneTree nodes={nodes} />);

    expect(screen.getByText('Press')).toBeInTheDocument();
    expect(screen.getByText('Pallet')).toBeInTheDocument();
  });

  it('비어 있으면 안내를 보인다', () => {
    render(<SceneTree nodes={[]} />);

    expect(screen.getByText('editor.emptyScene')).toBeInTheDocument();
  });

  it('클릭하면 수정키 여부와 함께 알린다', () => {
    const onSelect = vi.fn();
    render(<SceneTree nodes={nodes} onSelect={onSelect} />);

    fireEvent.click(screen.getByText('Press'), {shiftKey: true});

    expect(onSelect).toHaveBeenCalledWith('a', true);
  });

  // 목록이 없으면 숨긴 노드는 다시 켤 방법이 사라진다.
  it('숨긴 노드도 목록에 남아 다시 켤 수 있다', () => {
    const onToggleVisible = vi.fn();
    render(<SceneTree nodes={nodes} onToggleVisible={onToggleVisible} />);

    fireEvent.click(screen.getByLabelText('editor.show'));

    expect(onToggleVisible).toHaveBeenCalledWith('b');
  });

  it('행의 잠금 단추로 잠금을 바꾼다', () => {
    const onToggleLocked = vi.fn();
    render(<SceneTree nodes={nodes} onToggleLocked={onToggleLocked} />);

    fireEvent.click(screen.getByLabelText('editor.unlock'));

    expect(onToggleLocked).toHaveBeenCalledWith('b');
  });
});

describe('SceneTree — 행 아래 상세', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('상세를 그리지 않으면 접기 단추가 없다', () => {
    render(<SceneTree nodes={nodes} />);

    expect(screen.queryByLabelText('editor.showDetails')).not.toBeInTheDocument();
  });

  it('펼친 행 아래에만 상세를 그린다', () => {
    render(
      <SceneTree nodes={nodes} unfoldedIds={['a']} renderDetails={renderDetails} />
    );

    expect(screen.getByText('DETAILS Press')).toBeInTheDocument();
    expect(screen.queryByText('DETAILS Pallet')).not.toBeInTheDocument();
    expect(screen.getByLabelText('editor.hideDetails')).toHaveAttribute(
      'aria-expanded',
      'true'
    );
  });

  // 펼치기는 고르기와 별개다 — 다른 노드를 고른 채로 이 행의 속성을 볼 수 있다.
  it('화살표는 고르지 않고 펼침만 바꾼다', () => {
    const onSelect = vi.fn();
    const onToggleUnfold = vi.fn();
    render(
      <SceneTree
        nodes={nodes}
        renderDetails={renderDetails}
        onSelect={onSelect}
        onToggleUnfold={onToggleUnfold}
      />
    );

    fireEvent.click(screen.getAllByLabelText('editor.showDetails')[1]);

    expect(onToggleUnfold).toHaveBeenCalledWith('b');
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('더블클릭하면 그 노드만 고르고 펼친다', () => {
    const onSelect = vi.fn();
    const onToggleUnfold = vi.fn();
    render(
      <SceneTree
        nodes={nodes}
        renderDetails={renderDetails}
        onSelect={onSelect}
        onToggleUnfold={onToggleUnfold}
      />
    );

    fireEvent.doubleClick(screen.getByText('Press'));

    expect(onSelect).toHaveBeenLastCalledWith('a', false);
    expect(onToggleUnfold).toHaveBeenCalledWith('a');
  });

  // 접기는 화살표로만 한다. 더블클릭이 접기까지 하면 숫자를 고치러 들어가다 닫힌다.
  it('이미 펼친 행을 더블클릭해도 접지 않는다', () => {
    const onToggleUnfold = vi.fn();
    render(
      <SceneTree
        nodes={nodes}
        unfoldedIds={['a']}
        renderDetails={renderDetails}
        onToggleUnfold={onToggleUnfold}
      />
    );

    fireEvent.doubleClick(screen.getByText('Press'));

    expect(onToggleUnfold).not.toHaveBeenCalled();
  });

  it('행의 단추를 더블클릭해도 고르거나 펼치지 않는다', () => {
    const onSelect = vi.fn();
    const onToggleUnfold = vi.fn();
    render(
      <SceneTree
        nodes={nodes}
        renderDetails={renderDetails}
        onSelect={onSelect}
        onToggleUnfold={onToggleUnfold}
        onToggleVisible={vi.fn()}
      />
    );

    fireEvent.doubleClick(screen.getByLabelText('editor.show'));

    expect(onSelect).not.toHaveBeenCalled();
    expect(onToggleUnfold).not.toHaveBeenCalled();
  });

  // 도면 하나를 가져오면 벽만 수백 개다 — 캔버스에서 고른 노드를 목록에서 찾아
  // 내려가게 할 수는 없다.
  it('고른 노드의 행이 목록 밖이면 그 행으로 옮긴다', () => {
    mockRects({viewport: [0, 100], row: [200, 230]});
    const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView');
    const {rerender} = render(<SceneTree nodes={nodes} selectedIds={[]} />);
    expect(scrollIntoView).not.toHaveBeenCalled();

    rerender(<SceneTree nodes={nodes} selectedIds={['b']} />);

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).toHaveBeenCalledWith({block: 'start'});
    expect(scrollIntoView.mock.contexts[0]).toHaveTextContent('Pallet');
  });

  // 펼친 본문까지 보이게 하려고 옮기면 목록이 튀어 위쪽 행이 가려진다.
  it('고른 노드의 행이 이미 보이면 옮기지 않는다', () => {
    mockRects({viewport: [0, 100], row: [40, 70]});
    const scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView');
    const {rerender} = render(<SceneTree nodes={nodes} selectedIds={[]} />);

    rerender(<SceneTree nodes={nodes} selectedIds={['b']} />);

    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});

/** 목록 뷰포트와 행 머리줄의 세로 범위를 정한다(jsdom 은 배치를 계산하지 않는다). */
function mockRects({
  viewport,
  row,
}: {
  viewport: [number, number];
  row: [number, number];
}) {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: Element
  ) {
    const [top, bottom] =
      this.getAttribute('data-testid') === 'scene-tree-viewport' ? viewport : row;
    return {
      top,
      bottom,
      left: 0,
      right: 100,
      width: 100,
      height: bottom - top,
      x: 0,
      y: top,
      toJSON: () => ({}),
    } as DOMRect;
  });
}

describe('SceneTree — 데이터 연결 배지', () => {
  it('바인딩이 있는 노드에만 개수를 단다', () => {
    render(
      <SceneTree
        nodes={nodes}
        bindingSummary={new Map([['a', {count: 2, incomplete: false}]])}
      />
    );

    const badge = screen.getByRole('img', {name: 'editor.bindingBadge'});
    expect(badge).toHaveTextContent('2');
    expect(screen.getAllByRole('img', {name: /editor\.bindingBadge/})).toHaveLength(1);
  });

  it('빈 칸이 남은 바인딩이 있으면 그 사실을 이름에 싣는다', () => {
    render(
      <SceneTree
        nodes={nodes}
        bindingSummary={new Map([['b', {count: 1, incomplete: true}]])}
      />
    );

    const row = screen.getByText('Pallet').closest('li') as HTMLElement;
    expect(
      within(row).getByRole('img', {name: 'editor.bindingBadgeIncomplete'})
    ).toHaveTextContent('1');
  });
});

describe('SceneTree — 환경 노드', () => {
  // 환경은 설비가 아니라 배경이다. 목록에서 갈려야 "무엇을 지우면 원래 화면으로
  // 돌아가는가" 가 보인다.
  it('환경 노드는 소스 배지 대신 아이콘을 단다', () => {
    const sky = createTwinNode(
      {kind: 'parametric', builderId: 'test-sky', params: {}},
      {id: 'sky', name: 'Sky'}
    );
    render(<SceneTree nodes={[...nodes, sky]} />);

    expect(screen.getByLabelText('category.environment')).toBeInTheDocument();
    // 설비 두 개는 배지를 유지한다(A · B).
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getByText('B')).toBeInTheDocument();
  });
});

describe('SceneTree — 프로젝트 모델', () => {
  // 카탈로그 에셋(A)과 갈려야 "이 노드가 우리가 올린 파일" 임을 안다 — 그 파일을
  // 파일 브라우저에서 지우면 노드가 자리 표시가 된다.
  it('프로젝트 모델은 M 배지를 단다', () => {
    const model = createTwinNode(
      {kind: 'model', modelId: 'm1', key: 'Twin/models/abc/hall.glb'},
      {id: 'm', name: 'Hall'}
    );
    render(<SceneTree nodes={[...nodes, model]} />);

    expect(screen.getByText('M')).toBeInTheDocument();
    expect(screen.getByText('Hall')).toBeInTheDocument();
  });
});
