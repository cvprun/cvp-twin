import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {
  EMPTY_ENVIRONMENT,
  type DerivedEnvironment,
} from '@/lib/twin/environment/derive';
import {
  createEnvironmentStage,
  type EnvironmentStageContext,
} from '@/lib/twin/environment/stage';

type ThreeModule = typeof import('three');

/* eslint-disable @typescript-eslint/no-explicit-any -- three 스텁이라 형이 헐겁다 */

class Disposable {
  disposed = false;
  dispose() {
    this.disposed = true;
  }
}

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
  setScalar(v: number) {
    return this.set(v, v, v);
  }
}

class FakeColor {
  value = 0;
  constructor(hex = 0) {
    this.value = hex;
  }
  setHex(hex: number) {
    this.value = hex;
    return this;
  }
  set(hex: unknown) {
    this.value = hex as number;
    return this;
  }
}

class FakeObject {
  children: any[] = [];
  position = new FakeVec();
  rotation = new FakeVec();
  scale = new FakeVec();
  visible = true;
  frustumCulled = true;
  userData: Record<string, unknown> = {};
  raycast: () => void = () => {};
  add(child: any) {
    this.children.push(child);
  }
  remove(child: any) {
    this.children = this.children.filter(item => item !== child);
  }
  lookAt() {}
  rotateX() {}
  updateMatrixWorld() {}
}

class FakeMesh extends FakeObject {
  castShadow = false;
  receiveShadow = false;
  constructor(
    public geometry: any = new Disposable(),
    public material: any = new Disposable()
  ) {
    super();
  }
}

class FakeShadow {
  mapSize = {
    width: 512,
    height: 512,
    set(w: number, h: number) {
      this.width = w;
      this.height = h;
    },
  };
  camera = {left: 0, right: 0, top: 0, bottom: 0, near: 0, far: 0};
  bias = 0;
  normalBias = 0;
  map: Disposable | null = new Disposable();
}

class FakeDirectionalLight extends FakeObject {
  color = new FakeColor();
  intensity = 1;
  castShadow = false;
  shadow = new FakeShadow();
  target = new FakeObject();
}

class FakeHemisphereLight extends FakeObject {
  color = new FakeColor();
  groundColor = new FakeColor();
  intensity = 1;
}

class FakeSky extends FakeObject {
  scale = new FakeVec(1, 1, 1);
  geometry = new Disposable();
  material = {
    uniforms: {
      turbidity: {value: 0},
      rayleigh: {value: 0},
      mieCoefficient: {value: 0},
      mieDirectionalG: {value: 0},
      sunPosition: {value: new FakeVec()},
    },
    dispose: vi.fn(),
  };
}

class FakeAttribute {
  needsUpdate = false;
  constructor(
    public array: Float32Array,
    public itemSize: number
  ) {}
}

class FakeBufferGeometry extends Disposable {
  attributes: Record<string, FakeAttribute> = {};
  setAttribute(name: string, attribute: FakeAttribute) {
    this.attributes[name] = attribute;
  }
  getAttribute(name: string) {
    return this.attributes[name];
  }
}

class FakeTexture extends Disposable {
  needsUpdate = false;
  colorSpace = '';
  anisotropy = 1;
  wrapS = 0;
  wrapT = 0;
  repeat = new FakeVec();
}

const pmremInstances: FakePmrem[] = [];

class FakePmrem extends Disposable {
  bakes = 0;
  constructor() {
    super();
    pmremInstances.push(this);
  }
  fromScene() {
    this.bakes += 1;
    return {texture: {id: this.bakes}, dispose: vi.fn()};
  }
}

const three = {
  Group: class extends FakeObject {},
  Scene: class extends FakeObject {
    background: unknown = null;
    environment: unknown = null;
    fog: unknown = null;
  },
  Mesh: FakeMesh,
  Points: class extends FakeObject {
    constructor(
      public geometry: any,
      public material: any
    ) {
      super();
    }
  },
  Color: FakeColor,
  DirectionalLight: FakeDirectionalLight,
  HemisphereLight: FakeHemisphereLight,
  FogExp2: class {
    constructor(
      public color: number,
      public density: number
    ) {}
  },
  PlaneGeometry: Disposable,
  BufferGeometry: FakeBufferGeometry,
  BufferAttribute: FakeAttribute,
  MeshStandardMaterial: class extends Disposable {
    constructor(public options: any) {
      super();
    }
  },
  MeshBasicMaterial: class extends Disposable {
    constructor(public options: any) {
      super();
    }
  },
  PointsMaterial: class extends Disposable {
    constructor(public options: any) {
      super();
    }
  },
  CanvasTexture: FakeTexture,
  DataTexture: FakeTexture,
  PMREMGenerator: FakePmrem,
  RepeatWrapping: 1000,
  SRGBColorSpace: 'srgb',
  AdditiveBlending: 2,
  DoubleSide: 2,
} as unknown as ThreeModule;

/** 스텁 씬. three 의 실제 `Scene` 타입은 여기서 흉내 낼 수 없어 캐스팅한다. */
function fakeScene() {
  const scene = new (three as any).Scene();
  return scene as FakeObject & {
    background: unknown;
    environment: unknown;
    fog: unknown;
  };
}

function context(): {
  ctx: EnvironmentStageContext;
  scene: ReturnType<typeof fakeScene>;
  setFoveation: ReturnType<typeof vi.fn>;
} {
  const scene = fakeScene();
  const setFoveation = vi.fn();
  return {
    scene,
    setFoveation,
    ctx: {
      scene: scene as unknown as EnvironmentStageContext['scene'],
      renderer: {
        toneMappingExposure: 1,
        capabilities: {getMaxAnisotropy: () => 16},
        xr: {isPresenting: false, setFoveation},
      },
    },
  };
}

function stage(ctx: EnvironmentStageContext) {
  return createEnvironmentStage(three, ctx, {Sky: FakeSky as never});
}

function env(overrides: Partial<DerivedEnvironment>): DerivedEnvironment {
  return {
    ...EMPTY_ENVIRONMENT,
    shafts: [],
    ...overrides,
    signature: overrides.signature ?? JSON.stringify(overrides),
  };
}

const SKY = {
  preset: 'clear' as const,
  sunElevation: 45,
  sunAzimuth: 135,
  haze: 0.25,
  exposure: 1,
  shadows: true,
};

const GROUND = {
  surface: 'epoxy' as const,
  size: 400,
  tileSize: 6,
  walkways: false,
  tint: 'neutral' as const,
};

beforeEach(() => {
  pmremInstances.length = 0;
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('환경 스테이지 — 하늘', () => {
  it('하늘·태양·반구광·안개를 세운다', () => {
    const {ctx, scene} = context();
    stage(ctx).apply(env({sky: SKY}));

    expect(scene.children.some((c: any) => c instanceof FakeSky)).toBe(true);
    expect(scene.children.some((c: any) => c instanceof FakeDirectionalLight)).toBe(
      true
    );
    expect(scene.children.some((c: any) => c instanceof FakeHemisphereLight)).toBe(
      true
    );
    expect(scene.fog).not.toBeNull();
  });

  // 카메라 far 는 500 이고 하늘돔은 2000 이다. 컬링을 끄지 않으면 통째로 사라진다.
  it('하늘돔을 프러스텀 컬링에서 뺀다', () => {
    const {ctx, scene} = context();
    stage(ctx).apply(env({sky: SKY}));

    const sky = scene.children.find((c: any) => c instanceof FakeSky) as FakeSky;
    expect(sky.frustumCulled).toBe(false);
    expect(sky.userData.noBounds).toBe(true);
  });

  it('스튜디오 프리셋은 하늘돔 대신 단색 배경을 쓴다', () => {
    const {ctx, scene} = context();
    stage(ctx).apply(env({sky: {...SKY, preset: 'studio'}}));

    expect(scene.children.some((c: any) => c instanceof FakeSky)).toBe(false);
    expect(scene.background).not.toBeNull();
  });

  it('하늘의 그림자 스위치를 태양에 건다', () => {
    const {ctx, scene} = context();
    stage(ctx).apply(env({sky: {...SKY, shadows: false}}));

    const sun = scene.children.find(
      (c: any) => c instanceof FakeDirectionalLight
    ) as FakeDirectionalLight;
    expect(sun.castShadow).toBe(false);
  });

  // VR 설정과 하늘 파라미터가 **둘 다** 켜져야 그림자가 진다 — 헤드셋에서 프레임을
  // 지키는 마지막 레버가 손목 패널이다.
  it('VR 설정이 그림자를 끄면 하늘이 켜도 지지 않는다', () => {
    const {ctx, scene} = context();
    stage(ctx).apply(env({sky: SKY}), {shadows: false});

    const sun = scene.children.find(
      (c: any) => c instanceof FakeDirectionalLight
    ) as FakeDirectionalLight;
    expect(sun.castShadow).toBe(false);
  });

  it('XR 세션에서는 그림자 맵을 줄이고 포비에이션을 켠다', () => {
    const {ctx, scene, setFoveation} = context();
    stage(ctx).apply(env({sky: SKY}), {xr: true});

    const sun = scene.children.find(
      (c: any) => c instanceof FakeDirectionalLight
    ) as FakeDirectionalLight;
    expect(sun.shadow.mapSize.width).toBe(1024);
    expect(setFoveation).toHaveBeenCalledWith(1);
  });

  it('실내 보정이 반구광 세기에 더해지고 상한에서 멈춘다', () => {
    const {ctx, scene} = context();
    stage(ctx).apply(env({sky: SKY, interiorAmbient: 99}));

    const hemi = scene.children.find(
      (c: any) => c instanceof FakeHemisphereLight
    ) as FakeHemisphereLight;
    expect(hemi.intensity).toBe(2);
  });

  it('하늘을 빼면 조명·안개·배경을 도로 걷는다', () => {
    const {ctx, scene} = context();
    const s = stage(ctx);
    s.apply(env({sky: SKY}));
    expect(s.ownsLighting()).toBe(true);

    s.apply(env({sky: null, signature: ''}));

    expect(s.ownsLighting()).toBe(false);
    expect(scene.children.some((c: any) => c instanceof FakeDirectionalLight)).toBe(
      false
    );
    expect(scene.fog).toBeNull();
  });
});

describe('환경 스테이지 — 지면', () => {
  it('바닥을 깔고 피킹·경계에서 뺀다', () => {
    const {ctx, scene} = context();
    stage(ctx).apply(env({ground: GROUND}));

    const ground = scene.children.find((c: any) => c instanceof FakeMesh) as FakeMesh;
    expect(ground.receiveShadow).toBe(true);
    expect(ground.userData.noBounds).toBe(true);
    // 지평선까지 덮는 면이 클릭을 잡으면 빈 곳 클릭이 전부 바닥 선택이 된다.
    expect(ground.raycast()).toBeUndefined();
    expect(ground.position.y).toBeLessThan(0);
  });

  it('지면을 빼면 걷어 낸다', () => {
    const {ctx, scene} = context();
    const s = stage(ctx);
    s.apply(env({ground: GROUND}));
    s.apply(env({ground: null, signature: 'none'}));

    expect(scene.children.some((c: any) => c instanceof FakeMesh)).toBe(false);
  });
});

describe('환경 스테이지 — 적용 판정', () => {
  // 노드 배열은 프레임마다 새 객체지만 내용은 대개 그대로다. 다시 세우면 환경맵을
  // 또 굽는다.
  it('지문이 같으면 아무 일도 하지 않는다', () => {
    const {ctx, scene} = context();
    const s = stage(ctx);
    s.apply(env({sky: SKY, signature: 'same'}));
    const before = scene.children.length;
    s.apply(env({sky: SKY, signature: 'same'}));

    expect(scene.children.length).toBe(before);
  });

  it('XR 진입은 지문이 같아도 다시 적용한다', () => {
    const {ctx, scene, setFoveation} = context();
    const s = stage(ctx);
    s.apply(env({sky: SKY, signature: 'same'}));
    s.apply(env({sky: SKY, signature: 'same'}), {xr: true});

    const sun = scene.children.find(
      (c: any) => c instanceof FakeDirectionalLight
    ) as FakeDirectionalLight;
    expect(sun.shadow.mapSize.width).toBe(1024);
    expect(setFoveation).toHaveBeenCalled();
  });
});

describe('환경 스테이지 — 환경맵', () => {
  // 슬라이더를 끌 때마다 구우면 프레임이 통째로 멈춘다.
  it('연달아 적용해도 한 번만 굽는다', () => {
    const {ctx} = context();
    const s = stage(ctx);
    s.apply(env({sky: SKY, signature: 'a'}));
    s.apply(env({sky: {...SKY, haze: 0.5}, signature: 'b'}));
    s.apply(env({sky: {...SKY, haze: 0.8}, signature: 'c'}));

    expect(pmremInstances).toHaveLength(0);
    vi.runAllTimers();
    expect(pmremInstances).toHaveLength(1);
    expect(pmremInstances[0].bakes).toBe(1);
  });

  it('굽기 전에 버려지면 굽지 않는다', () => {
    const {ctx} = context();
    const s = stage(ctx);
    s.apply(env({sky: SKY}));
    s.dispose();
    vi.runAllTimers();

    expect(pmremInstances).toHaveLength(0);
  });

  it('굽고 나면 하늘이 씬으로 돌아온다', () => {
    const {ctx, scene} = context();
    stage(ctx).apply(env({sky: SKY}));
    vi.runAllTimers();

    expect(scene.children.some((c: any) => c instanceof FakeSky)).toBe(true);
    expect(scene.environment).not.toBeNull();
  });
});

describe('환경 스테이지 — tick', () => {
  // 씬 전체(수백 m)를 그림자 한 장에 담으면 다 흐릿하다. 사용자 주변만 따라간다.
  it('그림자 광원이 초점을 따라간다', () => {
    const {ctx, scene} = context();
    const s = stage(ctx);
    s.apply(env({sky: SKY}));
    s.tick(0.016, [100, 0, -40]);

    const sun = scene.children.find(
      (c: any) => c instanceof FakeDirectionalLight
    ) as FakeDirectionalLight;
    expect(sun.target.position.x).toBe(100);
    expect(sun.target.position.z).toBe(-40);
    expect(sun.position.x).toBeGreaterThan(100);
  });

  it('먼지가 초점 주변을 돌며 위로 흐른다', () => {
    const {ctx, scene} = context();
    const s = stage(ctx);
    s.apply(env({particles: {count: 20, radius: 10, height: 4, size: 0.05, speed: 1}}));
    s.tick(0.5, [50, 0, 50]);

    const points = scene.children.find(
      (c: any) => c.geometry?.attributes?.position
    ) as any;
    const array = points.geometry.getAttribute('position').array as Float32Array;
    expect(points.geometry.getAttribute('position').needsUpdate).toBe(true);
    for (let i = 0; i < array.length; i += 3) {
      expect(Math.abs(array[i] - 50)).toBeLessThanOrEqual(10.001);
      expect(array[i + 1]).toBeGreaterThanOrEqual(0);
      expect(array[i + 1]).toBeLessThanOrEqual(4.001);
    }
  });

  it('환경이 없으면 tick 이 아무 일도 하지 않는다', () => {
    const {ctx} = context();
    expect(() => stage(ctx).tick(0.016, [0, 0, 0])).not.toThrow();
  });
});

describe('환경 스테이지 — dispose', () => {
  it('세운 것을 모두 걷고 그 뒤 apply 를 무시한다', () => {
    const {ctx, scene} = context();
    const s = stage(ctx);
    s.apply(
      env({
        sky: SKY,
        ground: GROUND,
        particles: {count: 5, radius: 3, height: 2, size: 0.05, speed: 1},
      })
    );
    vi.runAllTimers();
    s.dispose();

    expect(scene.children).toHaveLength(0);
    expect(pmremInstances[0].disposed).toBe(true);

    s.apply(env({sky: SKY, signature: 'after'}));
    expect(scene.children).toHaveLength(0);
  });
});
/* eslint-enable @typescript-eslint/no-explicit-any */
