import {createRef} from 'react';

import {render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import type {TwinCanvasHandle, TwinViewApi} from '@/canvas/TwinCanvas';
import {
  TWIN_CANVAS_DOUBLE_TEST_ID,
  createTwinCanvasDouble,
} from '@/canvas/canvas-double';
import {createTwinNode} from '@/lib/twin/document';

const NODES = [
  createTwinNode({kind: 'primitive', primitive: 'box', params: {}}, {id: 'a'}),
  createTwinNode({kind: 'primitive', primitive: 'box', params: {}}, {id: 'b'}),
];

describe('createTwinCanvasDouble — 받은 props', () => {
  it('붙기 전에는 null 이고, 붙으면 받은 props 가 보인다', () => {
    const canvas = createTwinCanvasDouble();
    expect(canvas.props).toBeNull();

    const onSelect = vi.fn();
    render(<canvas.Canvas nodes={NODES} selectedIds={['a']} onSelect={onSelect} />);

    expect(canvas.props?.nodes).toBe(NODES);
    expect(canvas.props?.selectedIds).toEqual(['a']);
    canvas.props?.onSelect?.('b', true);
    expect(onSelect).toHaveBeenCalledWith('b', true);
  });

  it('다시 그리면 마지막 props 다', () => {
    const canvas = createTwinCanvasDouble();
    const view = render(<canvas.Canvas nodes={NODES} readOnly />);
    expect(canvas.props?.readOnly).toBe(true);

    view.rerender(<canvas.Canvas nodes={NODES.slice(0, 1)} readOnly={false} />);

    expect(canvas.props?.readOnly).toBe(false);
    expect(canvas.props?.nodes).toHaveLength(1);
  });

  it('떨어지면 null 이다', () => {
    const canvas = createTwinCanvasDouble();
    const view = render(<canvas.Canvas nodes={NODES} />);
    expect(canvas.props).not.toBeNull();

    view.unmount();

    expect(canvas.props).toBeNull();
  });

  it('대역끼리 props 를 섞지 않는다', () => {
    const first = createTwinCanvasDouble({testId: 'first'});
    const second = createTwinCanvasDouble({testId: 'second'});

    render(
      <>
        <first.Canvas nodes={NODES} />
        <second.Canvas nodes={[]} />
      </>
    );

    expect(first.props?.nodes).toHaveLength(2);
    expect(second.props?.nodes).toHaveLength(0);
  });
});

describe('createTwinCanvasDouble — 그리는 상자', () => {
  it('기본 testid 의 상자 하나를 그리고, className 과 노드 수를 싣는다', () => {
    const canvas = createTwinCanvasDouble();
    render(<canvas.Canvas nodes={NODES} className="cursor-crosshair" />);

    const box = screen.getByTestId(TWIN_CANVAS_DOUBLE_TEST_ID);
    expect(TWIN_CANVAS_DOUBLE_TEST_ID).toBe('twin-canvas-double');
    expect(box).toHaveClass('cursor-crosshair');
    expect(box).toHaveAttribute('data-node-count', '2');
    expect(box).toBeEmptyDOMElement();
  });

  it('testId 를 주면 그 이름으로 그린다', () => {
    const canvas = createTwinCanvasDouble({testId: 'twin-canvas'});
    render(<canvas.Canvas nodes={[]} />);

    expect(screen.getByTestId('twin-canvas')).toBeInTheDocument();
    expect(screen.queryByTestId(TWIN_CANVAS_DOUBLE_TEST_ID)).not.toBeInTheDocument();
  });

  // jsdom 에는 WebGL 이 없다. 대역이 캔버스 요소를 만들면 그 사실이 시험마다 경고로 드러난다.
  it('캔버스 요소를 만들지 않는다', () => {
    const canvas = createTwinCanvasDouble();
    const {container} = render(<canvas.Canvas nodes={NODES} />);

    expect(container.querySelector('canvas')).toBeNull();
  });
});

describe('createTwinCanvasDouble — ref 의 통로', () => {
  it('통로를 주지 않으면 렌더러가 서기 전과 같다', () => {
    const canvas = createTwinCanvasDouble();
    const ref = createRef<TwinCanvasHandle>();
    render(<canvas.Canvas nodes={NODES} ref={ref} />);

    expect(ref.current?.view).toBeNull();
    expect(ref.current?.capture()).toBeNull();
    expect(ref.current?.immersive).toBeNull();
  });

  it('준 통로를 낸다', () => {
    const view: TwinViewApi = {
      preset: vi.fn(),
      fit: vi.fn(),
      currentView: () => ({position: [1, 2, 3], quaternion: [0, 0, 0, 1], fov: 50}),
    };
    const immersive = {requestPointerLock: vi.fn(), leave: vi.fn()};
    const capture = vi.fn(() => 'data:image/webp;base64,AA==');
    const canvas = createTwinCanvasDouble({handle: {view, capture, immersive}});
    const ref = createRef<TwinCanvasHandle>();
    render(<canvas.Canvas nodes={NODES} ref={ref} />);

    ref.current?.view?.fit(['a']);
    ref.current?.immersive?.leave();

    expect(view.fit).toHaveBeenCalledWith(['a']);
    expect(immersive.leave).toHaveBeenCalledTimes(1);
    expect(ref.current?.capture()).toBe('data:image/webp;base64,AA==');
    expect(capture).toHaveBeenCalledTimes(1);
  });

  it('일부만 주면 나머지는 기본 통로다', () => {
    const canvas = createTwinCanvasDouble({handle: {capture: () => 'data:,'}});
    const ref = createRef<TwinCanvasHandle>();
    render(<canvas.Canvas nodes={NODES} ref={ref} />);

    expect(ref.current?.capture()).toBe('data:,');
    expect(ref.current?.view).toBeNull();
    expect(ref.current?.immersive).toBeNull();
  });

  // 시험이 도중에 "이제 찍힌다" 로 바꾼다. 핸들은 캔버스가 붙을 때 한 번 나가므로 부를 때마다 읽어야 보인다.
  it('붙은 뒤에 통로를 바꿔도 보인다', () => {
    const handle: {capture?: () => string | null; view?: TwinViewApi | null} = {};
    const canvas = createTwinCanvasDouble({handle});
    const ref = createRef<TwinCanvasHandle>();
    render(<canvas.Canvas nodes={NODES} ref={ref} />);
    expect(ref.current?.capture()).toBeNull();

    handle.capture = () => 'data:late,';
    handle.view = {
      preset: () => {},
      fit: () => {},
      currentView: () => ({position: [0, 0, 0], quaternion: [0, 0, 0, 1], fov: 40}),
    };

    expect(ref.current?.capture()).toBe('data:late,');
    expect(ref.current?.view?.currentView().fov).toBe(40);
  });

  it('떨어지면 ref 가 비워진다', () => {
    const canvas = createTwinCanvasDouble();
    const ref = createRef<TwinCanvasHandle>();
    const view = render(<canvas.Canvas nodes={NODES} ref={ref} />);
    expect(ref.current).not.toBeNull();

    view.unmount();

    expect(ref.current).toBeNull();
  });
});
