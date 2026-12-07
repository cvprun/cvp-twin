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

    // 발판 + 페데스탈. 원점이 발밑이라는 것을 실루엣이 말해 준다.
    mesh.material('metal');
    mesh.box(0.12, 0.01, 0.12, {at: [0, 0.005, 0]});
    mesh.cylinder(0.02, 0.025, eyeY - BODY_H / 2 - 0.01, {
      at: [0, (eyeY - BODY_H / 2 + 0.01) / 2, 0],
      segments: 12,
    });

    // 본체. 광학 중심이 상자 중심이다.
    mesh.material('frame');
    mesh.box(BODY_W, BODY_H, BODY_D, {at: [0, eyeY, 0]});

    // 렌즈. +X 가 조준선 — 회전만 주면 렌즈가 향하는 곳이 곧 시점이 된다.
    mesh.cylinder(0.055, 0.06, 0.08, {
      at: [BODY_W / 2 + 0.04, eyeY, 0],
      rotation: {z: -Math.PI / 2},
      segments: 20,
      caps: false,
      material: 'metal',
    });
    mesh.cylinder(0.045, 0.045, 0.006, {
      at: [BODY_W / 2 + 0.08, eyeY, 0],
      rotation: {z: -Math.PI / 2},
      segments: 20,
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

    // 뒤쪽 뷰파인더 돌기. 앞뒤가 한눈에 갈린다.
    mesh.box(0.04, 0.05, 0.05, {
      at: [-BODY_W / 2 - 0.02, eyeY + 0.03, 0],
      material: 'rubber',
    });

    return mesh.finish();
  },
};

export default sceneCamera;
