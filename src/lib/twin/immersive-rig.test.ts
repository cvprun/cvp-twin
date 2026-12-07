import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {MOUSE_SENSITIVITY, WALK_SPEED} from '@/lib/twin/first-person';
import type {SpawnPose, TwinImmersiveState} from '@/lib/twin/immersive';
import {createImmersiveRig, type ThreeModule} from '@/lib/twin/immersive-rig';
import {TWIN_VR_DEFAULTS} from '@/lib/twin/vr-settings';
import {XR_STANDARD} from '@/lib/xr/input';
import {rotateRigAround, SMOOTH_SPEED} from '@/lib/xr/locomotion';

class FakeVec {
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

class FakeEuler extends FakeVec {
  order = 'XYZ';
}

class FakeQuat {
  constructor(
    public x = 0,
    public y = 0,
    public z = 0,
    public w = 1
  ) {}
}

class FakeObject {
  position = new FakeVec();
  rotation = new FakeEuler();
  quaternion = new FakeQuat();
  up = new FakeVec(0, 1, 0);
  visible = true;
  renderOrder = 0;
  layers = {enable: () => {}};
  lookAt = vi.fn();
  children: FakeObject[] = [];
  parent: FakeObject | null = null;
  userData: Record<string, unknown> = {};
  name = '';
  raycast = () => {};
  private listeners = new Map<string, Set<(event: unknown) => void>>();
  add(child: FakeObject) {
    child.parent = this;
    this.children.push(child);
  }
  remove(child: FakeObject) {
    this.children = this.children.filter(item => item !== child);
    child.parent = null;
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
  updateMatrixWorld() {}
  /** 회전은 무시하고 부모 위치만 더한다 — 테스트는 리그 yaw 0 에서 실행된다. */
  getWorldPosition(target: FakeVec) {
    return target.set(
      this.position.x + (this.parent?.position.x ?? 0),
      this.position.y + (this.parent?.position.y ?? 0),
      this.position.z + (this.parent?.position.z ?? 0)
    );
  }
  getWorldQuaternion(target: FakeQuat) {
    Object.assign(target, this.quaternion);
    return target;
  }
  /** 회전을 무시하고 −Z 를 준다 — 테스트 리그는 yaw 0 을 유지한다. */
  getWorldDirection(target: FakeVec) {
    return target.set(0, 0, -1);
  }
}

class FakeCamera extends FakeObject {
  fov = 45;
  updateProjectionMatrix = vi.fn();
  lookAt = vi.fn();
}

const disposed = {count: 0};
class Disposable {
  dispose() {
    disposed.count += 1;
  }
}
class FakeMesh extends FakeObject {
  constructor(
    public geometry: unknown,
    public material: unknown
  ) {
    super();
  }
}
class BufferGeometry extends Disposable {
  setFromPoints() {
    return this;
  }
}

/** 테스트가 정하는 레이캐스트 결과. 패널 메시에 대한 히트만 흉내 낸다. */
const raycast: {panelUv: {x: number; y: number} | null; distance: number} = {
  panelUv: null,
  distance: 0.4,
};
class FakeRaycaster {
  set = vi.fn();
  intersectObject() {
    return raycast.panelUv ? [{uv: raycast.panelUv, distance: raycast.distance}] : [];
  }
}
class FakeBox3 {
  max = {y: 2.5};
  setFromObject() {
    return this;
  }
  isEmpty() {
    return false;
  }
}
class CanvasTexture extends Disposable {
  needsUpdate = false;
  colorSpace = '';
}

const three = {
  Group: class extends FakeObject {},
  Raycaster: FakeRaycaster,
  Box3: FakeBox3,
  CanvasTexture,
  SRGBColorSpace: 'srgb',
  Mesh: FakeMesh,
  Line: FakeMesh,
  Vector3: FakeVec,
  Quaternion: FakeQuat,
  PlaneGeometry: Disposable,
  RingGeometry: Disposable,
  SphereGeometry: Disposable,
  BufferGeometry,
  MeshLambertMaterial: Disposable,
  MeshBasicMaterial: Disposable,
  LineBasicMaterial: Disposable,
  DoubleSide: 2,
} as unknown as ThreeModule;

const desktop: TwinImmersiveState = {mode: 'desktop', avatarId: 'w1', follow: false};
const vr: TwinImmersiveState = {mode: 'vr', avatarId: 'w1', follow: false};
const spawn: SpawnPose = {position: [2, 0, 3], yaw: 0, eyeHeight: 1.6};

let lockElement: Element | null = null;

function fakeSession() {
  const listeners = new Map<string, Set<() => void>>();
  return {
    inputSources: [] as XRInputSource[],
    addEventListener: (type: string, handler: () => void) => {
      if (!listeners.has(type)) {
        listeners.set(type, new Set());
      }
      listeners.get(type)?.add(handler);
    },
    removeEventListener: (type: string, handler: () => void) => {
      listeners.get(type)?.delete(handler);
    },
    end: vi.fn(async () => {
      listeners.get('end')?.forEach(handler => handler());
    }),
    fireEnd: () => listeners.get('end')?.forEach(handler => handler()),
  };
}

function gamepadSource(
  handedness: 'left' | 'right',
  pressed: number[] = [],
  axes = [0, 0, 0, 0]
) {
  const buttons = Array.from({length: 7}, (_, index) => ({
    pressed: pressed.includes(index),
  }));
  return {
    handedness,
    gamepad: {buttons, axes},
    hand: undefined,
  } as unknown as XRInputSource;
}

const picked: {value: {nodeId: string; point: [number, number, number]} | null} = {
  value: null,
};

function setup(groupOf = (_id: string) => undefined as FakeObject | undefined) {
  const scene = new FakeObject();
  const camera = new FakeCamera();
  camera.position.set(14, 11, 16);
  camera.fov = 60;
  const element = document.createElement('canvas');
  Object.assign(element, {
    requestPointerLock: vi.fn(() => {
      lockElement = element;
      document.dispatchEvent(new Event('pointerlockchange'));
    }),
  });
  const controls = {enabled: true, target: new FakeVec(1, 1, 1), update: vi.fn()};
  const onExit = vi.fn();
  const onLockChange = vi.fn();
  const onSettingsChange = vi.fn();
  const onFollowChange = vi.fn();
  const controllers = [new FakeObject(), new FakeObject()];
  const grips = [new FakeObject(), new FakeObject()];
  const xrCamera = new FakeObject();
  const xr = {
    isPresenting: false,
    setSession: vi.fn(async () => {
      xr.isPresenting = true;
    }),
    setReferenceSpaceType: vi.fn(),
    getController: (index: number) => controllers[index],
    getControllerGrip: (index: number) => grips[index],
    getCamera: () => xrCamera,
  };
  const rig = createImmersiveRig(
    three,
    {
      scene: scene as never,
      camera: camera as never,
      renderer: {domElement: element, xr} as never,
      controls: controls as never,
      groupOf: groupOf as never,
      pickNode: () => picked.value,
      nameOf: (id: string) => `Node ${id}`,
    },
    {onExit, onLockChange, onSettingsChange, onFollowChange}
  );
  return {
    scene,
    camera,
    controls,
    rig,
    onExit,
    onLockChange,
    onSettingsChange,
    onFollowChange,
    xr,
    controllers,
    grips,
    xrCamera,
  };
}

const labels = {
  title: 'Site',
  modes: {live: 'Live', recorded: 'Replay', simulated: 'What-if'},
  status: {
    idle: 'Idle',
    connecting: 'Connecting',
    ready: 'Ready',
    degraded: 'Degraded',
    error: 'Error',
  },
  alarms: (count: number) => `${count} alarms`,
  noAlarms: 'No alarms',
  smooth: 'Stick move',
  teleport: 'Teleport',
  follow: 'Follow',
  shadows: 'Shadows',
  exit: 'Leave',
  noReadings: 'No data',
  eyeLift: 'Eye height',
  eyeLiftValue: (meters: number) => `${meters.toFixed(2)} m`,
};

beforeEach(() => {
  lockElement = null;
  raycast.panelUv = null;
  picked.value = null;
  Object.defineProperty(document, 'pointerLockElement', {
    configurable: true,
    get: () => lockElement,
  });
  Object.assign(document, {
    exitPointerLock: vi.fn(() => {
      lockElement = null;
      document.dispatchEvent(new Event('pointerlockchange'));
    }),
  });
});

afterEach(() => {
  Reflect.deleteProperty(document, 'pointerLockElement');
});

function keyDown(code: string, target: EventTarget = window) {
  target.dispatchEvent(new KeyboardEvent('keydown', {code, bubbles: true}));
}
function keyUp(code: string) {
  window.dispatchEvent(new KeyboardEvent('keyup', {code, bubbles: true}));
}
function mouseMove(dx: number, dy: number) {
  const event = new MouseEvent('mousemove');
  Object.defineProperty(event, 'movementX', {value: dx});
  Object.defineProperty(event, 'movementY', {value: dy});
  document.dispatchEvent(event);
}

describe('createImmersiveRig (desktop)', () => {
  it('parents the camera under the rig on enter and restores it on exit', () => {
    const {scene, camera, controls, rig} = setup();
    const rigGroup = scene.children[0];
    expect(rigGroup.name).toBe('immersive-rig');

    rig.enter(desktop, spawn);
    expect(rig.active).toBe(true);
    expect(camera.parent).toBe(rigGroup);
    expect([rigGroup.position.x, rigGroup.position.y, rigGroup.position.z]).toEqual([
      2, 0, 3,
    ]);
    expect(camera.position.y).toBeCloseTo(1.6);
    expect(camera.rotation.order).toBe('YXZ');
    expect(controls.enabled).toBe(false);
    // 바닥면이 깔렸다.
    expect(scene.children.some(child => child.userData.noBounds === true)).toBe(true);

    rig.exit();
    expect(rig.active).toBe(false);
    expect(camera.parent).toBeNull();
    expect([camera.position.x, camera.position.y, camera.position.z]).toEqual([
      14, 11, 16,
    ]);
    expect(camera.fov).toBe(60);
    expect(camera.rotation.order).toBe('XYZ');
    expect(controls.enabled).toBe(true);
    expect(controls.update).toHaveBeenCalled();
    expect(scene.children.some(child => child.userData.noBounds === true)).toBe(false);
  });

  it('walks with WASD only while the pointer is locked', () => {
    const {scene, rig, onLockChange} = setup();
    rig.enter(desktop, spawn);
    const rigGroup = scene.children[0];

    keyDown('KeyW');
    rig.tick(0.1);
    expect(rigGroup.position.z).toBeCloseTo(3);

    rig.requestPointerLock();
    expect(onLockChange).toHaveBeenCalledWith(true);
    expect(rig.isPointerLocked()).toBe(true);
    keyDown('KeyW');
    rig.tick(0.1);
    expect(rigGroup.position.z).toBeCloseTo(3 - WALK_SPEED * 0.1);
    keyUp('KeyW');
    rig.tick(0.1);
    expect(rigGroup.position.z).toBeCloseTo(3 - WALK_SPEED * 0.1);
  });

  it('turns with the mouse while locked and applies pitch to the camera', () => {
    const {camera, rig} = setup();
    rig.enter(desktop, spawn);
    mouseMove(100, 0);
    rig.tick(0.016);
    expect(camera.rotation.y).toBe(0);

    rig.requestPointerLock();
    mouseMove(100, -40);
    rig.tick(0.016);
    expect(camera.rotation.y).toBeCloseTo(-100 * MOUSE_SENSITIVITY);
    expect(camera.rotation.x).toBeCloseTo(40 * MOUSE_SENSITIVITY);
  });

  it('follows the avatar group and ignores walking keys while following', () => {
    const avatar = new FakeObject();
    avatar.position.set(5, 0, -2);
    avatar.rotation.set(0, Math.PI / 2, 0);
    const {scene, rig} = setup(id => (id === 'w1' ? avatar : undefined));
    rig.enter({...desktop, follow: true}, spawn);
    rig.requestPointerLock();
    keyDown('KeyW');
    rig.tick(0.1);
    const rigGroup = scene.children[0];
    expect([rigGroup.position.x, rigGroup.position.z]).toEqual([5, -2]);
    expect(rigGroup.rotation.y).toBeCloseTo(0);
  });

  it('ignores keys typed into an input and clears keys when the lock drops', () => {
    const {scene, rig, onLockChange} = setup();
    rig.enter(desktop, spawn);
    rig.requestPointerLock();
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    keyDown('KeyW', input);
    rig.tick(0.1);
    expect(scene.children[0].position.z).toBeCloseTo(3);
    input.remove();

    keyDown('KeyW');
    document.exitPointerLock();
    expect(onLockChange).toHaveBeenLastCalledWith(false);
    rig.tick(0.1);
    expect(scene.children[0].position.z).toBeCloseTo(3);
  });

  // 데스크톱 걷기는 `WALK_SPEED` 고정이다. `TwinVrSettings.speed` 는 헤드셋 안의 스틱
  // 이동 속도이고, 그쪽은 멀미 때문에 보행 속도에 머물러야 한다 — 화면이 답답하다고
  // 그 값을 올리면 VR 이 대신 대가를 치른다.
  it('walks at the desktop speed, not the VR stick speed', () => {
    const {scene, rig} = setup();
    rig.setSettings({...TWIN_VR_DEFAULTS, speed: 0.5});
    rig.enter(desktop, spawn);
    rig.requestPointerLock();
    keyDown('KeyW');
    rig.tick(0.1);
    expect(scene.children[0].position.z).toBeCloseTo(3 - WALK_SPEED * 0.1);
  });

  it('runs at twice that with shift', () => {
    const {scene, rig} = setup();
    rig.enter(desktop, spawn);
    rig.requestPointerLock();
    keyDown('ShiftLeft');
    keyDown('KeyW');
    rig.tick(0.1);
    expect(scene.children[0].position.z).toBeCloseTo(3 - WALK_SPEED * 2 * 0.1);
  });

  it('leave() exits and reports the user reason; dispose frees geometry', () => {
    const {camera, rig, onExit} = setup();
    rig.enter(desktop, spawn);
    rig.requestPointerLock();
    rig.leave();
    expect(onExit).toHaveBeenCalledWith('user');
    expect(camera.parent).toBeNull();
    expect(document.exitPointerLock).toHaveBeenCalled();
    rig.exit();
    expect(onExit).toHaveBeenCalledTimes(1);
    const before = disposed.count;
    rig.dispose();
    expect(disposed.count).toBe(before + 4);
  });
});

describe('createImmersiveRig (VR)', () => {
  it('attaches the session and hangs controllers under the rig', async () => {
    const {scene, rig, xr, controllers} = setup();
    rig.enter(vr, spawn);
    const session = fakeSession();
    await rig.setSession(session as never);
    expect(xr.setSession).toHaveBeenCalledWith(session);
    const rigGroup = scene.children[0];
    expect(rigGroup.children).toContain(controllers[0]);
    expect(rigGroup.children).toContain(controllers[1]);
    // 텔레포트 링은 씬에 있지만 숨어 있다.
    expect(
      scene.children.some(child => child instanceof FakeMesh && !child.visible)
    ).toBe(true);
  });

  it('falls back to the local reference space and lifts the rig by the eye height', async () => {
    const {scene, rig, xr} = setup();
    xr.setSession.mockRejectedValueOnce(new Error('local-floor unsupported'));
    rig.enter(vr, spawn);
    await rig.setSession(fakeSession() as never);
    expect(xr.setReferenceSpaceType).toHaveBeenCalledWith('local');
    expect(xr.setSession).toHaveBeenCalledTimes(2);
    expect(scene.children[0].position.y).toBeCloseTo(1.6);
  });

  it('ends the session and leaves when no reference space works', async () => {
    const {rig, xr, onExit} = setup();
    xr.setSession.mockRejectedValue(new Error('nope'));
    rig.enter(vr, spawn);
    const session = fakeSession();
    await rig.setSession(session as never);
    expect(session.end).toHaveBeenCalled();
    expect(onExit).toHaveBeenCalledWith('session-end');
    expect(rig.active).toBe(false);
  });

  it('teleports the head onto the floor hit when the trigger is released', async () => {
    const {scene, rig, controllers, xrCamera} = setup();
    rig.enter(vr, spawn);
    await rig.setSession(fakeSession() as never);
    const rigGroup = scene.children[0];
    xrCamera.parent = rigGroup;
    xrCamera.position.set(0.3, 1.6, 0);
    controllers[0].fire('connected', gamepadSource('right'));
    controllers[0].position.set(0, 1.5, 0);
    // X 축 −45°: −Z 가 (0, −0.707, −0.707) 을 향한다.
    controllers[0].quaternion = new FakeQuat(
      Math.sin(-Math.PI / 8),
      0,
      0,
      Math.cos(-Math.PI / 8)
    );

    controllers[0].fire('selectstart');
    rig.tick(0.016);
    const ring = scene.children.find(
      child => child instanceof FakeMesh && child.visible && child.position.y > 0
    );
    expect(ring).toBeTruthy();
    expect(ring?.position.x).toBeCloseTo(2);
    expect(ring?.position.z).toBeCloseTo(1.5);

    controllers[0].fire('selectend');
    // 머리 오프셋 (0.3, 0) 을 빼서 머리가 목표 위에 선다.
    expect(rigGroup.position.x).toBeCloseTo(1.7);
    expect(rigGroup.position.z).toBeCloseTo(1.5);
    expect(ring?.visible).toBe(false);
  });

  it('snap-turns around the head and moves smoothly with the left stick', async () => {
    const {scene, rig, controllers, xrCamera} = setup();
    rig.setSettings({...TWIN_VR_DEFAULTS, smooth: true});
    rig.enter(vr, spawn);
    await rig.setSession(fakeSession() as never);
    const rigGroup = scene.children[0];
    xrCamera.parent = rigGroup;
    xrCamera.position.set(0.3, 1.6, 0);
    controllers[0].fire('connected', gamepadSource('right', [], [0, 0, 0.8, 0]));
    rig.tick(0.016);
    rig.tick(0.016);
    const expected = rotateRigAround([2, 0, 3], 0, [2.3, 3], Math.PI / 6);
    expect(rigGroup.rotation.y).toBeCloseTo(Math.PI / 6);
    expect(rigGroup.position.x).toBeCloseTo(expected.position[0]);
    expect(rigGroup.position.z).toBeCloseTo(expected.position[2]);

    controllers[1].fire('connected', gamepadSource('left', [], [0, 0, 0, -1]));
    const before = {x: rigGroup.position.x, z: rigGroup.position.z};
    rig.tick(0.05);
    // 머리 yaw 는 스텁이 항등이라 −Z 로 걷는다.
    expect(rigGroup.position.z).toBeCloseTo(before.z - SMOOTH_SPEED * 0.05);
    expect(rigGroup.position.x).toBeCloseTo(before.x);
  });

  it('leaves on B/Y and reports a headset-initiated end separately', async () => {
    const {scene, rig, controllers, onExit, camera} = setup();
    rig.enter(vr, spawn);
    const session = fakeSession();
    await rig.setSession(session as never);
    const right = gamepadSource('right');
    controllers[0].fire('connected', right);
    rig.tick(0.016);
    // 같은 소스의 버튼이 눌리는 edge 에서만 발화한다.
    (right.gamepad as Gamepad & {buttons: {pressed: boolean}[]}).buttons[
      XR_STANDARD.secondary
    ].pressed = true;
    rig.tick(0.016);
    expect(session.end).toHaveBeenCalledTimes(1);
    expect(onExit).toHaveBeenCalledWith('user');
    expect(rig.active).toBe(false);
    expect(camera.parent).toBeNull();

    rig.enter(vr, spawn);
    const again = fakeSession();
    await rig.setSession(again as never);
    again.fireEnd();
    expect(onExit).toHaveBeenLastCalledWith('session-end');
    expect(rig.active).toBe(false);
    expect(scene.children[0].children).toHaveLength(0);
  });

  it('exit ends a live session without reporting', async () => {
    const {rig, onExit} = setup();
    rig.enter(vr, spawn);
    const session = fakeSession();
    await rig.setSession(session as never);
    rig.exit();
    expect(session.end).toHaveBeenCalled();
    expect(onExit).not.toHaveBeenCalled();
  });
});

describe('createImmersiveRig (panel · label)', () => {
  async function enterVr(groupOf?: (id: string) => FakeObject | undefined) {
    const env = setup(groupOf);
    env.rig.setLabels(labels);
    env.rig.enter(vr, spawn);
    await env.rig.setSession(fakeSession() as never);
    env.xrCamera.parent = env.scene.children[0];
    env.xrCamera.position.set(0, 1.6, 0);
    env.controllers[0].fire('connected', gamepadSource('right'));
    env.controllers[1].fire('connected', gamepadSource('left'));
    return env;
  }
  const boardOf = (scene: FakeObject) =>
    scene.children.find(
      child => child instanceof FakeMesh && child.renderOrder === 10
    ) as FakeObject;
  // 아래 버튼 줄의 세로 중심(위가 0): 384 − 8 − 18.
  const buttonV = (384 - 8 - 18) / 384;

  it('hangs the panel on the left grip and toggles it with the left grip button', async () => {
    const {rig, controllers, grips} = await enterVr();
    rig.tick(0.016);
    const panelMesh = grips[1].children[0];
    expect(panelMesh).toBeTruthy();
    expect(panelMesh.visible).toBe(false);
    controllers[1].fire('squeezestart');
    rig.tick(0.016);
    expect(panelMesh.visible).toBe(true);
    controllers[1].fire('squeezestart');
    rig.tick(0.016);
    expect(panelMesh.visible).toBe(false);
  });

  // 버튼 줄은 네 칸(이동 방식 · 따라가기 · 그림자 · 나가기)이라 각 칸의 중심은
  // u = 1/8, 3/8, 5/8, 7/8 이다.
  it('clicks panel widgets with the right trigger — follow, smooth, shadows and leave', async () => {
    const {rig, controllers, onExit, onSettingsChange, onFollowChange} =
      await enterVr();
    rig.setCanFollow(true);
    controllers[1].fire('squeezestart');
    rig.tick(0.016);
    raycast.panelUv = {x: 3 / 8, y: 1 - buttonV};
    rig.tick(0.016);
    controllers[0].fire('selectstart');
    controllers[0].fire('selectend');
    expect(onFollowChange).toHaveBeenCalledWith(true);

    raycast.panelUv = {x: 1 / 8, y: 1 - buttonV};
    rig.tick(0.016);
    controllers[0].fire('selectstart');
    controllers[0].fire('selectend');
    expect(onSettingsChange).toHaveBeenCalledWith({smooth: true});

    // 그림자는 기본이 켜짐이라 누르면 꺼진다 — 헤드셋에서 프레임이 모자랄 때 쓰는 레버.
    raycast.panelUv = {x: 5 / 8, y: 1 - buttonV};
    rig.tick(0.016);
    controllers[0].fire('selectstart');
    controllers[0].fire('selectend');
    expect(onSettingsChange).toHaveBeenCalledWith({shadows: false});

    raycast.panelUv = {x: 7 / 8, y: 1 - buttonV};
    rig.tick(0.016);
    controllers[0].fire('selectstart');
    controllers[0].fire('selectend');
    expect(onExit).toHaveBeenCalledWith('user');
    expect(rig.active).toBe(false);
  });

  it('shows a label for the pointed node and pins it with the trigger', async () => {
    const {rig, scene, controllers} = await enterVr();
    rig.setReadings(
      [{nodeId: 'n1', nodeName: 'Oven', slot: 'temp', status: 'alarm', label: '95'}],
      {mode: 'live', status: 'ready'}
    );
    const board = boardOf(scene);
    expect(board.visible).toBe(false);
    picked.value = {nodeId: 'n1', point: [4, 1, 2]};
    rig.tick(0.016);
    expect(board.visible).toBe(true);
    expect(board.position.y).toBeCloseTo(1.3);
    expect(board.lookAt).toHaveBeenCalledWith(2, 1.6, 3);

    // 핀: 레이를 치워도 남는다. 다시 누르면 풀린다.
    controllers[0].fire('selectstart');
    controllers[0].fire('selectend');
    picked.value = null;
    rig.tick(0.016);
    expect(board.visible).toBe(true);
    picked.value = {nodeId: 'n1', point: [4, 1, 2]};
    rig.tick(0.016);
    controllers[0].fire('selectstart');
    controllers[0].fire('selectend');
    picked.value = null;
    rig.tick(0.016);
    expect(board.visible).toBe(false);
    // 설비를 가리킨 채 누른 트리거는 텔레포트가 아니다.
    expect(scene.children[0].position.x).toBeCloseTo(2);
  });

  it('pins the label on top of the node picked from an alarm row', async () => {
    const oven = new FakeObject();
    oven.position.set(6, 0, -1);
    const {rig, scene, controllers} = await enterVr(id =>
      id === 'n1' ? oven : undefined
    );
    rig.setReadings(
      [{nodeId: 'n1', nodeName: 'Oven', slot: 'temp', status: 'alarm', label: '95'}],
      {mode: 'live', status: 'ready'}
    );
    controllers[1].fire('squeezestart');
    rig.tick(0.016);
    // 첫 알람 행의 세로 중심: 8 + 36 + 28 + 16 = 88.
    raycast.panelUv = {x: 0.5, y: 1 - 88 / 384};
    rig.tick(0.016);
    controllers[0].fire('selectstart');
    controllers[0].fire('selectend');
    raycast.panelUv = null;
    rig.tick(0.016);
    const board = boardOf(scene);
    expect(board.visible).toBe(true);
    expect(board.position.x).toBeCloseTo(6);
    expect(board.position.y).toBeCloseTo(2.5 + 0.3);
  });
});

describe('createImmersiveRig (VR 시점 높이)', () => {
  it('실측 눈높이가 캐릭터보다 낮으면 그 차이만큼 리그를 올린다', async () => {
    const {scene, rig, controllers, xrCamera} = setup();
    rig.enter(vr, spawn);
    await rig.setSession(fakeSession() as never);
    const rigGroup = scene.children[0];
    xrCamera.parent = rigGroup;
    // 앉아서 쓰는 사람 — 헤드셋이 알려 주는 눈높이가 1.2 m 다.
    xrCamera.position.set(0, 1.2, 0);
    controllers[0].fire('connected', gamepadSource('right'));

    rig.tick(0.016);
    expect(rigGroup.position.y).toBeCloseTo(0.4);

    // 한 번만 잰다 — 판 중간에 시점이 오르내리면 조준이 흔들린다.
    xrCamera.position.set(0, 1.0, 0);
    rig.tick(0.016);
    expect(rigGroup.position.y).toBeCloseTo(0.4);
  });

  it('실측이 캐릭터보다 높으면 내리지 않는다 — 헤드셋이 아는 키가 옳다', async () => {
    const {scene, rig, controllers, xrCamera} = setup();
    rig.enter(vr, spawn);
    await rig.setSession(fakeSession() as never);
    const rigGroup = scene.children[0];
    xrCamera.parent = rigGroup;
    xrCamera.position.set(0, 1.85, 0);
    controllers[0].fire('connected', gamepadSource('right'));

    rig.tick(0.016);
    expect(rigGroup.position.y).toBeCloseTo(0);
  });

  it('포즈가 아직 없는 첫 프레임(원점)으로는 맞추지 않는다', async () => {
    const {scene, rig, controllers, xrCamera} = setup();
    rig.enter(vr, spawn);
    await rig.setSession(fakeSession() as never);
    const rigGroup = scene.children[0];
    xrCamera.parent = rigGroup;
    xrCamera.position.set(0, 0, 0);
    controllers[0].fire('connected', gamepadSource('right'));

    rig.tick(0.016);
    expect(rigGroup.position.y).toBeCloseTo(0);

    // 포즈가 들어온 다음 프레임에 잰다.
    xrCamera.position.set(0, 1.3, 0);
    rig.tick(0.016);
    expect(rigGroup.position.y).toBeCloseTo(0.3);
  });

  it('설정 보정은 자동 맞춤 위에 더해지고, 나가면 되돌아온다', async () => {
    const {scene, rig, controllers, xrCamera} = setup();
    rig.enter(vr, spawn);
    await rig.setSession(fakeSession() as never);
    const rigGroup = scene.children[0];
    xrCamera.parent = rigGroup;
    xrCamera.position.set(0, 1.4, 0);
    controllers[0].fire('connected', gamepadSource('right'));
    rig.tick(0.016);
    expect(rigGroup.position.y).toBeCloseTo(0.2);

    rig.setSettings({...TWIN_VR_DEFAULTS, eyeLift: 0.15});
    expect(rigGroup.position.y).toBeCloseTo(0.35);

    rig.setSettings({...TWIN_VR_DEFAULTS, eyeLift: 0});
    expect(rigGroup.position.y).toBeCloseTo(0.2);
  });

  it('세션마다 `local-floor` 를 다시 청한다 — 한 번의 폴백이 눌러앉지 않게', async () => {
    const {rig, xr} = setup();
    rig.enter(vr, spawn);
    await rig.setSession(fakeSession() as never);
    expect(xr.setReferenceSpaceType).toHaveBeenCalledWith('local-floor');
  });
});
