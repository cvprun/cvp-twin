import {fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import type {TwinCanvasProps} from '@/canvas/TwinCanvas';
import {createTwinEditor, type TwinEditor} from '@/editor/hooks/useTwinEditor';
import TwinSceneEditor from '@/editor/TwinSceneEditor';
import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost, fakeScene} from '@/host/fake-host';
import {createTwinNode} from '@/lib/twin/document';

/**
 * 한 페이지에 편집기를 여럿 그리는 경우. 화면 시험(`TwinSceneEditor.test.tsx`)의 캔버스 대역은 마지막에 그린
 * props 하나만 남기므로, 여기서는 대역이 자기 자리에 노드 이름을 적어 두고 편집기마다 그 자리를 읽는다.
 */
vi.mock('@/canvas/TwinCanvas', async () => {
  const {createElement} = await import('react');
  return {
    default: (props: Partial<TwinCanvasProps>) =>
      createElement('div', {
        'data-testid': 'canvas',
        'data-names': JSON.stringify((props.nodes ?? []).map(node => node.name)),
      }),
  };
});

const NODES = [
  createTwinNode(
    {kind: 'primitive', primitive: 'box', params: {}},
    {id: 'belt-1', name: '컨베이어 1'}
  ),
  createTwinNode(
    {kind: 'primitive', primitive: 'cylinder', params: {}},
    {id: 'lamp-1', name: '경광등', position: [3, 0, 1]}
  ),
];

/** 그 편집기의 캔버스가 그리는 노드 이름. */
function canvasNames(region: HTMLElement): string[] {
  return JSON.parse(within(region).getByTestId('canvas').dataset.names ?? '[]');
}

/** 한 host 위에 같은 씬의 편집기 둘을 그린다. 오른쪽은 단축키를 끈다(D16). */
async function renderTwoEditors(right: {editor?: TwinEditor} = {}) {
  const host = createFakeHost({
    scene: fakeScene({document: {version: 2, units: 'meter', nodes: NODES}}),
  });
  render(
    <TwinHostProvider host={host}>
      <section aria-label="왼쪽">
        <TwinSceneEditor sceneId="scene-1" />
      </section>
      <section aria-label="오른쪽">
        <TwinSceneEditor sceneId="scene-1" hotkeys={false} editor={right.editor} />
      </section>
    </TwinHostProvider>
  );
  const left = screen.getByRole('region', {name: '왼쪽'});
  const rightRegion = screen.getByRole('region', {name: '오른쪽'});
  await waitFor(() => expect(canvasNames(left)).toHaveLength(2));
  await waitFor(() => expect(canvasNames(rightRegion)).toHaveLength(2));
  return {left, right: rightRegion, user: userEvent.setup()};
}

// 편집기 둘을 통째로 그린다. 첫 건은 편집기 모듈을 처음 읽는 시간까지 안는다. 혼자 실행하면 1초 남짓이지만 시험
// 전체와 함께, CPU 를 다른 작업과 나눠 쓰며 실행하면 기본 한도(5초)를 넘는다.
describe('한 페이지의 편집기 둘', {timeout: 20_000}, () => {
  it('한쪽에 놓은 장비는 다른 쪽 캔버스에 없고, 되돌리기도 제 것만 한다', async () => {
    const {left, right, user} = await renderTwoEditors();

    await user.click(within(left).getByRole('button', {name: /벨트 컨베이어/}));

    expect(canvasNames(left)).toEqual(['컨베이어 1', '경광등', '벨트 컨베이어']);
    expect(canvasNames(right)).toEqual(['컨베이어 1', '경광등']);
    expect(within(left).getByText('저장하지 않은 변경')).toBeInTheDocument();
    expect(within(right).queryByText('저장하지 않은 변경')).not.toBeInTheDocument();

    await user.click(within(right).getByRole('button', {name: '실행 취소'}));
    expect(canvasNames(left)).toHaveLength(3);

    await user.click(within(left).getByRole('button', {name: '실행 취소'}));
    expect(canvasNames(left)).toEqual(['컨베이어 1', '경광등']);
  });

  it('단축키는 켠 편집기에만 걸린다', async () => {
    const {left, right, user} = await renderTwoEditors();
    await user.click(within(left).getByText('경광등'));
    await user.click(within(right).getByText('경광등'));

    fireEvent.keyDown(window, {key: 'Delete'});

    expect(canvasNames(left)).toEqual(['컨베이어 1']);
    expect(canvasNames(right)).toEqual(['컨베이어 1', '경광등']);
  });

  it('세션을 주면 그 세션에 씬을 싣고 편집한다', async () => {
    const editor = createTwinEditor();
    const {right, user} = await renderTwoEditors({editor});

    expect(editor.store.getState().nodes.map(node => node.id)).toEqual([
      'belt-1',
      'lamp-1',
    ]);
    expect(editor.store.getState().dirty).toBe(false);

    await user.click(within(right).getByRole('button', {name: /벨트 컨베이어/}));

    expect(editor.store.getState().nodes).toHaveLength(3);
    expect(canvasNames(right)).toHaveLength(3);
  });
});
