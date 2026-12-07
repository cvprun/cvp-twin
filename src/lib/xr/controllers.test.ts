import {describe, expect, it, vi} from 'vitest';

import {attachControllers, RAY_LENGTH, type ThreeModule} from '@/lib/xr/controllers';
import {XR_STANDARD} from '@/lib/xr/input';

class Vector3 {
  constructor(
    public x = 0,
    public y = 0,
    public z = 0
  ) {}
  set(x: number, y: number, z: number) {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }
}
class Quaternion {
  constructor(
    public x = 0,
    public y = 0,
    public z = 0,
    public w = 1
  ) {}
}

class FakeObject {
  position = new Vector3();
  quaternion = new Quaternion();
  children: FakeObject[] = [];
  parent: FakeObject | null = null;
  userData: Record<string, unknown> = {};
  raycast = () => {};
  private listeners = new Map<string, Set<(event: unknown) => void>>();
  add(child: FakeObject) {
    child.parent = this;
    this.children.push(child);
  }
  remove(child: FakeObject) {
    this.children = this.children.filter(item => item !== child);
  }
  addEventListener(type: string, handler: (event: unknown) => void) {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }
    this.listeners.get(type)?.add(handler);
  }
  removeEventListener(type: string, handler: (event: unknown) => void) {
    this.listeners.get(type)?.delete(handler);
  }
  fire(type: string, data?: unknown) {
    this.listeners.get(type)?.forEach(handler => handler({type, data}));
  }
  listenerCount() {
    return [...this.listeners.values()].reduce((sum, set) => sum + set.size, 0);
  }
  updateMatrixWorld() {}
  getWorldPosition(target: Vector3) {
    return target.set(
      this.position.x + (this.parent?.position.x ?? 0),
      this.position.y + (this.parent?.position.y ?? 0),
      this.position.z + (this.parent?.position.z ?? 0)
    );
  }
  getWorldQuaternion(target: Quaternion) {
    Object.assign(target, this.quaternion);
    return target;
  }
}

const disposed = {count: 0};
class Disposable {
  dispose() {
    disposed.count += 1;
  }
}
class BufferGeometry extends Disposable {
  points: Vector3[] = [];
  setFromPoints(points: Vector3[]) {
    this.points = points;
    return this;
  }
}
class Line extends FakeObject {
  constructor(public geometry: BufferGeometry) {
    super();
  }
}
class Mesh extends FakeObject {}

const three = {
  Vector3,
  Quaternion,
  BufferGeometry,
  LineBasicMaterial: Disposable,
  Line,
  SphereGeometry: Disposable,
  MeshBasicMaterial: Disposable,
  Mesh,
} as unknown as ThreeModule;

function source(
  handedness: XrHand,
  pressed: number[] = [],
  axes = [0, 0, 0, 0],
  hand = false,
  hapticActuators?: unknown[]
) {
  const buttons = Array.from({length: 7}, (_, index) => ({
    pressed: pressed.includes(index),
  }));
  return {
    handedness,
    gamepad: {buttons, axes, hapticActuators},
    hand: hand ? {} : undefined,
  } as unknown as XRInputSource;
}
type XrHand = 'left' | 'right' | 'none';

function setup(handlers = {}) {
  const controllers = [new FakeObject(), new FakeObject()];
  const grips = [new FakeObject(), new FakeObject()];
  const renderer = {
    xr: {
      getController: (index: number) => controllers[index],
      getControllerGrip: (index: number) => grips[index],
    },
  } as never;
  const rig = new FakeObject();
  rig.position.set(10, 0, 5);
  const attached = attachControllers(three, renderer, rig as never, handlers);
  return {controllers, grips, rig, attached};
}

describe('attachControllers', () => {
  it('hangs a ray and a cursor on both controllers under the rig', () => {
    const {controllers, grips, rig} = setup();
    expect(rig.children).toEqual([controllers[0], grips[0], controllers[1], grips[1]]);
    for (const controller of controllers) {
      expect(controller.children).toHaveLength(2);
      const [ray, cursor] = controller.children as [Line, FakeObject];
      expect(ray.geometry.points[1].z).toBe(-RAY_LENGTH);
      expect(ray.userData.noBounds).toBe(true);
      expect(cursor.position.z).toBe(-RAY_LENGTH);
    }
  });

  it('reports events with the hand learned from the connected source', () => {
    const onSelectStart = vi.fn();
    const onSelectEnd = vi.fn();
    const onSqueezeStart = vi.fn();
    const {controllers} = setup({onSelectStart, onSelectEnd, onSqueezeStart});
    controllers[0].fire('selectstart');
    expect(onSelectStart).toHaveBeenCalledWith('none');
    controllers[0].fire('connected', source('right'));
    controllers[1].fire('connected', source('left'));
    controllers[0].fire('selectstart');
    controllers[0].fire('selectend');
    controllers[1].fire('squeezestart');
    expect(onSelectStart).toHaveBeenLastCalledWith('right');
    expect(onSelectEnd).toHaveBeenCalledWith('right');
    expect(onSqueezeStart).toHaveBeenCalledWith('left');
    controllers[0].fire('disconnected');
    controllers[0].fire('selectstart');
    expect(onSelectStart).toHaveBeenLastCalledWith('none');
  });

  it('gives a world ray from the controller pose and null for an unknown hand', () => {
    const {controllers, attached} = setup();
    expect(attached.rayFrom('right')).toBeNull();
    controllers[0].fire('connected', source('right'));
    controllers[0].position.set(0, 1.2, 0);
    // y 축 90° 회전: −Z 가 −X 를 향한다.
    controllers[0].quaternion = new Quaternion(0, Math.SQRT1_2, 0, Math.SQRT1_2);
    const ray = attached.rayFrom('right');
    expect(ray?.origin).toEqual([10, 1.2, 5]);
    expect(ray?.direction[0]).toBeCloseTo(-1);
    expect(ray?.direction[2]).toBeCloseTo(0);
    expect(attached.grip('right')).toBeTruthy();
    expect(attached.grip('left')).toBeNull();
  });

  it('pulses the haptic actuator of that hand, and stays quiet without one', () => {
    const pulse = vi.fn(() => Promise.resolve(true));
    const {controllers, attached} = setup();
    controllers[0].fire(
      'connected',
      source('right', [], [0, 0, 0, 0], false, [{pulse}])
    );
    controllers[1].fire('connected', source('left'));

    attached.pulse('right', 0.5, 40);
    expect(pulse).toHaveBeenCalledWith(0.5, 40);
    // 액추에이터가 없는 손·모르는 손은 조용히 넘어간다 — 진동은 없어도 되는 것이다.
    expect(() => attached.pulse('left', 1, 20)).not.toThrow();
    expect(() => attached.pulse('none', 1, 20)).not.toThrow();
  });

  it('swallows a rejected pulse promise', async () => {
    const pulse = vi.fn(() => Promise.reject(new Error('no haptics')));
    const {controllers, attached} = setup();
    controllers[0].fire(
      'connected',
      source('right', [], [0, 0, 0, 0], false, [{pulse}])
    );
    attached.pulse('right', 1, 10);
    await Promise.resolve();
    expect(pulse).toHaveBeenCalled();
  });

  it('places the cursor on the ray and resets it to the ray end', () => {
    const {controllers, attached} = setup();
    controllers[1].fire('connected', source('left'));
    attached.setCursor('left', 1.5);
    expect(controllers[1].children[1].position.z).toBe(-1.5);
    attached.setCursor('left', null);
    expect(controllers[1].children[1].position.z).toBe(-RAY_LENGTH);
  });

  it('polls gamepads per hand with edges and previous axes, skipping hand-tracking sources', () => {
    const onPad = vi.fn();
    const {controllers, attached} = setup({onPad});
    const right = source('right', [], [0, 0, 0.9, 0]);
    controllers[0].fire('connected', right);
    controllers[1].fire(
      'connected',
      source('left', [XR_STANDARD.secondary], [0, 0, 0, 0], true)
    );
    attached.tick(0.016);
    expect(onPad).toHaveBeenCalledTimes(1);
    expect(onPad).toHaveBeenCalledWith(
      'right',
      [],
      {x: 0.9, y: 0},
      {x: 0, y: 0},
      0.016
    );
    (right.gamepad as Gamepad & {buttons: {pressed: boolean}[]}).buttons[
      XR_STANDARD.secondary
    ].pressed = true;
    attached.tick(0.016);
    expect(onPad).toHaveBeenLastCalledWith(
      'right',
      [XR_STANDARD.secondary],
      {x: 0.9, y: 0},
      {x: 0.9, y: 0},
      0.016
    );
  });

  it('dispose removes listeners, meshes and geometry', () => {
    const {controllers, rig, attached} = setup({onSelectStart: vi.fn()});
    const before = disposed.count;
    attached.dispose();
    expect(rig.children).toHaveLength(0);
    expect(controllers[0].children).toHaveLength(0);
    expect(controllers[0].listenerCount()).toBe(0);
    expect(disposed.count).toBe(before + 8);
  });
});
