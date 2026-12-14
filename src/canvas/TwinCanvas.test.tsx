import {createRef} from 'react';

import {render} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import TwinCanvas, {type TwinCanvasHandle} from '@/canvas/TwinCanvas';

// jsdom 에는 WebGL 이 없다. 렌더러를 세우는 조각을 비워 두면 캔버스는 "렌더러가 서기 전" 에 머문다.
vi.mock('@/canvas/ThreeCanvas', () => ({default: () => null}));

describe('TwinCanvas 핸들', () => {
  it('렌더러가 서기 전에는 통로가 비어 있고 찍지 않으며, 캔버스가 사라지면 ref 가 비워진다', () => {
    const ref = createRef<TwinCanvasHandle>();
    const {unmount} = render(<TwinCanvas ref={ref} nodes={[]} />);

    expect(ref.current).toMatchObject({view: null, immersive: null});
    expect(ref.current?.capture()).toBeNull();

    unmount();
    expect(ref.current).toBeNull();
  });
});
