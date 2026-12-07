/**
 * 파생된 환경(`DerivedEnvironment`)을 three 씬에 얹는다.
 *
 * 이 모듈만이 three 를 안다. `derive.ts` 가 "무엇을 세울까"를 정하고 여기가 세운다 —
 * 그래서 문서 → 환경 규칙은 렌더러 없이, 세우는 일은 스텁으로 테스트된다.
 *
 * three 모듈을 인자로 받는 이유는 `immersive-rig.ts` 와 같다. 3D 번들은 무거워
 * 동적 import 로만 오고, 테스트는 최소 스텁을 넘긴다.
 */
import type {DerivedEnvironment} from '@/lib/twin/environment/derive';
import {groundTexture} from '@/lib/twin/environment/ground-texture';
import {SKY_PRESETS, sunDirection} from '@/lib/twin/environment/presets';

/* eslint-disable @typescript-eslint/no-explicit-any -- three 객체를 스텁으로도 받는다 */
type Any = any;

type ThreeModule = typeof import('three');
type Vec3 = readonly [number, number, number];

/** 하늘돔 한 변(m). 카메라 far(500)보다 크므로 컬링을 꺼야 보인다. */
const SKY_SCALE = 2000;
/** 그림자 카메라가 덮는 반경(m). 사용자 주변만 선명하면 접지감이 산다. */
const SHADOW_RADIUS = 30;
const SHADOW_MAP_DESKTOP = 2048;
/** VR 은 두 눈을 그린다 — 2048 PCFSoft 는 Quest 2 의 프레임을 떨어뜨린다. */
const SHADOW_MAP_XR = 1024;
/** 환경맵 굽기 지연(ms). 슬라이더를 끌 때마다 구우면 프레임이 튄다. */
const PMREM_DEBOUNCE_MS = 150;
/** 반구광 세기 상한. 실내 셸을 여러 채 놓아도 화면이 지나치게 밝아지지 않게. */
const AMBIENT_CEILING = 2;

/**
 * addons 의존. `Sky` 는 three 본체가 아니라 `three/addons/objects/Sky.js` 에 있어
 * `ThreeModule` 로는 닿지 않는다. 소비자가 동적 import 로 받아 넘긴다 —
 * `TransformControls` 를 다루는 방식과 같다.
 */
export interface EnvironmentStageDeps {
  Sky: new () => unknown;
}

/**
 * 스테이지가 쓰는 캔버스 자원.
 *
 * three 의 실제 타입을 그대로 쓴다 — `Scene.add` 는 가변 인자 `Object3D` 를 받고
 * `this` 를 돌려주는데, 이를 흉내 내는 구조적 타입을 만들면 실제 씬이 오히려
 * 안 들어온다. 테스트 스텁은 자기 쪽에서 캐스팅한다.
 */
export interface EnvironmentStageContext {
  scene: import('three').Scene;
  renderer: {
    toneMappingExposure: number;
    capabilities?: {getMaxAnisotropy?: () => number};
    xr?: {isPresenting?: boolean; setFoveation?: (value: number) => void};
  };
}

export interface EnvironmentApplyOptions {
  /** 뷰어·몰입이면 기즈모를 숨겨야 한다(가시성은 캔버스가 정한다). 여기선 미사용. */
  readOnly?: boolean;
  /** XR 세션 중인가. 그림자 해상도와 포비에이션이 갈린다. */
  xr?: boolean;
  /** VR 설정의 그림자 토글. 하늘돔 파라미터와 **둘 다** 켜져야 그림자가 진다. */
  shadows?: boolean;
}

export interface EnvironmentStage {
  apply: (env: DerivedEnvironment, options?: EnvironmentApplyOptions) => void;
  /** 매 프레임. `focus` 는 그림자·먼지가 따라갈 지점(궤도 타깃 또는 리그 위치). */
  tick: (dt: number, focus: Vec3) => void;
  /** 하늘이 조명을 가져갔는가. 캔버스가 폴백 조명을 끌지 판단한다. */
  ownsLighting: () => boolean;
  dispose: () => void;
}

export function createEnvironmentStage(
  three: ThreeModule,
  ctx: EnvironmentStageContext,
  deps: EnvironmentStageDeps
): EnvironmentStage {
  // three 의 `Scene` 은 `background`·`environment`·`fog` 의 형이 좁아, 스텁 텍스처를
  // 넣는 이 모듈에서는 헐겁게 다룬다.
  const scene = ctx.scene as Any;
  const {renderer} = ctx;

  let sky: Any = null;
  let sun: Any = null;
  let hemi: Any = null;
  let ground: Any = null;
  let groundMap: Any = null;
  let particles: Any = null;
  let shaftGroup: Any = null;
  let pmrem: Any = null;
  let envTarget: Any = null;
  let roomTarget: Any = null;

  let applied: string | null = null;
  let optionsKey = '';
  let current: DerivedEnvironment | null = null;
  let disposed = false;
  let pmremTimer: ReturnType<typeof setTimeout> | null = null;
  /** 먼지의 로컬 오프셋. 월드 위치는 매 프레임 `focus` 에 더해 만든다. */
  let motes: Float32Array | null = null;

  function anisotropy(): number {
    const max = renderer.capabilities?.getMaxAnisotropy?.() ?? 1;
    return Math.min(8, Math.max(1, max));
  }

  function clearSky(): void {
    if (sky) {
      scene.remove(sky);
      sky.geometry?.dispose?.();
      sky.material?.dispose?.();
      sky = null;
    }
    if (sun) {
      scene.remove(sun);
      scene.remove(sun.target);
      sun.dispose?.();
      sun = null;
    }
    if (hemi) {
      scene.remove(hemi);
      hemi.dispose?.();
      hemi = null;
    }
    scene.fog = null;
    scene.background = null;
    if (envTarget) {
      envTarget.dispose?.();
      envTarget = null;
    }
    if (roomTarget) {
      roomTarget.dispose?.();
      roomTarget = null;
    }
    scene.environment = null;
  }

  function clearGround(): void {
    if (ground) {
      scene.remove(ground);
      ground.geometry?.dispose?.();
      ground.material?.dispose?.();
      ground = null;
    }
    if (groundMap) {
      groundMap.dispose?.();
      groundMap = null;
    }
  }

  function clearParticles(): void {
    if (particles) {
      scene.remove(particles);
      particles.geometry?.dispose?.();
      particles.material?.dispose?.();
      particles = null;
      motes = null;
    }
  }

  function clearShafts(): void {
    if (shaftGroup) {
      scene.remove(shaftGroup);
      for (const child of [...(shaftGroup.children ?? [])]) {
        child.geometry?.dispose?.();
        child.material?.dispose?.();
      }
      shaftGroup = null;
    }
  }

  /**
   * 환경맵을 굽는다. 이것이 없으면 metalness 가 높은 재질이 반사할 것이 없어 죽은
   * 회색이 된다. 디바운스하는 이유는 굽는 비용이 프레임 하나를 통째로 먹기 때문이다.
   */
  function scheduleEnvMap(useSky: boolean): void {
    if (pmremTimer) {
      clearTimeout(pmremTimer);
    }
    pmremTimer = setTimeout(() => {
      pmremTimer = null;
      if (disposed) {
        return;
      }
      try {
        pmrem = pmrem ?? new three.PMREMGenerator(renderer as Any);
        const previous = envTarget;
        if (useSky && sky) {
          const holder = new three.Scene();
          holder.add(sky);
          envTarget = pmrem.fromScene(holder as Any, 0.02);
          // 굽고 나면 하늘은 다시 씬으로 돌려놓는다 — 배경으로 보여야 한다.
          holder.remove(sky);
          scene.add(sky);
        } else {
          envTarget = pmrem.fromScene(new three.Scene(), 0.04);
        }
        scene.environment = envTarget?.texture ?? null;
        previous?.dispose?.();
      } catch {
        // 환경맵은 화질 보정이다. 굽지 못해도 씬은 서야 한다.
      }
    }, PMREM_DEBOUNCE_MS);
  }

  function buildSky(env: DerivedEnvironment, options: EnvironmentApplyOptions): void {
    const spec = env.sky;
    if (!spec) {
      clearSky();
      return;
    }
    const preset = SKY_PRESETS[spec.preset];
    const dir = sunDirection(spec.sunElevation, spec.sunAzimuth);

    if (preset.dome) {
      if (!sky) {
        sky = new deps.Sky() as Any;
        sky.scale.setScalar(SKY_SCALE);
        // 카메라 far(500) 밖이라 컬링을 끄지 않으면 통째로 사라진다. far 를 올리면
        // near 0.01 과의 폭이 벌어져 깊이 정밀도가 떨어진다 — 그쪽이 더 비싸다.
        sky.frustumCulled = false;
        sky.userData.noBounds = true;
        sky.raycast = () => {};
        scene.add(sky);
      }
      const u = sky.material.uniforms;
      // `haze` 가 탁도를 한 번 더 민다 — 프리셋이 날씨, haze 가 그날의 대기다.
      u.turbidity.value = preset.turbidity + spec.haze * 8;
      u.rayleigh.value = preset.rayleigh;
      u.mieCoefficient.value = preset.mieCoefficient;
      u.mieDirectionalG.value = preset.mieDirectionalG;
      u.sunPosition.value.set(dir[0], dir[1], dir[2]);
      scene.background = null;
    } else {
      if (sky) {
        scene.remove(sky);
        sky.geometry?.dispose?.();
        sky.material?.dispose?.();
        sky = null;
      }
      scene.background = new three.Color(preset.backgroundColor);
    }

    if (!sun) {
      sun = new three.DirectionalLight(0xffffff, 1);
      sun.shadow.camera.left = -SHADOW_RADIUS;
      sun.shadow.camera.right = SHADOW_RADIUS;
      sun.shadow.camera.top = SHADOW_RADIUS;
      sun.shadow.camera.bottom = -SHADOW_RADIUS;
      sun.shadow.camera.near = 0.5;
      sun.shadow.camera.far = 200;
      // 자기 그림자의 계단(acne)을 없애는 최소값. 더 키우면 발밑 그림자가 물체에서 떨어져 보인다.
      sun.shadow.bias = -0.0006;
      sun.shadow.normalBias = 0.02;
      scene.add(sun);
      // 타깃이 씬에 없으면 행렬이 갱신되지 않아 그림자가 원점에 붙박인다.
      scene.add(sun.target);
    }
    sun.color.setHex(preset.sunColor);
    sun.intensity = preset.sunIntensity;
    sun.castShadow = spec.shadows && options.shadows !== false;
    const mapSize = options.xr ? SHADOW_MAP_XR : SHADOW_MAP_DESKTOP;
    if (sun.shadow.mapSize.width !== mapSize) {
      sun.shadow.mapSize.set(mapSize, mapSize);
      // 크기를 바꾸면 이미 할당된 맵을 버려야 새 크기로 다시 잡힌다.
      sun.shadow.map?.dispose?.();
      sun.shadow.map = null;
    }

    if (!hemi) {
      hemi = new three.HemisphereLight(0xffffff, 0xffffff, 1);
      scene.add(hemi);
    }
    hemi.color.setHex(preset.skyColor);
    hemi.groundColor.setHex(preset.groundColor);
    hemi.intensity = Math.min(
      AMBIENT_CEILING,
      preset.hemiIntensity + env.interiorAmbient
    );

    const density = preset.fogDensity * (0.4 + spec.haze * 1.6);
    scene.fog = density > 0 ? new three.FogExp2(preset.fogColor, density) : null;
    renderer.toneMappingExposure = preset.exposure * spec.exposure;
    scheduleEnvMap(preset.dome);
  }

  function buildGround(env: DerivedEnvironment): void {
    const spec = env.ground;
    if (!spec) {
      clearGround();
      return;
    }
    clearGround();
    groundMap = groundTexture(three, {
      surface: spec.surface,
      tint: spec.tint,
      walkways: spec.walkways,
      tileSize: spec.tileSize,
      size: spec.size,
      anisotropy: anisotropy(),
    });
    const geometry = new three.PlaneGeometry(spec.size, spec.size);
    const material = new three.MeshStandardMaterial({
      map: groundMap as Any,
      roughness: 0.95,
      metalness: 0,
    });
    ground = new three.Mesh(geometry, material);
    ground.rotation.x = -Math.PI / 2;
    // 그리드 선·바닥 표시와 z-fight 하지 않게 약간 아래.
    ground.position.y = -0.01;
    ground.receiveShadow = true;
    // 지평선까지 덮는 면이 클릭을 잡으면 빈 곳 클릭이 전부 바닥 선택이 되고,
    // 맞춤 경계에 들어가면 "전체 맞춤" 이 설비가 아니라 바닥에 맞춰진다.
    ground.raycast = () => {};
    ground.userData.noBounds = true;
    scene.add(ground);
  }

  function buildParticles(env: DerivedEnvironment): void {
    const spec = env.particles;
    if (!spec) {
      clearParticles();
      return;
    }
    clearParticles();
    const count = Math.max(1, Math.round(spec.count));
    motes = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.sqrt(Math.random()) * spec.radius;
      motes[i * 3] = Math.cos(angle) * radius;
      motes[i * 3 + 1] = Math.random() * spec.height;
      motes[i * 3 + 2] = Math.sin(angle) * radius;
    }
    const geometry = new three.BufferGeometry();
    geometry.setAttribute('position', new three.BufferAttribute(motes.slice(), 3));
    const material = new three.PointsMaterial({
      color: 0xfff6e0,
      size: spec.size,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.35,
      // 먼지가 뒤엣것을 가리면 안 된다 — 공기 중의 알갱이지 판이 아니다.
      depthWrite: false,
    });
    particles = new three.Points(geometry, material);
    particles.frustumCulled = false;
    particles.raycast = () => {};
    particles.userData.noBounds = true;
    scene.add(particles);
  }

  function buildShafts(env: DerivedEnvironment): void {
    clearShafts();
    if (env.shafts.length === 0 || !env.sky) {
      return;
    }
    const dir = sunDirection(env.sky.sunElevation, env.sky.sunAzimuth);
    shaftGroup = new three.Group();
    shaftGroup.userData.noBounds = true;
    for (const shaft of env.shafts) {
      const geometry = new three.PlaneGeometry(shaft.width, shaft.length);
      const material = new three.MeshBasicMaterial({
        color: 0xfff3d0,
        transparent: true,
        opacity: 0.08,
        // 빛은 더해지는 것이지 덮는 것이 아니다.
        blending: three.AdditiveBlending,
        depthWrite: false,
        side: three.DoubleSide,
      });
      const mesh = new three.Mesh(geometry, material);
      // 천창에서 태양 반대 방향(빛이 가는 쪽)으로 기울여 내린다.
      mesh.position.set(
        shaft.center[0] - (dir[0] * shaft.length) / 2,
        shaft.center[1] - (dir[1] * shaft.length) / 2,
        shaft.center[2] - (dir[2] * shaft.length) / 2
      );
      mesh.lookAt(
        shaft.center[0] - dir[0] * shaft.length,
        shaft.center[1] - dir[1] * shaft.length,
        shaft.center[2] - dir[2] * shaft.length
      );
      mesh.rotateX(Math.PI / 2);
      mesh.raycast = () => {};
      mesh.userData.noBounds = true;
      shaftGroup.add(mesh);
    }
    scene.add(shaftGroup);
  }

  return {
    apply(env, options = {}) {
      if (disposed) {
        return;
      }
      const key = `${options.xr ? 'xr' : 'flat'}|${options.shadows === false ? 'noshadow' : 'shadow'}`;
      // 노드 배열은 프레임마다 새 객체지만 내용은 대개 그대로다. 지문이 같으면
      // 하늘을 다시 세우지 않는다 — 다시 세우면 환경맵을 또 굽는다.
      if (applied === env.signature && optionsKey === key) {
        return;
      }
      applied = env.signature;
      optionsKey = key;
      current = env;
      buildSky(env, options);
      buildGround(env);
      buildParticles(env);
      buildShafts(env);
      if (options.xr) {
        // 시선 밖을 낮은 해상도로 그린다. 헤드셋에서 프레임을 지키는 가장 싼 레버다.
        renderer.xr?.setFoveation?.(1);
      }
    },

    tick(dt, focus) {
      if (sun) {
        // 씬 전체(수백 m)를 한 장에 담으면 다 흐릿하다. 사용자 주변만 따라간다.
        const dir = current?.sky
          ? sunDirection(current.sky.sunElevation, current.sky.sunAzimuth)
          : ([0.4, 0.8, 0.4] as const);
        sun.position.set(
          focus[0] + dir[0] * 60,
          focus[1] + dir[1] * 60,
          focus[2] + dir[2] * 60
        );
        sun.target.position.set(focus[0], focus[1], focus[2]);
        sun.target.updateMatrixWorld?.();
      }
      if (particles && motes && current?.particles) {
        const spec = current.particles;
        const attribute = particles.geometry.getAttribute('position');
        const array = attribute.array as Float32Array;
        for (let i = 0; i < motes.length; i += 3) {
          motes[i + 1] += spec.speed * dt;
          if (motes[i + 1] > spec.height) {
            motes[i + 1] -= spec.height;
          }
          array[i] = focus[0] + motes[i];
          array[i + 1] = motes[i + 1];
          array[i + 2] = focus[2] + motes[i + 2];
        }
        attribute.needsUpdate = true;
      }
    },

    ownsLighting() {
      return sun !== null;
    },

    dispose() {
      disposed = true;
      if (pmremTimer) {
        clearTimeout(pmremTimer);
        pmremTimer = null;
      }
      clearSky();
      clearGround();
      clearParticles();
      clearShafts();
      // PMREM 은 렌더 타깃을 잡는다. 놓지 않으면 씬을 여닫을 때마다 VRAM 이 샌다.
      pmrem?.dispose?.();
      pmrem = null;
      applied = null;
      current = null;
    },
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */
