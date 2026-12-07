import {describe, expect, it, vi} from 'vitest';

import {
  createLabelBoard,
  LABEL_LIFT_M,
  labelWidgets,
  type ThreeModule,
} from '@/lib/xr/label-board';

class Disposable {
  dispose() {}
}
class CanvasTexture extends Disposable {
  needsUpdate = false;
  colorSpace = '';
}
class Mesh {
  visible = true;
  renderOrder = 0;
  parent = null;
  userData: Record<string, unknown> = {};
  layers = {enable: () => {}};
  position = {
    x: 0,
    y: 0,
    z: 0,
    set(x: number, y: number, z: number) {
      this.x = x;
      this.y = y;
      this.z = z;
    },
  };
  lookAt = vi.fn();
}
const three = {
  CanvasTexture,
  MeshBasicMaterial: Disposable,
  PlaneGeometry: Disposable,
  Mesh,
  SRGBColorSpace: 'srgb',
} as unknown as ThreeModule;

describe('labelWidgets', () => {
  it('makes the first line a title and the rest status rows', () => {
    const widgets = labelWidgets([
      {text: 'Belt'},
      {text: 'speed  1.2', tone: 'ok'},
      {text: 'temp  95', tone: 'alarm'},
    ]);
    expect(widgets.map(w => w.kind)).toEqual(['label', 'row', 'row']);
    expect(widgets[2].tone).toBe('alarm');
    expect(widgets[1].rect.y).toBeGreaterThan(widgets[0].rect.y + widgets[0].rect.h);
    expect(widgets.every(w => w.enabled === false)).toBe(true);
  });
});

describe('createLabelBoard', () => {
  it('starts hidden, lifts above the point and faces the head', () => {
    const board = createLabelBoard(three);
    const mesh = board.object as unknown as Mesh;
    expect(mesh.visible).toBe(false);
    board.place([1, 0.5, 2], [0, 1.6, 0]);
    expect(mesh.position.y).toBeCloseTo(0.5 + LABEL_LIFT_M);
    expect(mesh.lookAt).toHaveBeenCalledWith(0, 1.6, 0);
    board.setVisible(true);
    expect(mesh.visible).toBe(true);
  });

  it('only repaints when the lines change', () => {
    const fillText = vi.fn();
    const context = {
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      fillText,
      beginPath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      measureText: (text: string) => ({width: text.length * 8}),
    };
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(context as never);
    const board = createLabelBoard(three);
    board.setLines([{text: 'A'}]);
    board.setLines([{text: 'A'}]);
    board.setLines([{text: 'B'}, {text: 'x', tone: 'ok'}]);
    // A(1줄) + B(2줄) = 3, 같은 A 는 다시 그리지 않는다.
    expect(fillText).toHaveBeenCalledTimes(3);
    getContext.mockRestore();
  });
});
