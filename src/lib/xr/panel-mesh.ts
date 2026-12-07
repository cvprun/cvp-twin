/**
 * 헤드셋 안의 패널 — Canvas2D 를 텍스처로 올린 평면 메시와 레이캐스트 → uv.
 *
 * 무엇을 그리는가는 호출측의 `draw` 콜백이 정한다(`lib/xr/panel.ts` 의 `drawPanel`).
 * 여기는 캔버스·텍스처·메시의 수명과, 레이가 닿은 자리를 **위가 0 인 uv** 로 바꾸는
 * 일만 한다(three 의 `PlaneGeometry` uv 는 아래가 0 이다).
 *
 * 모노 메시는 layer 1·2 를 둘 다 켠다 — 안 그러면 오른눈이 검다(VR·360 로드맵 함정).
 */

import type {PanelContext, PanelSize} from '@/lib/xr/panel';

import type * as THREE from 'three';

export type ThreeModule = typeof import('three');

export interface PanelMeshOptions {
  /** 메시 폭(m). 높이는 픽셀 비율을 따른다. */
  widthM: number;
  px: PanelSize;
}

export interface PanelHit {
  /** 0..1, 왼쪽이 0. */
  u: number;
  /** 0..1, **위가 0**. */
  v: number;
  distance: number;
}

export interface PanelMesh {
  mesh: THREE.Mesh;
  readonly size: PanelSize;
  /** 캔버스를 다시 그리고 텍스처를 올린다. 2D 컨텍스트가 없는 곳(jsdom)에서는 텍스처만 올린다. */
  redraw: (draw: (ctx: PanelContext, size: PanelSize) => void) => void;
  /** 레이가 닿은 곳. 메시가 숨어 있거나 빗나가면 null. */
  hitUv: (raycaster: THREE.Raycaster) => PanelHit | null;
  dispose: () => void;
}

export function createPanelMesh(
  three: ThreeModule,
  options: PanelMeshOptions
): PanelMesh {
  const {px} = options;
  const canvas = document.createElement('canvas');
  canvas.width = px.w;
  canvas.height = px.h;
  // jsdom 은 2D 컨텍스트를 아예 안 주거나(null) 그리기 함수가 빠진 스텁을 준다 —
  // 둘 다 "그릴 수 없다" 로 접고 텍스처만 올린다.
  const raw = canvas.getContext('2d') as PanelContext | null;
  const ctx = raw && typeof raw.fillText === 'function' ? raw : null;

  const texture = new three.CanvasTexture(canvas);
  texture.colorSpace = three.SRGBColorSpace;
  const material = new three.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });
  const geometry = new three.PlaneGeometry(
    options.widthM,
    (options.widthM * px.h) / px.w
  );
  const mesh = new three.Mesh(geometry, material);
  mesh.renderOrder = 10;
  mesh.layers.enable(1);
  mesh.layers.enable(2);
  // 보조 오브젝트 — 노드 피킹·맞춤 경계에서 뺀다. 패널 히트는 `hitUv` 가 따로 한다.
  mesh.userData.noBounds = true;

  return {
    mesh,
    size: px,
    redraw: draw => {
      if (ctx) {
        draw(ctx, px);
      }
      texture.needsUpdate = true;
    },
    hitUv: raycaster => {
      if (!mesh.visible) {
        return null;
      }
      const hit = raycaster.intersectObject(mesh, false)[0];
      if (!hit?.uv) {
        return null;
      }
      return {u: hit.uv.x, v: 1 - hit.uv.y, distance: hit.distance};
    },
    dispose: () => {
      mesh.parent?.remove(mesh);
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
