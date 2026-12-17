import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({t: (key: string) => key}),
}));

// 환경 카테고리 빌더는 Phase 1 에서 들어온다. 인스펙터가 보는 것은 "카테고리가
// environment 인가" 하나뿐이라, 레지스트리에 한 줄 얹어 그 분기만 확인한다.
vi.mock('@/lib/twin/parametric', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/twin/parametric')>();
  return {
    ...actual,
    getParametricBuilder: (id: string) =>
      id === 'test-sky'
        ? {
            id: 'test-sky',
            nameKey: 'testSky',
            category: 'environment' as const,
            tags: [],
            params: {
              haze: {
                kind: 'number' as const,
                labelKey: 'haze',
                default: 0.2,
                min: 0,
                max: 1,
                step: 0.05,
              },
            },
            build: () => actual.buildParametric('pallet', {})!,
          }
        : actual.getParametricBuilder(id),
  };
});

import {createTwinNode} from '@/lib/twin/document';
import NodeInspector from '@/editor/components/NodeInspector';

const conveyor = createTwinNode(
  {kind: 'parametric', builderId: 'conveyor-belt', params: {length: 8}},
  {id: 'c1', name: 'Belt'}
);

describe('NodeInspector', () => {
  // 저장된 문서의 빌더 id 가 객체의 프로토타입 키여도 모르는 빌더처럼 그린다(던지지 않는다).
  it('빌더 id 가 프로토타입 키이면 매개변수 칸 없이 그린다', () => {
    const odd = createTwinNode(
      {kind: 'parametric', builderId: 'toString', params: {}},
      {id: 'odd', name: 'Odd'}
    );

    render(<NodeInspector node={odd} />);

    expect(screen.getByDisplayValue('Odd')).toBeInTheDocument();
    expect(screen.queryByLabelText(/param\./)).toBeNull();
  });

  it('선택이 없으면 안내만 보인다', () => {
    render(<NodeInspector node={null} />);

    expect(screen.getByText('editor.nothingSelected')).toBeInTheDocument();
  });

  // 손으로 폼을 짜면 빌더를 추가할 때마다 폼도 따라 고쳐야 하고, 어긋나면
  // 화면에 없는 파라미터가 문서에만 남는다.
  it('빌더 정의에서 파라미터 폼을 만든다', () => {
    render(<NodeInspector node={conveyor} />);

    expect(screen.getByLabelText(/param\.length/)).toHaveValue(8);
    expect(screen.getByLabelText('param.guardRails')).toBeInTheDocument();
  });

  it('파라미터를 바꾸면 그 칸만 올려 보낸다', () => {
    const onParams = vi.fn();
    render(<NodeInspector node={conveyor} onParams={onParams} />);

    fireEvent.change(screen.getByLabelText(/param\.width/), {target: {value: '1.2'}});

    expect(onParams).toHaveBeenCalledWith({width: 1.2});
  });

  // 빈 칸이나 지우는 중인 입력은 NaN 이 된다. 반영하면 노드가 씬에서 사라지고
  // 사용자는 숫자를 지웠을 뿐인데 되돌릴 수 없다.
  it('숫자가 아닌 입력은 무시한다', () => {
    const onTransform = vi.fn();
    render(<NodeInspector node={conveyor} onTransform={onTransform} />);

    fireEvent.change(screen.getByLabelText('editor.position X'), {target: {value: ''}});

    expect(onTransform).toHaveBeenCalledWith({position: [0, 0, 0]});
  });

  // 오브젝트 행에 표시·잠금 단추가 이미 있다. 펼친 본문에 또 두면 같은 단추가 두 번 보인다.
  it('처리기를 주지 않은 단추는 그리지 않는다', () => {
    render(<NodeInspector node={conveyor} />);

    expect(screen.queryByLabelText('editor.hide')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('editor.lock')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('editor.delete')).not.toBeInTheDocument();
  });

  it('삭제 단추가 처리기를 부른다', () => {
    const onDelete = vi.fn();
    render(<NodeInspector node={conveyor} onDelete={onDelete} />);

    fireEvent.click(screen.getByLabelText('editor.delete'));

    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  // 행마다 펼치므로 인스펙터 여럿이 한 화면에 함께 있다. id 가 고정이면 라벨이 첫
  // 인스펙터의 칸만 가리킨다.
  it('여럿을 함께 그려도 라벨이 각자의 칸을 가리킨다', () => {
    const other = createTwinNode(
      {kind: 'parametric', builderId: 'conveyor-belt', params: {length: 3}},
      {id: 'c2', name: 'Belt 2'}
    );
    render(
      <>
        <NodeInspector node={conveyor} />
        <NodeInspector node={other} />
      </>
    );

    expect(
      screen
        .getAllByLabelText('editor.name')
        .map(input => (input as HTMLInputElement).value)
    ).toEqual(['Belt', 'Belt 2']);
    expect(
      screen
        .getAllByLabelText(/param\.length/)
        .map(input => (input as HTMLInputElement).value)
    ).toEqual(['8', '3']);
  });

  it('카탈로그 에셋은 출처 slug 를 보인다', () => {
    render(
      <NodeInspector node={createTwinNode({kind: 'asset', slug: 'kenney-press'})} />
    );

    expect(screen.getByText('editor.catalogAsset')).toBeInTheDocument();
  });
});

describe('NodeInspector — 환경 노드', () => {
  const sky = createTwinNode(
    {kind: 'parametric', builderId: 'test-sky', params: {haze: 0.4}},
    {id: 'sky', name: 'Sky'}
  );

  // 하늘은 씬 전체에 거는 것이라 놓일 자리가 없다. 변형 폼을 남겨 두면 옮길 수
  // 있는 것처럼 보이는데, 실제로는 아무 일도 일어나지 않는다.
  it('변형 폼 대신 안내를 보인다', () => {
    render(<NodeInspector node={sky} />);

    expect(screen.getByTestId('twin-environment-note')).toBeInTheDocument();
    expect(screen.queryByText('editor.position')).not.toBeInTheDocument();
    expect(screen.queryByText('editor.rotation')).not.toBeInTheDocument();
    expect(screen.queryByText('editor.scale')).not.toBeInTheDocument();
  });

  it('파라미터 폼은 그대로 만든다', () => {
    render(<NodeInspector node={sky} />);

    expect(screen.getByLabelText(/param\.haze/)).toHaveValue(0.4);
  });

  it('설비 노드에는 변형 폼이 남는다', () => {
    render(<NodeInspector node={conveyor} />);

    expect(screen.queryByTestId('twin-environment-note')).not.toBeInTheDocument();
    expect(screen.getByText('editor.position')).toBeInTheDocument();
  });
});

describe('NodeInspector — 프로젝트 모델', () => {
  const model = createTwinNode(
    {kind: 'model', modelId: 'm1', key: 'Twin/models/abc/hall.glb'},
    {id: 'm', name: 'Hall'}
  );

  it('라이브러리에서 이름과 치수를 찾아 보인다', () => {
    render(
      <NodeInspector
        node={model}
        models={[
          {
            id: 'm1',
            name: 'Hall',
            file_name: 'hall.glb',
            byte_size: 1024,
            triangle_count: 100,
            bbox: {w: 12.4, h: 3.2, d: 8},
          },
        ]}
      />
    );

    expect(screen.getByText('editor.projectModel')).toBeInTheDocument();
    expect(screen.getByText('editor.modelSize')).toBeInTheDocument();
  });

  // 파일이 지워졌거나 다른 프로젝트에서 온 문서다. 감추면 사용자는 왜 자리 표시
  // 상자만 보이는지 알 수 없다.
  it('라이브러리에 없으면 그 사실을 말한다', () => {
    render(<NodeInspector node={model} models={[]} />);

    expect(screen.getByText('editor.modelMissing')).toBeInTheDocument();
  });
});
