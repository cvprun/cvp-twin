import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

import {pick} from '@/lib/twin/parametric/builders/shared';

/**
 * 씬 카메라 — Blender 의 카메라 오브젝트에 해당한다. 설비가 아니라 **시점**이다.
 *
 * View 메뉴(또는 Numpad 0)가 이 노드의 위치·회전·`fov` 로 뷰어 카메라를 옮긴다.
 * 그래서 이 빌더가 정하는 것은 두 가지뿐이다 — 렌즈가 어느 쪽인가(+X, 다른 빌더의
 * 진행 방향과 같다), 광학 중심이 어디인가(`SCENE_CAMERA_EYE`). 프러스텀 선은
 * 삼각형만 내는 `MeshBuilder` 로 그릴 수 없어 캔버스가 얹는다.
 *
 * 원점은 Blender 처럼 광학 중심이 아니라 **본체 바닥**이다. 카탈로그 규약(바닥 위)을
 * 지켜야 에디터 스냅·바닥 내리기가 다른 노드와 같이 적용된다.
 */
export const SCENE_CAMERA_ID = 'scene-camera';

/** 노드 로컬 좌표의 광학 중심. 뷰 계산과 '시점을 카메라에 맞추기' 가 같은 값을 쓴다. */
export const SCENE_CAMERA_EYE: Vec3 = [0, 0.14, 0];

export const CAMERA_ASPECTS = ['wide', 'standard', 'square', 'portrait'] as const;
export type CameraAspect = (typeof CAMERA_ASPECTS)[number];

/** 프러스텀 먼 면의 가로:세로. */
export function cameraAspectRatio(option: CameraAspect): number {
  switch (option) {
    case 'wide':
      return 16 / 9;
    case 'standard':
      return 4 / 3;
    case 'square':
      return 1;
    case 'portrait':
      return 9 / 16;
  }
}

export function cameraAspectFromParams(params: ParamValues): CameraAspect {
  return pick(params.aspect, CAMERA_ASPECTS, 'wide');
}

const BODY_W = 0.28;
const BODY_H = 0.2;
const BODY_D = 0.16;

const sceneCamera: ParametricBuilder = {
  id: SCENE_CAMERA_ID,
  nameKey: 'sceneCamera',
  category: 'sensor',
  tags: ['camera', 'view', 'viewpoint', 'blender'],
  params: {
    fov: {
      kind: 'number',
      labelKey: 'fov',
      default: 50,
      min: 10,
      max: 120,
      step: 1,
      unit: 'deg',
    },
    aspect: {
      kind: 'enum',
      labelKey: 'aspect',
      default: 'wide',
      options: CAMERA_ASPECTS,
    },
    range: {
      kind: 'number',
      labelKey: 'range',
      default: 6,
      min: 0.5,
      max: 50,
      step: 0.5,
      unit: 'm',
    },
  },
  build() {
    // 파라미터는 전부 시점 쪽 몫이다. 본체는 파라미터와 무관하게 같은 실루엣이어야
    // FOV 를 바꿀 때마다 씬에서 카메라의 크기가 들썩이지 않는다.
    const [, eyeY] = SCENE_CAMERA_EYE;
    const mesh = new MeshBuilder();
    const front = BODY_W / 2;
    const toFront = {z: -Math.PI / 2};
    const toBack = {z: Math.PI / 2};

    // 발판 + 짧은 기둥 + 헤드 판. 원점이 발밑이라는 것을 실루엣이 말해 준다.
    mesh.material('steel');
    mesh.bevelBox(0.12, 0.012, 0.12, {at: [0, 0.006, 0], bevel: 0.004});
    mesh.cylinder(0.016, 0.022, eyeY - BODY_H / 2 - 0.02, {
      at: [0, (eyeY - BODY_H / 2 + 0.004) / 2, 0],
      segments: 12,
      material: 'chrome',
    });
    mesh.box(0.1, 0.008, 0.08, {at: [0, eyeY - BODY_H / 2 - 0.004, 0]});

    // 본체 — 모서리를 굴린 몸통과 옆구리의 고무 그립. 광학 중심이 몸통 중심이다.
    mesh.bevelBox(BODY_W, BODY_H, BODY_D, {
      at: [0, eyeY, 0],
      bevel: 0.018,
      material: 'frame',
    });
    mesh.material('rubber');
    for (const s of [-1, 1]) {
      mesh.box(BODY_W * 0.6, BODY_H * 0.55, 0.002, {
        at: [-0.02, eyeY - 0.015, s * (BODY_D / 2 + 0.001)],
      });
    }

    // 렌즈. +X 가 조준선 — 회전만 주면 렌즈가 향하는 곳이 곧 시점이 된다. 경통의 단(마운트 · 포커스 링 ·
    // 후드)이 있어야 상자에 꽂힌 원통이 아니라 렌즈로 읽힌다.
    mesh.lathe(
      [
        [0.05, 0],
        [0.05, 0.012],
        [0.054, 0.014],
        [0.054, 0.05],
        [0.06, 0.054],
        [0.06, 0.08],
        [0.05, 0.083],
      ],
      {at: [front, eyeY, 0], rotation: toFront, segments: 18, crease: 50}
    );
    mesh.cylinder(0.0555, 0.0555, 0.024, {
      at: [front + 0.03, eyeY, 0],
      rotation: toFront,
      segments: 18,
      caps: false,
      material: 'chrome',
    });
    mesh.cylinder(0.048, 0.048, 0.004, {
      at: [front + 0.079, eyeY, 0],
      rotation: toFront,
      segments: 18,
      material: 'glass',
    });

    // 위쪽 ▲ — Blender 카메라 아이콘의 그 삼각형. 어느 쪽이 위인지(롤)를 알려 준다.
    mesh.extrude(
      [
        [-0.07, 0],
        [0.07, 0],
        [0, 0.08],
      ],
      0.03,
      {at: [0, eyeY + BODY_H / 2, 0], material: 'accent'}
    );
    // 탤리 램프 — 앞면 윗모서리의 작은 붉은 등. 카메라가 "지금 이 시점" 임을 알리는 실물의 표식이다.
    mesh.box(0.016, 0.012, 0.016, {
      at: [front + 0.002, eyeY + BODY_H / 2 - 0.03, BODY_D / 2 - 0.03],
      material: 'signal',
    });

    // 뒤쪽 아이컵과 작은 모니터. 앞뒤가 한눈에 갈린다.
    mesh.lathe(
      [
        [0.018, 0],
        [0.018, 0.016],
        [0.024, 0.026],
        [0.03, 0.038],
        [0.022, 0.04],
        [0, 0.034],
      ],
      {
        at: [-front, eyeY + 0.045, 0.03],
        rotation: toBack,
        segments: 12,
        material: 'rubber',
      }
    );
    mesh.box(0.003, BODY_H * 0.42, BODY_D * 0.55, {
      at: [-front - 0.0015, eyeY - 0.035, -0.01],
      material: 'screen',
    });

    return mesh.finish();
  },
};

export default sceneCamera;
