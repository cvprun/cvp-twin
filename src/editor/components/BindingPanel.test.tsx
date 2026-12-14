import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import BindingPanel, {type BindingPanelProps} from '@/editor/components/BindingPanel';
import type {BindingScreenImages} from '@/editor/components/BindingTargets';
import type {TwinBindingInput} from '@/types/twin';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({t: (key: string) => key}),
}));

const IMAGE_ID = '11111111-1111-4111-8111-111111111111';

/** host 의 화면 그림은 하나다. */
const SCREEN_IMAGES: BindingScreenImages = {
  images: [{id: IMAGE_ID, name: 'Line A board'}],
  phase: 'ready',
};

/** host 에 화면 그림 묶음이 있는 편집기처럼 그린다. `screenImages` 를 주면 그것을 쓴다. */
function Panel(props: BindingPanelProps) {
  return <BindingPanel screenImages={SCREEN_IMAGES} {...props} />;
}

const selectBinding: TwinBindingInput = {
  nodeId: 'n1',
  slot: 'state',
  kind: 'value',
  key: 'line.state',
  target: {initial: 'run', input: {kind: 'select', options: ['run', 'stop']}},
  rules: {},
};

const numberBinding: TwinBindingInput = {
  nodeId: 'n1',
  slot: 'speed',
  kind: 'value',
  key: 'line.speed',
  target: {initial: 50, input: {kind: 'number', min: 0, max: 100}},
  rules: {},
};

/** 마지막 `onChange` 의 n1 바인딩들. */
function lastOwn(onChange: ReturnType<typeof vi.fn>): TwinBindingInput[] {
  const calls = onChange.mock.calls;
  return (calls[calls.length - 1][0] as TwinBindingInput[]).filter(
    binding => binding.nodeId === 'n1'
  );
}

/** Radix Select 하나에서 항목을 고른다. */
function pick(label: string, option: string) {
  fireEvent.click(screen.getByLabelText(label));
  fireEvent.click(screen.getByRole('option', {name: option}));
}

describe('BindingPanel — 목록', () => {
  it('노드가 없으면 안내만 보인다', () => {
    render(<Panel nodeId={null} />);

    expect(screen.getByText('binding.selectNode')).toBeInTheDocument();
  });

  it('자기 노드의 바인딩만 보인다', () => {
    render(
      <Panel nodeId="n1" bindings={[selectBinding, {...numberBinding, nodeId: 'n2'}]} />
    );

    expect(screen.getAllByLabelText('binding.slot')).toHaveLength(1);
  });

  // 씬 전체 배열을 돌려주지 않으면 다른 노드의 연결이 저장에서 사라진다.
  it('추가하면 다른 노드의 바인딩을 보존하고 숫자 값 채널로 시작한다', () => {
    const onChange = vi.fn();
    const other: TwinBindingInput = {...numberBinding, nodeId: 'n2'};
    render(
      <Panel nodeId="n1" nodeName="Belt 1" bindings={[other]} onChange={onChange} />
    );

    fireEvent.click(screen.getByText('binding.add'));

    const next = onChange.mock.calls[0][0] as TwinBindingInput[];
    expect(next).toHaveLength(2);
    expect(next.some(binding => binding.nodeId === 'n2')).toBe(true);
    expect(lastOwn(onChange)[0]).toMatchObject({
      kind: 'value',
      key: 'belt-1.state',
      target: {initial: 0, input: {kind: 'number'}},
    });
  });

  // 이미 쓰인 채널 이름 · 키를 그대로 주면 유일성에 걸려 저장이 통째로 거절된다.
  it('추가한 바인딩의 채널 이름과 별칭 키가 씬의 것과 겹치지 않는다', () => {
    const onChange = vi.fn();
    const taken: TwinBindingInput = {...numberBinding, nodeId: 'n2', key: 'belt.speed'};
    render(
      <Panel
        nodeId="n1"
        nodeName="Belt"
        bindings={[{...selectBinding, key: 'belt.state'}, taken]}
        onChange={onChange}
      />
    );

    fireEvent.click(screen.getByText('binding.add'));

    const own = lastOwn(onChange);
    expect(new Set(own.map(binding => binding.slot)).size).toBe(own.length);
    expect(own[1]).toMatchObject({slot: 'speed', key: 'belt.speed-2'});
  });

  it('한글 이름 노드는 노드 id 로 키를 짓는다', () => {
    const onChange = vi.fn();
    render(<Panel nodeId="n1" nodeName="컨베이어" onChange={onChange} />);

    fireEvent.click(screen.getByText('binding.add'));

    expect(lastOwn(onChange)[0]).toMatchObject({key: 'n1.state'});
  });

  it('읽기 전용이면 추가 · 삭제 단추가 없다', () => {
    render(<Panel nodeId="n1" bindings={[selectBinding]} readOnly />);

    expect(screen.queryByText('binding.add')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('binding.remove')).not.toBeInTheDocument();
    expect(screen.getByLabelText('binding.value.key')).toBeDisabled();
  });

  it('삭제하면 그 바인딩만 빠진다', () => {
    const onChange = vi.fn();
    render(
      <Panel
        nodeId="n1"
        bindings={[selectBinding, numberBinding]}
        onChange={onChange}
      />
    );

    fireEvent.click(screen.getAllByLabelText('binding.remove')[0]);

    expect(lastOwn(onChange)).toEqual([numberBinding]);
  });

  it('화면 이미지로 바꾸면 키를 떼고, 값 채널로 되돌리면 키를 새로 짓는다', () => {
    const onChange = vi.fn();
    const {rerender} = render(
      <Panel
        nodeId="n1"
        nodeName="Panel"
        bindings={[selectBinding]}
        hasScreen
        onChange={onChange}
      />
    );

    pick('binding.kind', 'binding.kinds.screen_image');
    const screenBinding = lastOwn(onChange)[0];
    expect(screenBinding).toEqual({
      nodeId: 'n1',
      slot: 'state',
      kind: 'screen_image',
      target: {},
      rules: {},
    });

    rerender(
      <Panel
        nodeId="n1"
        nodeName="Panel"
        bindings={[screenBinding]}
        hasScreen
        onChange={onChange}
      />
    );
    pick('binding.kind', 'binding.kinds.value');
    expect(lastOwn(onChange)[0]).toMatchObject({
      kind: 'value',
      key: 'panel.state',
      target: {initial: 0, input: {kind: 'number'}},
    });
  });

  it('규칙 편집을 펼치면 임계값 칸이 나온다', () => {
    render(<Panel nodeId="n1" bindings={[numberBinding]} />);

    fireEvent.click(screen.getByText('binding.showRules'));

    expect(screen.getByLabelText(/binding\.rules\.warnAbove/)).toBeInTheDocument();
  });
});

describe('BindingPanel — 별칭 키', () => {
  it('키를 고치면 그 바인딩의 키가 바뀐다', () => {
    const onChange = vi.fn();
    render(<Panel nodeId="n1" bindings={[selectBinding]} onChange={onChange} />);

    fireEvent.change(screen.getByLabelText('binding.value.key'), {
      target: {value: 'line-1.mode'},
    });

    expect(lastOwn(onChange)[0]).toMatchObject({key: 'line-1.mode'});
  });

  it('형식이 틀리면 그 칸에 오류를 보인다', () => {
    render(<Panel nodeId="n1" bindings={[{...selectBinding, key: 'Line State'}]} />);

    const input = screen.getByLabelText('binding.value.key');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('binding.value.keyInvalid');
  });

  it('다른 노드의 채널과 키가 겹치면 그 칸에 오류를 보인다', () => {
    render(
      <Panel
        nodeId="n1"
        bindings={[selectBinding, {...numberBinding, nodeId: 'n2', key: 'line.state'}]}
      />
    );

    expect(screen.getByLabelText('binding.value.key')).toHaveAccessibleDescription(
      'binding.value.keyDuplicate'
    );
  });

  it('문제가 없으면 안내를 보이고 오류 표시가 없다', () => {
    render(<Panel nodeId="n1" bindings={[selectBinding]} />);

    const input = screen.getByLabelText('binding.value.key');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).toHaveAccessibleDescription('binding.value.keyHint');
  });
});

describe('BindingPanel — 값 채널', () => {
  it('입력 형태를 바꾸면 처음 값도 그 자료형의 처음 값이 된다', () => {
    const onChange = vi.fn();
    render(<Panel nodeId="n1" bindings={[selectBinding]} onChange={onChange} />);

    pick('binding.value.input', 'binding.value.inputs.toggle');

    expect(lastOwn(onChange)[0].target).toEqual({
      initial: false,
      input: {kind: 'toggle'},
    });
  });

  it('숫자 범위 밖의 처음 값은 미완성이다', () => {
    render(
      <Panel
        nodeId="n1"
        bindings={[
          {
            ...numberBinding,
            target: {initial: 150, input: {kind: 'number', min: 0, max: 100}},
          },
        ]}
      />
    );

    expect(screen.getByText('binding.incomplete')).toBeInTheDocument();
  });

  it('선택지를 고치면 목록에 없는 처음 값은 첫 선택지로 바뀐다', () => {
    const onChange = vi.fn();
    render(<Panel nodeId="n1" bindings={[selectBinding]} onChange={onChange} />);

    const options = screen.getByLabelText('binding.value.options');
    fireEvent.change(options, {target: {value: 'idle, alarm'}});
    fireEvent.blur(options);

    expect(lastOwn(onChange)[0].target).toEqual({
      initial: 'idle',
      input: {kind: 'select', options: ['idle', 'alarm']},
    });
  });

  it('끊김 기준을 적으면 싣고, 비우면 뗀다', () => {
    const onChange = vi.fn();
    const {rerender} = render(
      <Panel nodeId="n1" bindings={[numberBinding]} onChange={onChange} />
    );

    const field = screen.getByLabelText('binding.value.staleAfter');
    expect(field).toHaveAccessibleDescription('binding.value.staleAfterHint');
    fireEvent.change(field, {target: {value: '30'}});
    const withStale = lastOwn(onChange)[0];
    expect(withStale.target).toMatchObject({staleAfterSec: 30});

    rerender(<Panel nodeId="n1" bindings={[withStale]} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('binding.value.staleAfter'), {
      target: {value: ''},
    });
    expect(lastOwn(onChange)[0].target).not.toHaveProperty('staleAfterSec');
  });
});

describe('BindingPanel — 화면 유무', () => {
  // 화면이 없는 노드에 이미지를 걸면 아무것도 보이지 않는다 — 고를 수 없게 한다.
  it('화면이 없는 노드에서는 화면 이미지 종류가 없다', () => {
    render(<Panel nodeId="n1" bindings={[selectBinding]} />);

    fireEvent.click(screen.getByLabelText('binding.kind'));

    expect(
      screen.queryByRole('option', {name: 'binding.kinds.screen_image'})
    ).toBeNull();
    expect(
      screen.getByRole('option', {name: 'binding.kinds.value'})
    ).toBeInTheDocument();
  });

  it('화면이 있는 노드에서는 화면 이미지 종류가 있다', () => {
    render(<Panel nodeId="n1" bindings={[selectBinding]} hasScreen />);

    fireEvent.click(screen.getByLabelText('binding.kind'));

    expect(
      screen.getByRole('option', {name: 'binding.kinds.screen_image'})
    ).toBeInTheDocument();
  });

  it('screenImages 가 없으면 화면이 있어도 화면 이미지 종류가 없다', () => {
    render(
      <Panel
        nodeId="n1"
        bindings={[selectBinding]}
        hasScreen
        screenImages={undefined}
      />
    );

    fireEvent.click(screen.getByLabelText('binding.kind'));

    expect(
      screen.queryByRole('option', {name: 'binding.kinds.screen_image'})
    ).toBeNull();
  });
});

describe('BindingPanel — 화면 이미지', () => {
  it('고르기 전에는 미완성이고, 고르면 이미지 id 를 싣는다', () => {
    const onChange = vi.fn();
    render(
      <Panel
        nodeId="n1"
        bindings={[
          {
            nodeId: 'n1',
            slot: 'screen',
            kind: 'screen_image',
            target: {} as never,
            rules: {},
          },
        ]}
        onChange={onChange}
      />
    );

    expect(screen.getByText('binding.incomplete')).toBeInTheDocument();
    pick('binding.screen.image', 'Line A board');

    expect(lastOwn(onChange)[0].target).toEqual({imageId: IMAGE_ID});
  });

  it('고른 이미지가 들어와도 Select 가 비제어에서 제어로 바뀌지 않는다', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const screenBinding = (target: object): TwinBindingInput => ({
      nodeId: 'n1',
      slot: 'screen',
      kind: 'screen_image',
      target: target as never,
      rules: {},
    });
    const {rerender} = render(
      <Panel nodeId="n1" bindings={[screenBinding({})]} onChange={vi.fn()} />
    );

    rerender(
      <Panel
        nodeId="n1"
        bindings={[screenBinding({imageId: IMAGE_ID})]}
        onChange={vi.fn()}
      />
    );

    expect(screen.getByLabelText('binding.screen.image')).toHaveTextContent(
      'Line A board'
    );
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  const screenBinding: TwinBindingInput = {
    nodeId: 'n1',
    slot: 'screen',
    kind: 'screen_image',
    target: {imageId: IMAGE_ID},
    rules: {},
  };

  it('받는 중이면 고르는 칸이 불러오는 중을 보인다', () => {
    render(
      <Panel
        nodeId="n1"
        bindings={[{...screenBinding, target: {} as never}]}
        screenImages={{phase: 'loading'}}
      />
    );

    expect(screen.getByLabelText('binding.screen.image')).toHaveTextContent(
      'binding.screen.loading'
    );
  });

  it('라이브러리 슬롯이 없거나 읽기 전용이면 관리 단추가 없다', () => {
    const renderLibrary = vi.fn(() => null);
    const {rerender} = render(<Panel nodeId="n1" bindings={[screenBinding]} />);
    expect(screen.queryByText('screenImage.manage')).not.toBeInTheDocument();

    rerender(
      <Panel
        nodeId="n1"
        bindings={[screenBinding]}
        readOnly
        screenImages={{...SCREEN_IMAGES, renderLibrary}}
      />
    );
    expect(screen.queryByText('screenImage.manage')).not.toBeInTheDocument();
    expect(renderLibrary).not.toHaveBeenCalled();
  });

  // 라이브러리 창은 닫힌 채로 그려 두고 단추가 연다. 창에서 고른 그림이 그 바인딩에 실린다.
  it('관리 단추가 라이브러리 슬롯을 열고, 슬롯에서 고른 그림을 싣는다', () => {
    const onChange = vi.fn();
    const renderLibrary = vi.fn(
      (props: {
        open: boolean;
        selectedId: string | null;
        onPick: (id: string) => void;
      }) =>
        props.open ? (
          <button type="button" onClick={() => props.onPick('22222222')}>
            library:{props.selectedId}
          </button>
        ) : null
    );
    render(
      <Panel
        nodeId="n1"
        bindings={[screenBinding]}
        screenImages={{...SCREEN_IMAGES, renderLibrary}}
        onChange={onChange}
      />
    );
    expect(renderLibrary).toHaveBeenLastCalledWith(
      expect.objectContaining({open: false, selectedId: IMAGE_ID})
    );

    fireEvent.click(screen.getByText('screenImage.manage'));
    fireEvent.click(screen.getByText(`library:${IMAGE_ID}`));

    expect(lastOwn(onChange)[0].target).toEqual({imageId: '22222222'});
  });
});
