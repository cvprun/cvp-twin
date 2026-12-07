import {useEffect, useRef, useState, type ReactNode} from 'react';

import {Loader2} from 'lucide-react';

import {errorMessage} from '@/lib/errors';
import {
  configureRenderer,
  driveControls,
  type ThreeToneMapping,
} from '@/lib/three-renderer';
import {cn} from '@/ui/cn';

import type * as THREE from 'three';
import type {OrbitControls} from 'three/addons/controls/OrbitControls.js';

export interface ThreeCanvasContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  /** 궤도 컨트롤. 소비자가 `target`·이벤트까지 쓰므로 실제 타입을 노출한다. */
  controls?: OrbitControls;
  /**
   * 매 프레임 훅. `dt` 는 직전 프레임부터의 초. 돌려받은 함수로 뗀다.
   *
   * 소비자가 rAF 를 따로 실행하면 안 되는 이유: WebXR 세션 안에서는 `requestAnimationFrame`
   * 이 오지 않는다. 렌더러의 루프(`setAnimationLoop`)만이 헤드셋의 프레임을 받는다.
   */
  onFrame: (hook: (dt: number) => void) => () => void;
}

export type ThreeCanvasReady = (
  ctx: ThreeCanvasContext
) => (() => void) | void | Promise<(() => void) | void>;

interface ThreeCanvasProps {
  onReady: ThreeCanvasReady;
  orbitControls?: boolean;
  /** WebXR 세션을 받을 준비(`renderer.xr.enabled`). 세션이 없으면 아무 일도 없다. */
  xr?: boolean;
  /**
   * 그림자 맵을 켠다. 캐스터(`castShadow` 를 켠 광원)가 없으면 비용이 없으므로,
   * 소비자가 그림자를 쓸 가능성이 있으면 켠 채로 두는 편이 낫다 — 렌더링 도중
   * 켜고 끄면 재질이 전부 다시 컴파일되며 화면이 한 번 멈춘다.
   */
  shadows?: boolean;
  /**
   * `aces` 는 필름 톤 커브(`ACESFilmicToneMapping`). 밝은 하늘과 어두운 실내가 한
   * 화면에 있을 때 흰 곳이 뭉개지지 않는다. 기본은 `none` — 기존 소비자의 색을
   * 바꾸지 않는다.
   */
  toneMapping?: ThreeToneMapping;
  backgroundColor?: string;
  cameraPosition?: [number, number, number];
  className?: string;
  loadingFallback?: ReactNode;
}

export default function ThreeCanvas({
  onReady,
  orbitControls = true,
  xr = false,
  shadows = false,
  toneMapping = 'none',
  backgroundColor = '#0b1220',
  cameraPosition = [4, 3, 6],
  className,
  loadingFallback,
}: ThreeCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let cleanup: (() => void) | void;
    let resizeObserver: ResizeObserver | null = null;
    let consumerCleanup: (() => void) | void;

    (async () => {
      try {
        const THREE = await import('three');
        const OrbitControlsModule = orbitControls
          ? await import('three/addons/controls/OrbitControls.js')
          : null;
        if (cancelled) return;

        const width = container.clientWidth || 1;
        const height = container.clientHeight || 1;

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(backgroundColor);

        const camera = new THREE.PerspectiveCamera(45, width / height, 0.01, 100000);
        camera.position.set(...cameraPosition);
        camera.lookAt(0, 0, 0);

        const renderer = new THREE.WebGLRenderer({antialias: true});
        renderer.xr.enabled = xr;
        configureRenderer(THREE, renderer, {shadows, toneMapping});
        renderer.setSize(width, height);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        container.appendChild(renderer.domElement);

        const controls = OrbitControlsModule
          ? new OrbitControlsModule.OrbitControls(camera, renderer.domElement)
          : undefined;
        if (controls) {
          controls.enableDamping = true;
          controls.dampingFactor = 0.08;
        }

        // 세션이 없으면 three 가 rAF 로, 세션이 열리면 XR 의 프레임 루프로 동작한다.
        // 헤드셋 안에서는 rAF 가 아예 오지 않으므로 이쪽이어야 한다.
        const hooks = new Set<(dt: number) => void>();
        let previous = performance.now();
        const animate = (time: number) => {
          const now = Number.isFinite(time) ? time : performance.now();
          const dt = Math.max(0, (now - previous) / 1000);
          previous = now;
          hooks.forEach(hook => hook(dt));
          // 꺼 둔 컨트롤은 갱신하지 않는다 — three 의 `update()` 에 `enabled` 가드가
          // 없어, 확인 없이 부르면 1인칭 리그가 세운 카메라를 매 프레임 궤도 자리로
          // 되돌린다(`driveControls` 주석 참조).
          driveControls(controls);
          renderer.render(scene, camera);
        };
        renderer.setAnimationLoop(animate);

        resizeObserver = new ResizeObserver(() => {
          const w = container.clientWidth;
          const h = container.clientHeight;
          if (w === 0 || h === 0) return;
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        });
        resizeObserver.observe(container);

        const ctx: ThreeCanvasContext = {
          scene,
          camera,
          renderer,
          controls,
          onFrame: hook => {
            hooks.add(hook);
            return () => {
              hooks.delete(hook);
            };
          },
        };
        consumerCleanup = await onReady(ctx);
        setReady(true);

        cleanup = () => {
          consumerCleanup?.();
          renderer.setAnimationLoop(null);
          hooks.clear();
          resizeObserver?.disconnect();
          controls?.dispose();
          renderer.dispose();
          renderer.domElement.remove();
          scene.traverse((obj: THREE.Object3D) => {
            if ('geometry' in obj && (obj as THREE.Mesh).geometry) {
              (obj as THREE.Mesh).geometry.dispose();
            }
            if ('material' in obj) {
              const material = (obj as THREE.Mesh).material;
              if (Array.isArray(material)) {
                material.forEach(m => m.dispose());
              } else if (material) {
                material.dispose();
              }
            }
          });
        };
      } catch (err) {
        setError(errorMessage(err));
      }
    })();

    return () => {
      cancelled = true;
      cleanup?.();
    };
    // onReady is intentionally only re-run if its identity changes; consumers should memoize.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onReady, orbitControls, xr, shadows, toneMapping, backgroundColor]);

  return (
    <div
      ref={containerRef}
      className={cn('relative h-full w-full overflow-hidden rounded-md', className)}
      data-testid="three-canvas"
      data-ready={ready ? 'true' : 'false'}
    >
      {!ready && !error && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-muted-foreground">
          {loadingFallback ?? <Loader2 className="h-6 w-6 animate-spin" />}
        </div>
      )}
      {error && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-red-500/10 p-4 text-center text-sm text-red-700">
          {error}
        </div>
      )}
    </div>
  );
}
