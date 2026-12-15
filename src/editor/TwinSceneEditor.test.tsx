import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, describe, expect, it, vi} from 'vitest';

import TwinSceneEditor, {type TwinSceneEditorProps} from '@/editor/TwinSceneEditor';
import type {TwinCanvasProps, TwinViewApi} from '@/canvas/TwinCanvas';
import TwinHostProvider from '@/host/HostProvider';
import {
  createFakeHost,
  fakeScene,
  FakeHostError,
  type FakeTwinHostSeed,
} from '@/host/fake-host';
import type {TwinHost} from '@/host/host';
import type {NodeTransform, Vec3} from '@/lib/modeler/types';
import {createTwinNode, parseTwinDocument, type TwinNode} from '@/lib/twin/document';
import {nodeTransformFromCamera} from '@/lib/twin/view-camera';
import type {TwinBinding, TwinModel, TwinSceneDetail} from '@/types/twin';

/**
 * 캔버스가 목이라(jsdom 에 WebGL 이 없다) 변형 · 선택 · 캡처는 이 손잡이로 직접 일으키고, 편집 상태는 대역이 받은
 * props 로 읽는다. `history` 는 마운트 뒤 대역이 받은 props 를 차례로 남긴다. `handle` 은 대역이 `ref` 로 주는 캔버스
 * 핸들이다(처음에는 렌더러가 서기 전과 같다).
 */
type CanvasProbe = Partial<TwinCanvasProps>;
type HandleProbe = {
  view: TwinViewApi | null;
  capture: () => string | null;
  immersive: null;
};
const {canvas} = vi.hoisted(() => ({
  canvas: {
    props: null as CanvasProbe | null,
    history: [] as CanvasProbe[],
    handle: {view: null, capture: () => null, immersive: null} as HandleProbe,
  },
}));

vi.mock('@/canvas/TwinCanvas', async () => {
  const {useImperativeHandle} = await import('react');
  return {
    default: function TwinCanvasDouble(props: CanvasProbe) {
      canvas.props = props;
      canvas.history.push(props);
      useImperativeHandle(props.ref, () => canvas.handle);
      return null;
    },
  };
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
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

const MODEL: TwinModel = {
  id: 'model-1',
  project_id: 'project-1',
  name: '프레스',
  file_name: 'press.glb',
  byte_size: 2048,
  triangle_count: 1200,
  bbox: {w: 2, d: 1, h: 3, minY: -0.5},
  created_by: null,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

/** 드래그 한 번으로 `belt-1` 을 옮긴 자리. */
const MOVED: NodeTransform = {
  position: [5, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
};

function scene(overrides: Partial<TwinSceneDetail> = {}) {
  return fakeScene({
    name: '1공장 조립 라인',
    version: 3,
    document: {version: 2, units: 'meter', nodes: NODES},
    bindings: BINDINGS,
    ...overrides,
  });
}

/** 기본 노드에 `extra` 를 더한 씬. */
function sceneWith(extra: TwinNode[]) {
  return scene({document: {version: 2, units: 'meter', nodes: [...NODES, ...extra]}});
}

/** 편집기를 가짜 host 안에서 그리고 문서의 노드가 캔버스에 실릴 때까지 기다린다. */
async function renderEditor(
  seed: FakeTwinHostSeed = {},
  overrides: Partial<TwinHost> = {},
  props: Partial<TwinSceneEditorProps> = {}
) {
  canvas.props = null;
  canvas.history = [];
  canvas.handle = {view: null, capture: () => null, immersive: null};
  const host = createFakeHost({scene: scene(), ...seed}, overrides);
  const count = seed.scene ? parseTwinDocument(seed.scene.document).length : 2;
  const view = render(
    <TwinHostProvider host={host}>
      <TwinSceneEditor sceneId="scene-1" {...props} />
    </TwinHostProvider>
  );
  await waitFor(() => expect(canvas.props?.nodes).toHaveLength(count));
  return {...view, host, user: userEvent.setup()};
}

/** 지금 캔버스가 그리는 노드. */
function canvasNodes(): readonly TwinNode[] {
  return canvas.props?.nodes ?? [];
}

function canvasNode(id: string): TwinNode | undefined {
  return canvasNodes().find(node => node.id === id);
}

/** 캔버스에서 노드를 고른다(`additive` 는 Shift · Ctrl 클릭). */
function pick(id: string | null, additive = false) {
  act(() => canvas.props?.onSelect?.(id, additive));
}

/** 캔버스의 짐벌로 노드 하나를 끌어 옮긴다(드래그 한 번). */
function drag(id: string, transform: NodeTransform) {
  act(() => {
    canvas.props?.onTransformStart?.(id);
    canvas.props?.onTransformEnd?.(id, transform);
  });
}

/** 배치를 하나 바꿔 저장할 거리를 만든다(`belt-1` 을 끌어 옮긴다). */
function editSomething() {
  drag('belt-1', MOVED);
}

/** 오브젝트 목록에서 그 노드의 행. */
function treeRow(name: string): HTMLElement {
  const row = screen.getByText(name).closest('li');
  if (!row) {
    throw new Error(`목록에 ${name} 행이 없다`);
  }
  return row;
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

/** 창의 `beforeunload` 를 일으키고 막혔는가를 돌려준다. */
function beforeUnloadBlocked(): boolean {
  const event = new Event('beforeunload', {cancelable: true});
  window.dispatchEvent(event);
  return event.defaultPrevented;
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
      parseTwinDocument(host.state.scene?.document).find(node => node.id === 'belt-1')
        ?.position
    ).toEqual([5, 0, 0]);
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

    await waitFor(() => expect(canvasNode('belt-1')?.position).toEqual([0, 0, 0]));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('지운 노드의 바인딩은 저장할 때 떨군다', async () => {
    const {host, user} = await renderEditor();

    pick('lamp-1');
    // 선택 도구 막대의 삭제(펼친 행의 속성 칸에도 같은 이름의 단추가 있다).
    const [toolbarDelete] = screen.getAllByRole('button', {name: '삭제'});
    await user.click(toolbarDelete);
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
    expect(canvasNodes()).toHaveLength(3);
    // 노드 이름은 빌더의 문구 키가 아니라 지금 언어의 이름이다.
    expect(canvasNodes()[2].name).toBe('벨트 컨베이어');
    expect(screen.getByText('저장하지 않은 변경')).toBeInTheDocument();

    await user.click(screen.getByRole('button', {name: '실행 취소'}));
    expect(canvasNodes()).toHaveLength(2);
  });

  it('목록에서 고르고 캔버스에서 옮긴 것을 실행 취소 · 다시 실행한다', async () => {
    const {user} = await renderEditor();

    await user.click(screen.getByText('컨베이어 1'));
    expect(canvas.props?.selectedIds).toEqual(['belt-1']);

    drag('belt-1', MOVED);
    expect(canvasNode('belt-1')?.position).toEqual([5, 0, 0]);

    await user.click(screen.getByRole('button', {name: '실행 취소'}));
    expect(canvasNode('belt-1')?.position).toEqual([0, 0, 0]);
    await user.click(screen.getByRole('button', {name: '다시 실행'}));
    expect(canvasNode('belt-1')?.position).toEqual([5, 0, 0]);
  });

  it('고른 것을 도구 막대로 지운다', async () => {
    const {user} = await renderEditor();

    await user.click(screen.getByText('경광등'));
    // 선택 도구 막대의 삭제(펼친 행의 속성 칸에도 같은 이름의 단추가 있다).
    const [toolbarDelete] = screen.getAllByRole('button', {name: '삭제'});
    await user.click(toolbarDelete);

    expect(canvasNodes().map(node => node.id)).toEqual(['belt-1']);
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
    canvas.handle.capture = () => 'data:image/webp;base64,AA==';

    editSomething();
    await user.click(screen.getByRole('button', {name: '저장'}));

    await waitFor(() =>
      expect(host.state.thumbnails['scene-1']).toBe('data:image/webp;base64,AA==')
    );
  });

  // 편집기를 닫을 때 앞 씬의 설비를 남겨 두면, 다음에 연 씬의 첫 프레임에 함께 그려진다.
  it('편집기를 닫고 다시 그리면 앞의 노드가 남지 않는다', async () => {
    const first = await renderEditor();
    await first.user.click(screen.getByRole('button', {name: /벨트 컨베이어/}));
    expect(canvasNodes()).toHaveLength(3);
    first.unmount();

    await renderEditor();

    const drawn = new Set(
      canvas.history.flatMap(props => (props.nodes ?? []).map(node => node.id))
    );
    expect([...drawn].sort()).toEqual(['belt-1', 'lamp-1']);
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

  describe('화면 그림 목록을 읽는 때', () => {
    /** 화면 그림 목록 읽기가 받은 인자를 차례로 남기는 host 조각. */
    function countedScreenImages() {
      const base = createFakeHost();
      const useList = vi.fn(base.screenImages!.useScreenImages);
      const enabledCalls = () =>
        useList.mock.calls.map(([options]) => options?.enabled);
      return {
        enabledCalls,
        screenImages: {...base.screenImages!, useScreenImages: useList},
      };
    }

    it('열었을 때는 읽지 않고, 노드를 처음 펼칠 때 읽기 시작해 다시 접어도 끄지 않는다', async () => {
      const {enabledCalls, screenImages} = countedScreenImages();
      const {user} = await renderEditor({}, {screenImages});

      expect(enabledCalls().length).toBeGreaterThan(0);
      expect(new Set(enabledCalls())).toEqual(new Set([false]));

      pick('belt-1');
      expect(screen.getAllByRole('button', {name: '속성 접기'})).toHaveLength(1);
      expect(enabledCalls().at(-1)).toBe(true);
      const opened = enabledCalls().length;

      await user.click(screen.getByRole('button', {name: '속성 접기'}));
      expect(screen.queryByRole('button', {name: '속성 접기'})).not.toBeInTheDocument();
      pick(null);

      expect(enabledCalls().length).toBeGreaterThan(opened);
      expect(new Set(enabledCalls().slice(opened))).toEqual(new Set([true]));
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
      canvas.handle.capture = capture;

      editSomething();
      await user.click(screen.getByRole('button', {name: '저장'}));

      await waitFor(() => expect(host.state.scene?.version).toBe(4));
      expect(capture).not.toHaveBeenCalled();
    });
  });

  describe('회귀 기준선', () => {
    it('바인딩을 더하면 바뀜으로 알리고, 저장은 놓인 노드의 바인딩만 보내고 표시를 걷는다', async () => {
      const ghost = {...BINDINGS[0], id: 'b9', nodeId: 'gone-1', key: 'gone-1.state'};
      const onDirtyChange = vi.fn();
      const {host, user} = await renderEditor(
        {scene: scene({bindings: [...BINDINGS, ghost] as TwinBinding[]})},
        {},
        {onDirtyChange}
      );
      expect(screen.queryByText('저장하지 않은 변경')).not.toBeInTheDocument();

      pick('lamp-1');
      await user.click(
        within(treeRow('경광등')).getByRole('tab', {name: /데이터 연결/})
      );
      await user.click(screen.getByRole('button', {name: '추가'}));

      expect(screen.getByText('저장하지 않은 변경')).toBeInTheDocument();
      expect(onDirtyChange).toHaveBeenLastCalledWith(true);

      await user.click(screen.getByRole('button', {name: '저장'}));

      await waitFor(() =>
        expect(
          host.state.scene?.bindings.map(binding => [binding.nodeId, binding.slot])
        ).toEqual([
          ['lamp-1', 'state'],
          ['lamp-1', 'speed'],
        ])
      );
      await waitFor(() =>
        expect(screen.queryByText('저장하지 않은 변경')).not.toBeInTheDocument()
      );
      expect(onDirtyChange).toHaveBeenLastCalledWith(false);
    });

    it('미완성 바인딩이 있으면 문서를 저장하지 않고 띠에 알린다', async () => {
      const incomplete = {...BINDINGS[0], target: {}} as TwinBinding;
      const {host, user} = await renderEditor({scene: scene({bindings: [incomplete]})});

      editSomething();
      await user.click(screen.getByRole('button', {name: '저장'}));

      expect(
        await screen.findByText(
          '데이터 연결에 빈 칸이나 틀린 별칭 키가 있어 저장하지 않았습니다. 표시된 오브젝트를 확인하세요.'
        )
      ).toBeInTheDocument();
      expect(host.state.scene?.version).toBe(3);
      expect(screen.getByText('저장하지 않은 변경')).toBeInTheDocument();
    });

    // 바인딩은 되돌리기 기록 밖이다. 잘못 놓은 설비 하나를 되돌리다 데이터 연결까지 잃으면 안 된다.
    it('배치를 되돌려도 바인딩은 남는다', async () => {
      const {user} = await renderEditor();

      editSomething();
      pick('lamp-1');
      await user.click(
        within(treeRow('경광등')).getByRole('tab', {name: /데이터 연결/})
      );
      await user.click(screen.getByRole('button', {name: '추가'}));
      expect(screen.getByRole('img', {name: '데이터 연결 2개'})).toBeInTheDocument();

      await user.click(screen.getByRole('button', {name: '실행 취소'}));

      expect(canvasNode('belt-1')?.position).toEqual([0, 0, 0]);
      expect(screen.getByRole('img', {name: '데이터 연결 2개'})).toBeInTheDocument();
      expect(screen.getByText('저장하지 않은 변경')).toBeInTheDocument();
    });

    it('도구 막대의 변형 단추와 스냅 단추가 캔버스의 모드를 바꾼다', async () => {
      const {user} = await renderEditor();
      expect(canvas.props?.transformMode).toBe('translate');
      expect(canvas.props?.snap).toBe(true);

      await user.click(screen.getByRole('button', {name: '회전'}));
      expect(canvas.props?.transformMode).toBe('rotate');
      expect(screen.getByRole('button', {name: '회전'})).toHaveAttribute(
        'aria-pressed',
        'true'
      );

      await user.click(screen.getByRole('button', {name: '크기 조절'}));
      expect(canvas.props?.transformMode).toBe('scale');

      await user.click(screen.getByRole('button', {name: '이동'}));
      expect(canvas.props?.transformMode).toBe('translate');

      await user.click(screen.getByRole('button', {name: '스냅'}));
      expect(canvas.props?.snap).toBe(false);
      await user.click(screen.getByRole('button', {name: '스냅'}));
      expect(canvas.props?.snap).toBe(true);
    });

    it('선택 도구 막대의 복제 · 바닥에 앉히기 · 정렬은 각각 되돌리기 한 칸이다', async () => {
      const {user} = await renderEditor();
      const undo = () => user.click(screen.getByRole('button', {name: '실행 취소'}));

      pick('belt-1');
      await user.click(screen.getByRole('button', {name: '복제'}));
      expect(canvasNodes()).toHaveLength(3);
      expect(canvasNodes()[2]).toMatchObject({
        name: '컨베이어 1 copy',
        position: [0.5, 0, 0.5],
      });
      await undo();
      expect(canvasNodes().map(node => node.id)).toEqual(['belt-1', 'lamp-1']);

      // 기준은 마지막에 고른 노드(경광등, [3, 0, 1])다.
      pick('belt-1');
      pick('lamp-1', true);
      expect(canvas.props?.selectedIds).toEqual(['belt-1', 'lamp-1']);
      await user.click(screen.getByRole('button', {name: 'X축 정렬'}));
      expect(canvasNode('belt-1')?.position).toEqual([3, 0, 0]);
      await undo();
      expect(canvasNode('belt-1')?.position).toEqual([0, 0, 0]);

      await user.click(screen.getByRole('button', {name: 'Z축 정렬'}));
      expect(canvasNode('belt-1')?.position).toEqual([0, 0, 1]);
      await undo();
      expect(canvasNode('belt-1')?.position).toEqual([0, 0, 0]);

      drag('belt-1', {...MOVED, position: [0, 2, 0]});
      pick('belt-1');
      await user.click(screen.getByRole('button', {name: '바닥에 앉히기'}));
      expect(canvasNode('belt-1')?.position).toEqual([0, 0, 0]);
      await undo();
      expect(canvasNode('belt-1')?.position).toEqual([0, 2, 0]);
    });

    it('캔버스에서 하나를 고르면 그 행을 펼치고, 둘을 고르면 펼침을 두고, 고른 서브탭은 행을 바꿔도 남는다', async () => {
      const {user} = await renderEditor();
      expect(screen.queryByRole('button', {name: '속성 접기'})).not.toBeInTheDocument();

      pick('belt-1');
      expect(screen.getAllByRole('button', {name: '속성 접기'})).toHaveLength(1);
      expect(within(treeRow('컨베이어 1')).getByLabelText('이름')).toHaveValue(
        '컨베이어 1'
      );

      pick('lamp-1', true);
      expect(screen.getAllByRole('button', {name: '속성 접기'})).toHaveLength(1);
      expect(
        within(treeRow('컨베이어 1')).getByRole('button', {name: '속성 접기'})
      ).toBeInTheDocument();

      await user.click(
        within(treeRow('컨베이어 1')).getByRole('tab', {name: /데이터 연결/})
      );
      pick('lamp-1');

      const lampRow = treeRow('경광등');
      expect(screen.getAllByRole('button', {name: '속성 접기'})).toHaveLength(1);
      expect(within(lampRow).getByRole('tab', {name: /데이터 연결/})).toHaveAttribute(
        'aria-selected',
        'true'
      );
      expect(within(lampRow).getByRole('textbox', {name: '채널'})).toHaveValue('state');
    });

    it('벽 그리기는 두 점으로 벽 하나를 세우고, Esc 는 그리는 중일 때만 가로챈다', async () => {
      const {user} = await renderEditor();
      // 그리는 중이 아니면 Esc 를 막지 않는다(대화상자가 닫혀야 한다).
      expect(fireEvent.keyDown(window, {key: 'Escape'})).toBe(true);

      pick('belt-1');
      await user.click(screen.getByRole('button', {name: '벽 그리기'}));
      expect(canvas.props?.drawMode).toBe(true);
      expect(screen.getByRole('button', {name: '벽 그리기'})).toHaveAttribute(
        'aria-pressed',
        'true'
      );

      fireEvent.change(screen.getByLabelText('높이'), {target: {value: '4'}});
      fireEvent.change(screen.getByLabelText('두께'), {target: {value: '0.2'}});
      act(() => canvas.props?.onDrawPick?.([0, 0, 0], {shiftKey: false}));
      act(() => canvas.props?.onDrawPick?.([0, 0, 4], {shiftKey: false}));

      expect(canvasNodes()).toHaveLength(3);
      expect(canvasNodes()[2]).toMatchObject({
        position: [0, 0, 2],
        rotation: [0, -90, 0],
        source: {
          kind: 'parametric',
          builderId: 'interior-wall',
          params: {length: 4, height: 4, thickness: 0.2},
        },
      });

      expect(fireEvent.keyDown(window, {key: 'Escape'})).toBe(false);
      expect(canvas.props?.drawMode).toBe(false);
      expect(fireEvent.keyDown(window, {key: 'Escape'})).toBe(true);

      await user.click(screen.getByRole('button', {name: 'DXF 가져오기'}));
      expect(
        await screen.findByRole('dialog', {name: '평면도 가져오기'})
      ).toBeInTheDocument();
      await user.keyboard('{Escape}');
      await waitFor(() =>
        expect(
          screen.queryByRole('dialog', {name: '평면도 가져오기'})
        ).not.toBeInTheDocument()
      );
    });

    it('평면도 이미지를 깔고 폭을 바꾸면 깊이가 비율로 따라오고, 다시 누르면 걷고 주소를 푼다', async () => {
      class FakeImage {
        width = 400;
        height = 200;
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        private url = '';
        get src() {
          return this.url;
        }
        set src(url: string) {
          this.url = url;
          this.onload?.();
        }
      }
      vi.stubGlobal('Image', FakeImage);
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:underlay');
      const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
      const {container, user} = await renderEditor();
      const input = container.querySelector<HTMLInputElement>(
        'input[type="file"][accept="image/*"]'
      );
      if (!input) {
        throw new Error('평면도 이미지 입력이 없다');
      }
      const opened = vi.fn();
      input.addEventListener('click', opened);

      pick('belt-1');
      await user.click(screen.getByRole('button', {name: '평면도 깔기'}));
      expect(opened).toHaveBeenCalledTimes(1);

      await user.upload(input, new File(['png'], 'plan.png', {type: 'image/png'}));
      expect(canvas.props?.underlay).toEqual({
        url: 'blob:underlay',
        width: 20,
        depth: 10,
        opacity: 0.6,
      });
      expect(screen.getByRole('button', {name: '평면도 깔기'})).toHaveAttribute(
        'aria-pressed',
        'true'
      );

      await user.click(screen.getByRole('button', {name: '벽 그리기'}));
      fireEvent.change(screen.getByLabelText('평면도 폭'), {target: {value: '30'}});
      expect(canvas.props?.underlay).toEqual({
        url: 'blob:underlay',
        width: 30,
        depth: 15,
        opacity: 0.6,
      });

      await user.click(screen.getByRole('button', {name: '평면도 깔기'}));
      expect(canvas.props?.underlay).toBeNull();
      expect(revoke).toHaveBeenCalledWith('blob:underlay');
    });

    it('올린 모델을 놓으면 모델 이름으로 바닥에 앉힌다', async () => {
      const {user} = await renderEditor({models: [MODEL]});

      await user.click(screen.getByRole('tab', {name: '올린 모델'}));
      await user.click(screen.getByRole('button', {name: '씬에 놓기'}));

      expect(canvasNodes()).toHaveLength(3);
      expect(canvasNodes()[2]).toMatchObject({
        name: '프레스',
        position: [0, 0.5, 0],
        scale: [1, 1, 1],
        source: {kind: 'model', modelId: 'model-1', key: 'press.glb'},
      });
    });

    it('올린 모델의 이름을 바꾸고, 씬이 쓰는 모델은 수를 들고 다시 물은 뒤 강제로 지운다', async () => {
      const base = createFakeHost({models: [MODEL]});
      const rename = vi.fn();
      const remove = vi.fn(async ({force}: {modelId: string; force?: boolean}) => {
        if (!force) {
          throw new FakeHostError('model_in_use', {scenes: 2});
        }
      });
      const {user} = await renderEditor(
        {models: [MODEL]},
        {
          models: {
            ...base.models!,
            useUpdateModel: () => ({
              mutate: rename,
              mutateAsync: vi.fn(),
              isPending: false,
            }),
            useDeleteModel: () => ({
              mutate: vi.fn(),
              mutateAsync: remove,
              isPending: false,
            }),
          },
        }
      );
      await user.click(screen.getByRole('tab', {name: '올린 모델'}));

      // 메뉴 항목이 연 대화상자를 닫은 뒤에도 다음 단추가 눌려야 한다. `body` 에 `pointer-events: none` 이 남으면
      // user-event 가 클릭을 거절한다(src/dependencies.test.ts).
      await user.click(screen.getByRole('button', {name: '프레스'}));
      await user.click(screen.getByRole('menuitem', {name: '이름 변경'}));
      const dialog = await screen.findByRole('dialog', {name: '모델 이름 변경'});
      await user.clear(within(dialog).getByRole('textbox', {name: '이름'}));
      await user.type(
        within(dialog).getByRole('textbox', {name: '이름'}),
        '프레스 2호'
      );
      await user.click(within(dialog).getByRole('button', {name: '저장'}));
      expect(rename).toHaveBeenCalledWith({modelId: 'model-1', name: '프레스 2호'});

      await user.click(screen.getByRole('button', {name: '프레스'}));
      await user.click(screen.getByRole('menuitem', {name: '삭제'}));
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', {
          name: '삭제',
        })
      );
      const blocked = await screen.findByRole('alertdialog');
      expect(blocked).toHaveTextContent('이 모델을 놓은 씬이 2개 있습니다.');
      await user.click(within(blocked).getByRole('button', {name: '삭제'}));

      await waitFor(() => expect(remove).toHaveBeenCalledTimes(2));
      expect(remove.mock.calls.map(([vars]) => vars)).toEqual([
        {modelId: 'model-1', force: false},
        {modelId: 'model-1', force: true},
      ]);
    });

    it('보기 메뉴의 카메라가 캔버스의 시점이 되고, 그 카메라를 지우면 시점을 놓는다', async () => {
      const camera = createTwinNode(
        {kind: 'parametric', builderId: 'scene-camera', params: {}},
        {id: 'cam-1', name: '입구 카메라'}
      );
      const {user} = await renderEditor({scene: sceneWith([camera])});
      expect(canvas.props?.activeCameraId).toBeNull();

      await user.click(screen.getByRole('button', {name: '뷰'}));
      await user.click(screen.getByRole('menuitemcheckbox', {name: /입구 카메라/}));
      expect(canvas.props?.activeCameraId).toBe('cam-1');

      pick('cam-1');
      const [toolbarDelete] = screen.getAllByRole('button', {name: '삭제'});
      await user.click(toolbarDelete);
      expect(canvasNode('cam-1')).toBeUndefined();
      expect(canvas.props?.activeCameraId).toBeNull();
    });

    it('카메라를 고른 채 시점에 맞추면 지금 시점으로 위치 · 회전 · 화각을 바꾼다', async () => {
      const camera = createTwinNode(
        {kind: 'parametric', builderId: 'scene-camera', params: {}},
        {id: 'cam-1', name: '입구 카메라', position: [9, 1, 9]}
      );
      const view = {
        position: [1, 2, 3] as Vec3,
        quaternion: [0, 0, 0, 1] as [number, number, number, number],
        fov: 47.6,
      };
      const api: TwinViewApi = {preset: vi.fn(), fit: vi.fn(), currentView: () => view};
      const {user} = await renderEditor({scene: sceneWith([camera])});
      canvas.handle.view = api;

      pick('cam-1');
      await user.click(screen.getByRole('button', {name: '뷰'}));
      await user.click(screen.getByRole('menuitem', {name: /시점을 카메라에 맞추기/}));

      const expected = nodeTransformFromCamera(view.position, view.quaternion, camera);
      expect(canvasNode('cam-1')).toMatchObject({
        position: expected.position,
        rotation: expected.rotation,
        source: {params: {fov: 48}},
      });
    });

    it('이미 놓인 환경 에셋은 카탈로그에서 누를 수 없다', async () => {
      const sky = createTwinNode(
        {kind: 'parametric', builderId: 'sky-dome', params: {}},
        {id: 'sky-1', name: '하늘'}
      );
      await renderEditor({scene: sceneWith([sky])});

      expect(screen.getByRole('button', {name: '하늘·태양'})).toBeDisabled();
      expect(screen.getByRole('button', {name: '지면'})).toBeEnabled();
    });

    it('바뀐 것이 있을 때만 창을 닫기 전에 붙잡는다', async () => {
      const {user} = await renderEditor();
      expect(beforeUnloadBlocked()).toBe(false);

      editSomething();
      expect(beforeUnloadBlocked()).toBe(true);

      await user.click(screen.getByRole('button', {name: '저장'}));
      await waitFor(() =>
        expect(screen.queryByText('저장하지 않은 변경')).not.toBeInTheDocument()
      );
      expect(beforeUnloadBlocked()).toBe(false);
    });

    it('사이드바 구분선을 끌면 폭이 바뀌고, 손을 떼면 기억해 다시 그려도 그 폭이다', async () => {
      const KEY = 'cvp.twin.sidebarWidth';
      try {
        const first = await renderEditor();
        const separator = screen.getByRole('separator', {name: '사이드바 크기 조절'});
        expect(separator.nextElementSibling).toHaveStyle({width: '288px'});

        fireEvent.pointerDown(separator, {clientX: 1000});
        act(() => {
          window.dispatchEvent(new MouseEvent('pointermove', {clientX: 900}));
        });
        expect(separator.nextElementSibling).toHaveStyle({width: '388px'});
        expect(localStorage.getItem(KEY)).toBeNull();

        act(() => {
          window.dispatchEvent(new MouseEvent('pointerup', {clientX: 900}));
        });
        expect(localStorage.getItem(KEY)).toBe('388');
        first.unmount();

        await renderEditor();
        expect(
          screen.getByRole('separator', {name: '사이드바 크기 조절'}).nextElementSibling
        ).toHaveStyle({width: '388px'});
      } finally {
        localStorage.removeItem(KEY);
      }
    });
  });
});
