import {act, render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, describe, expect, it, vi} from 'vitest';

import type {NodeTransform} from '@/lib/modeler/types';

/** 캔버스가 목이라(jsdom 에 WebGL 이 없다) 변형 · 캡처는 이 손잡이로 직접 일으킨다. */
interface CanvasProbe {
  onTransformStart?: () => void;
  onTransformEnd?: (id: string, transform: NodeTransform) => void;
  onCaptureReady?: (capture: (() => string | null) | null) => void;
}
const {canvas} = vi.hoisted(() => ({canvas: {props: null as CanvasProbe | null}}));

vi.mock('@/components/TwinCanvas', () => ({
  default: (props: CanvasProbe) => {
    canvas.props = props;
    return null;
  },
}));

import TwinSceneEditor, {type TwinSceneEditorProps} from '@/TwinSceneEditor';
import TwinHostProvider from '@/host/HostProvider';
import {
  createFakeHost,
  fakeScene,
  FakeHostError,
  type FakeTwinHostSeed,
} from '@/host/fake-host';
import type {TwinHost} from '@/host/host';
import {createTwinNode, parseTwinDocument} from '@/lib/twin/document';
import {useTwinEditorStore} from '@/store/twin-editor';
import type {TwinBinding} from '@/types/twin';

afterEach(() => {
  useTwinEditorStore.getState().clear();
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

const BINDINGS = [
  {
    id: 'b1',
    nodeId: 'lamp-1',
    slot: 'state',
    kind: 'value',
    key: 'lamp-1.state',
    target: {initial: true, input: {kind: 'toggle'}},
    rules: {},
  },
] as TwinBinding[];

function scene() {
  return fakeScene({
    name: '1공장 조립 라인',
    version: 3,
    document: {version: 2, units: 'meter', nodes: NODES},
    bindings: BINDINGS,
  });
}

/** 편집기를 가짜 host 안에서 그리고 문서가 스토어에 실릴 때까지 기다린다. */
async function renderEditor(
  seed: FakeTwinHostSeed = {},
  overrides: Partial<TwinHost> = {},
  props: Partial<TwinSceneEditorProps> = {}
) {
  canvas.props = null;
  const host = createFakeHost({scene: scene(), ...seed}, overrides);
  const view = render(
    <TwinHostProvider host={host}>
      <TwinSceneEditor sceneId="scene-1" {...props} />
    </TwinHostProvider>
  );
  await waitFor(() => expect(useTwinEditorStore.getState().nodes).toHaveLength(2));
  return {...view, host, user: userEvent.setup()};
}

/** 배치를 하나 바꿔 저장할 거리를 만든다(캔버스 대역이라 스토어를 직접 움직인다). */
function editSomething() {
  act(() => useTwinEditorStore.getState().renameNode('belt-1', '컨베이어 A'));
}

function saveMutation(
  mutateAsync: TwinHost['useSaveDocument'] extends () => infer M
    ? M extends {mutateAsync: infer F}
      ? F
      : never
    : never
) {
  return () => ({mutate: () => {}, mutateAsync, isPending: false});
}

describe('TwinSceneEditor', () => {
  it('문서의 오브젝트를 목록에 싣고 씬 이름을 제목 줄에 둔다', async () => {
    await renderEditor();

    expect(screen.getByText('컨베이어 1')).toBeInTheDocument();
    expect(screen.getByText('경광등')).toBeInTheDocument();
    expect(screen.getByRole('heading', {name: '1공장 조립 라인'})).toBeInTheDocument();
  });

  it('씬을 받지 못하면 없는 씬이 아니라 실패를 보인다', () => {
    const refetch = vi.fn(async () => ({}));
    render(
      <TwinHostProvider
        host={createFakeHost(
          {},
          {
            useScene: () => ({
              data: undefined,
              isLoading: false,
              isError: true,
              error: new Error('down'),
              refetch,
            }),
          }
        )}
      >
        <TwinSceneEditor sceneId="scene-1" />
      </TwinHostProvider>
    );

    expect(screen.getByRole('button', {name: '다시 시도'})).toBeInTheDocument();
    expect(
      screen.queryByText('이 씬은 더 이상 존재하지 않습니다.')
    ).not.toBeInTheDocument();
  });

  it('씬이 없으면 찾을 수 없다고 말한다', () => {
    render(
      <TwinHostProvider host={createFakeHost({scene: null})}>
        <TwinSceneEditor sceneId="scene-1" />
      </TwinHostProvider>
    );

    expect(screen.getByText('이 씬은 더 이상 존재하지 않습니다.')).toBeInTheDocument();
  });

  it('저장은 읽은 버전을 실어 문서를 보내고, 저장하면 바뀜 표시가 걷힌다', async () => {
    const {host, user} = await renderEditor();

    editSomething();
    expect(screen.getByText('저장하지 않은 변경')).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: '저장'}));

    await waitFor(() => expect(host.state.scene?.version).toBe(4));
    expect(
      parseTwinDocument(host.state.scene?.document).map(node => node.name)
    ).toContain('컨베이어 A');
    await waitFor(() =>
      expect(screen.queryByText('저장하지 않은 변경')).not.toBeInTheDocument()
    );
  });

  it('남이 먼저 저장했으면 충돌을 알리고, 덮어쓰기는 지금 버전으로 다시 보낸다', async () => {
    const mutateAsync = vi
      .fn()
      .mockRejectedValueOnce(new FakeHostError('scene_conflict', {version: 7}))
      .mockResolvedValueOnce({version: 8, node_count: 2, updated_at: ''});
    const {user} = await renderEditor({}, {useSaveDocument: saveMutation(mutateAsync)});

    editSomething();
    await user.click(screen.getByRole('button', {name: '저장'}));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('다른 곳에서 이 씬을 먼저 저장했습니다.');
    await user.click(within(alert).getByRole('button', {name: '덮어쓰기'}));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(2));
    expect(mutateAsync.mock.calls[0][0].expectedVersion).toBe(3);
    expect(mutateAsync.mock.calls[1][0].expectedVersion).toBe(7);
  });

  it('충돌 뒤 다시 불러오면 내 변경을 버리고 host 의 씬으로 바꾼다', async () => {
    const mutateAsync = vi
      .fn()
      .mockRejectedValue(new FakeHostError('scene_conflict', {version: 7}));
    const {user} = await renderEditor({}, {useSaveDocument: saveMutation(mutateAsync)});

    editSomething();
    await user.click(screen.getByRole('button', {name: '저장'}));
    const alert = await screen.findByRole('alert');
    await user.click(within(alert).getByRole('button', {name: '다시 불러오기'}));

    await waitFor(() =>
      expect(useTwinEditorStore.getState().nodes.map(node => node.name)).toContain(
        '컨베이어 1'
      )
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('지운 노드의 바인딩은 저장할 때 떨군다', async () => {
    const {host, user} = await renderEditor();

    act(() => {
      useTwinEditorStore.getState().selectNode('lamp-1');
      useTwinEditorStore.getState().removeSelected();
    });
    await user.click(screen.getByRole('button', {name: '저장'}));

    await waitFor(() => expect(host.state.scene?.bindings).toHaveLength(0));
    expect(parseTwinDocument(host.state.scene?.document).map(node => node.id)).toEqual([
      'belt-1',
    ]);
  });

  it('쓸 수 없으면 저장 단추 · 도구 막대가 없다', async () => {
    await renderEditor({writable: false});

    expect(screen.queryByRole('button', {name: '저장'})).not.toBeInTheDocument();
    expect(screen.queryByRole('button', {name: '실행 취소'})).not.toBeInTheDocument();
  });

  it('카탈로그의 장비를 누르면 씬에 놓고, 실행 취소로 되돌린다', async () => {
    const {user} = await renderEditor();

    await user.click(screen.getByRole('button', {name: /벨트 컨베이어/}));
    expect(useTwinEditorStore.getState().nodes).toHaveLength(3);
    // 노드 이름은 빌더의 문구 키가 아니라 지금 언어의 이름이다.
    expect(useTwinEditorStore.getState().nodes[2].name).toBe('벨트 컨베이어');
    expect(screen.getByText('저장하지 않은 변경')).toBeInTheDocument();

    await user.click(screen.getByRole('button', {name: '실행 취소'}));
    expect(useTwinEditorStore.getState().nodes).toHaveLength(2);
  });

  it('목록에서 고르고 캔버스에서 옮긴 것을 실행 취소 · 다시 실행한다', async () => {
    const {user} = await renderEditor();

    await user.click(screen.getByText('컨베이어 1'));
    expect(useTwinEditorStore.getState().selectedIds).toEqual(['belt-1']);

    act(() => {
      canvas.props?.onTransformStart?.();
      canvas.props?.onTransformEnd?.('belt-1', {
        position: [5, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      });
    });
    const moved = () =>
      useTwinEditorStore.getState().nodes.find(node => node.id === 'belt-1')?.position;
    expect(moved()).toEqual([5, 0, 0]);

    await user.click(screen.getByRole('button', {name: '실행 취소'}));
    expect(moved()).toEqual([0, 0, 0]);
    await user.click(screen.getByRole('button', {name: '다시 실행'}));
    expect(moved()).toEqual([5, 0, 0]);
  });

  it('고른 것을 도구 막대로 지운다', async () => {
    const {user} = await renderEditor();

    await user.click(screen.getByText('경광등'));
    // 선택 도구 막대의 삭제(펼친 행의 속성 칸에도 같은 이름의 단추가 있다).
    const [toolbarDelete] = screen.getAllByRole('button', {name: '삭제'});
    await user.click(toolbarDelete);

    expect(useTwinEditorStore.getState().nodes.map(node => node.id)).toEqual([
      'belt-1',
    ]);
  });

  it('바뀜 상태가 바뀔 때마다 onDirtyChange 로 알린다', async () => {
    const onDirtyChange = vi.fn();
    const {user} = await renderEditor({}, {}, {onDirtyChange});
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);

    editSomething();
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);

    await user.click(screen.getByRole('button', {name: '저장'}));
    await waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(false));
  });

  it('바뀐 것이 없으면 곧바로 나가고, 있으면 먼저 묻는다', async () => {
    const onExit = vi.fn();
    const onOpenViewer = vi.fn();
    const {user} = await renderEditor({}, {}, {onExit, onOpenViewer});

    await user.click(screen.getByRole('button', {name: '뷰어'}));
    expect(onOpenViewer).toHaveBeenCalledTimes(1);

    editSomething();
    await user.click(screen.getByRole('button', {name: '나가기'}));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('저장하지 않은 변경이 있습니다');
    expect(onExit).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', {name: '취소'}));
    expect(onExit).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', {name: '나가기'}));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: '저장하지 않고 나가기',
      })
    );
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('onExit · onOpenViewer 가 없으면 그 단추가 없다', async () => {
    await renderEditor();

    expect(screen.queryByRole('button', {name: '나가기'})).not.toBeInTheDocument();
    expect(screen.queryByRole('button', {name: '뷰어'})).not.toBeInTheDocument();
  });

  it('저장할 때 캔버스를 찍어 host 의 썸네일로 올린다', async () => {
    const {host, user} = await renderEditor();
    act(() => canvas.props?.onCaptureReady?.(() => 'data:image/webp;base64,AA=='));

    editSomething();
    await user.click(screen.getByRole('button', {name: '저장'}));

    await waitFor(() =>
      expect(host.state.thumbnails['scene-1']).toBe('data:image/webp;base64,AA==')
    );
  });

  describe('바깥에서 받은 파일(importFile)', () => {
    it('GLB 를 받으면 모델 가져오기 대화상자를 그 파일로 연다', async () => {
      const file = new File(['not a glb'], 'press.glb');
      await renderEditor({}, {}, {importFile: file});

      const dialog = await screen.findByRole('dialog', {name: 'GLB 모델 가져오기'});
      // 검사가 그 파일로 돌았다(GLB 가 아닌 내용이라 거절 사유가 보인다).
      expect(
        await within(dialog).findByText('glTF 2.0 바이너리가 아닙니다.')
      ).toBeInTheDocument();
    });

    it('DXF 를 받으면 평면도 가져오기 대화상자를 연다', async () => {
      await renderEditor({}, {}, {importFile: new File(['0\nEOF\n'], 'plan.dxf')});

      expect(
        await screen.findByRole('dialog', {name: '평면도 가져오기'})
      ).toBeInTheDocument();
    });

    it('쓸 수 없거나 모델 묶음이 없으면 GLB 를 무시한다', async () => {
      const file = new File(['x'], 'press.glb');
      const {unmount} = await renderEditor({writable: false}, {}, {importFile: file});
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      unmount();

      await renderEditor({}, {models: undefined}, {importFile: file});
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('선택 묶음이 없을 때', () => {
    it('모델 묶음이 없으면 올린 모델 탭이 없다', async () => {
      await renderEditor({}, {models: undefined});

      expect(screen.getByRole('tab', {name: '카탈로그'})).toBeInTheDocument();
      expect(screen.queryByRole('tab', {name: '올린 모델'})).not.toBeInTheDocument();
    });

    it('썸네일 묶음이 없어도 저장한다(찍지 않는다)', async () => {
      const {host, user} = await renderEditor({}, {thumbnail: undefined});
      const capture = vi.fn(() => 'data:image/webp;base64,AA==');
      act(() => canvas.props?.onCaptureReady?.(capture));

      editSomething();
      await user.click(screen.getByRole('button', {name: '저장'}));

      await waitFor(() => expect(host.state.scene?.version).toBe(4));
      expect(capture).not.toHaveBeenCalled();
    });
  });
});
