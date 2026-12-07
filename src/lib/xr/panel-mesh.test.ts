import {describe, expect, it, vi} from 'vitest';

import {createPanelMesh, type ThreeModule} from '@/lib/xr/panel-mesh';

const disposed = {count: 0};
class Disposable {
  dispose() {
    disposed.count += 1;
  }
}
class CanvasTexture extends Disposable {
  needsUpdate = false;
  colorSpace = '';
  constructor(public canvas: HTMLCanvasElement) {
    super();
  }
}
class PlaneGeometry extends Disposable {
  constructor(
    public width: number,
    public height: number
  ) {
    super();
  }
}
class Mesh {
  visible = true;
  renderOrder = 0;
  parent: {remove: (m: Mesh) => void} | null = null;
  userData: Record<string, unknown> = {};
  layers = {
    enabled: new Set<number>(),
    enable: (n: number) => this.layers.enabled.add(n),
  };
  constructor(
    public geometry: PlaneGeometry,
    public material: Disposable
  ) {}
}
const three = {
  CanvasTexture,
  MeshBasicMaterial: Disposable,
  PlaneGeometry,
  Mesh,
  SRGBColorSpace: 'srgb',
} as unknown as ThreeModule;

const raycasterHitting = (uv: {x: number; y: number} | null, distance = 1) =>
  ({
    intersectObject: () => (uv ? [{uv, distance}] : []),
  }) as never;

describe('createPanelMesh', () => {
  it('sizes the plane by the pixel aspect and enables both eye layers', () => {
    const panel = createPanelMesh(three, {widthM: 0.18, px: {w: 512, h: 384}});
    const mesh = panel.mesh as unknown as Mesh;
    expect(mesh.geometry.width).toBeCloseTo(0.18);
    expect(mesh.geometry.height).toBeCloseTo(0.135);
    expect(mesh.layers.enabled).toEqual(new Set([1, 2]));
    expect(mesh.userData.noBounds).toBe(true);
    expect(mesh.renderOrder).toBeGreaterThan(0);
  });

  it('flips v so that the top of the panel is 0', () => {
    const panel = createPanelMesh(three, {widthM: 0.18, px: {w: 512, h: 384}});
    expect(panel.hitUv(raycasterHitting({x: 0.25, y: 0.9}, 2))).toEqual({
      u: 0.25,
      v: expect.closeTo(0.1, 6),
      distance: 2,
    });
    expect(panel.hitUv(raycasterHitting(null))).toBeNull();
    (panel.mesh as unknown as Mesh).visible = false;
    expect(panel.hitUv(raycasterHitting({x: 0.5, y: 0.5}))).toBeNull();
  });

  it('redraw paints with the pixel size whenever a 2D context exists', () => {
    const panel = createPanelMesh(three, {widthM: 0.18, px: {w: 512, h: 384}});
    const draw = vi.fn();
    panel.redraw(draw);
    const raw = document.createElement('canvas').getContext('2d');
    const hasContext = raw !== null && typeof raw.fillText === 'function';
    if (hasContext) {
      expect(draw).toHaveBeenCalledWith(expect.anything(), {w: 512, h: 384});
    } else {
      expect(draw).not.toHaveBeenCalled();
    }
  });

  it('dispose detaches the mesh and frees geometry, material and texture', () => {
    const panel = createPanelMesh(three, {widthM: 0.18, px: {w: 512, h: 384}});
    const remove = vi.fn();
    (panel.mesh as unknown as Mesh).parent = {remove};
    const before = disposed.count;
    panel.dispose();
    expect(remove).toHaveBeenCalledWith(panel.mesh);
    expect(disposed.count).toBe(before + 3);
  });
});
