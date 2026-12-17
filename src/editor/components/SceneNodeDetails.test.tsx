import {fireEvent, render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import SceneNodeDetails from '@/editor/components/SceneNodeDetails';
import {createTwinNode} from '@/lib/twin/document';

const NODE = createTwinNode(
  {kind: 'primitive', primitive: 'box', params: {}},
  {id: 'belt-1', name: '컨베이어 1', position: [1, 0, 2]}
);

describe('SceneNodeDetails', () => {
  it('속성 칸의 편집을 그 노드의 id 와 함께 알린다', async () => {
    const onRename = vi.fn();
    const onDelete = vi.fn();
    render(<SceneNodeDetails node={NODE} onRename={onRename} onDelete={onDelete} />);
    const user = userEvent.setup();

    fireEvent.change(screen.getByLabelText('이름'), {target: {value: '벨트'}});
    await user.click(screen.getByRole('button', {name: '삭제'}));

    expect(onRename).toHaveBeenCalledWith('belt-1', '벨트');
    expect(onDelete).toHaveBeenCalledWith('belt-1');
  });

  // 저장된 문서의 빌더 id 가 객체의 프로토타입 키여도 모르는 빌더처럼 그린다(던지지 않는다).
  it('빌더 id 가 프로토타입 키인 노드도 그린다', () => {
    const odd = createTwinNode(
      {kind: 'parametric', builderId: 'constructor', params: {}},
      {id: 'odd', name: '이상한 노드'}
    );

    render(<SceneNodeDetails node={odd} />);

    expect(screen.getByLabelText('이름')).toHaveValue('이상한 노드');
  });

  it('onDelete 가 없으면 삭제 단추가 없다', () => {
    render(<SceneNodeDetails node={NODE} />);

    expect(screen.queryByRole('button', {name: '삭제'})).not.toBeInTheDocument();
  });

  it('데이터 연결 탭에서 이 노드의 바인딩을 고친다', async () => {
    const onBindingsChange = vi.fn();
    render(
      <SceneNodeDetails
        node={NODE}
        tab="bindings"
        bindings={[]}
        onBindingsChange={onBindingsChange}
      />
    );

    await userEvent.setup().click(screen.getByRole('button', {name: '추가'}));

    expect(onBindingsChange).toHaveBeenCalledWith([
      expect.objectContaining({nodeId: 'belt-1'}),
    ]);
    expect(within(screen.getByRole('tablist')).getAllByRole('tab')).toHaveLength(2);
  });
});
