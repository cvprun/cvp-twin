import {describe, expect, it} from 'vitest';

import type {NodeTransform, Vec3} from '@/lib/modeler/types';
import {createTwinNode} from '@/lib/twin/document';

import {SCENE_CAMERA_EYE} from '@/lib/twin/parametric/builders/scene-camera';
import {
  FRUSTUM_SEGMENTS,
  cameraQuatFromNode,
  cameraViewFromTransform,
  eulerDegFromQuat,
  frustumLines,
  isSceneCameraNode,
  multiplyQuat,
  nextCameraId,
  nodeTransformFromCamera,
  quatFromEulerDeg,
  rotateVec,
} from '@/lib/twin/view-camera';

function expectVec(actual: Vec3, expected: Vec3, digits = 6) {
  actual.forEach((v, i) => expect(v).toBeCloseTo(expected[i], digits));
}

const identity: NodeTransform = {
  position: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
};

describe('cameraViewFromTransform', () => {
  it('회전 없는 노드는 +X 를 보고 +Y 가 위다', () => {
    const view = cameraViewFromTransform(identity, 50);
    expectVec(view.eye, SCENE_CAMERA_EYE);
    expectVec(view.target, [SCENE_CAMERA_EYE[0] + 1, SCENE_CAMERA_EYE[1], 0]);
    expectVec(view.up, [0, 1, 0]);
    expect(view.fov).toBe(50);
  });

  it('yaw 90° 면 −Z 를 본다 — TwinCanvas 의 이동 규약(cos, −sin)과 같다', () => {
    const view = cameraViewFromTransform({...identity, rotation: [0, 90, 0]}, 50);
    const forward: Vec3 = [
      view.target[0] - view.eye[0],
      view.target[1] - view.eye[1],
      view.target[2] - view.eye[2],
    ];
    expectVec(forward, [0, 0, -1]);
  });

  it('pitch(Z 회전 양수)면 위를 본다', () => {
    const view = cameraViewFromTransform({...identity, rotation: [0, 0, 30]}, 50);
    expect(view.target[1]).toBeGreaterThan(view.eye[1]);
  });

  it('광학 중심은 노드 회전을 따라 돈다', () => {
    const view = cameraViewFromTransform(
      {position: [2, 0, 3], rotation: [0, 0, 90]},
      50
    );
    // 로컬 +Y 오프셋이 Z 회전 90° 로 −X 를 향한다.
    expectVec(view.eye, [2 - SCENE_CAMERA_EYE[1], 0, 3]);
  });
});

describe('quaternion helpers', () => {
  it('quatFromEulerDeg ↔ eulerDegFromQuat 왕복', () => {
    const rotation: Vec3 = [10, 35, -20];
    expectVec(eulerDegFromQuat(quatFromEulerDeg(rotation)), rotation);
  });

  it('rotateVec 는 Y 회전에서 X 를 −Z 로 보낸다', () => {
    expectVec(rotateVec(quatFromEulerDeg([0, 90, 0]), [1, 0, 0]), [0, 0, -1]);
  });

  it('multiplyQuat 는 오른쪽을 먼저 적용한다', () => {
    const a = quatFromEulerDeg([0, 90, 0]);
    const b = quatFromEulerDeg([90, 0, 0]);
    const v: Vec3 = [0, 1, 0];
    expectVec(rotateVec(multiplyQuat(a, b), v), rotateVec(a, rotateVec(b, v)));
  });
});

describe('nodeTransformFromCamera', () => {
  it('노드 → 카메라 → 노드 왕복이 변형을 보존한다', () => {
    const original: NodeTransform = {
      position: [3, 0.5, -2],
      rotation: [10, 35, -20],
      scale: [1, 2, 1],
    };
    const nodeQuat = quatFromEulerDeg(original.rotation);
    const eye: Vec3 = [
      original.position[0] + rotateVec(nodeQuat, SCENE_CAMERA_EYE)[0],
      original.position[1] + rotateVec(nodeQuat, SCENE_CAMERA_EYE)[1],
      original.position[2] + rotateVec(nodeQuat, SCENE_CAMERA_EYE)[2],
    ];
    const back = nodeTransformFromCamera(eye, cameraQuatFromNode(nodeQuat), original);
    expectVec(back.position, original.position);
    expectVec(back.rotation, original.rotation);
    expect(back.scale).toEqual(original.scale);
  });

  it('−Z 를 보는 기본 카메라는 회전 +90°(Y) 노드가 된다', () => {
    const t = nodeTransformFromCamera(
      [0, SCENE_CAMERA_EYE[1], 0],
      [0, 0, 0, 1],
      identity
    );
    expectVec(t.position, [0, 0, 0]);
    expectVec(t.rotation, [0, 90, 0]);
    expect(t.scale).toEqual(identity.scale);
  });
});

describe('frustumLines', () => {
  it('선분 수와 유한성', () => {
    const lines = frustumLines(50, 16 / 9, 6);
    expect(lines.length).toBe(FRUSTUM_SEGMENTS * 6);
    expect(Array.from(lines).every(Number.isFinite)).toBe(true);
  });

  it('먼 면의 폭·높이가 fov·aspect·range 를 따른다', () => {
    const fov = 60;
    const aspect = 4 / 3;
    const range = 5;
    const lines = frustumLines(fov, aspect, range);
    const halfH = range * Math.tan((fov * Math.PI) / 360);
    // 두 번째 선분(eye → tr)의 끝점이 오른쪽 위 모서리.
    const tr: Vec3 = [lines[9], lines[10], lines[11]];
    expect(tr[0]).toBeCloseTo(SCENE_CAMERA_EYE[0] + range);
    expect(tr[1] - SCENE_CAMERA_EYE[1]).toBeCloseTo(halfH);
    expect(tr[2] - SCENE_CAMERA_EYE[2]).toBeCloseTo(halfH * aspect);
    // 모서리 선분은 전부 광학 중심에서 시작한다.
    for (let i = 0; i < 4; i++) {
      expectVec([lines[i * 6], lines[i * 6 + 1], lines[i * 6 + 2]], SCENE_CAMERA_EYE);
    }
  });
});

describe('nextCameraId', () => {
  const nodes = [
    {id: 'belt', source: {kind: 'parametric', builderId: 'conveyor-belt', params: {}}},
    {id: 'cam1', source: {kind: 'parametric', builderId: 'scene-camera', params: {}}},
    {id: 'cam2', source: {kind: 'parametric', builderId: 'scene-camera', params: {}}},
  ] as unknown as import('@/lib/twin/document').TwinNode[];

  it('카메라가 없으면 null', () => {
    expect(nextCameraId([nodes[0]], null)).toBeNull();
  });

  it('활성이 없으면 첫 카메라, 있으면 다음, 끝에서는 처음으로', () => {
    expect(nextCameraId(nodes, null)).toBe('cam1');
    expect(nextCameraId(nodes, 'cam1')).toBe('cam2');
    expect(nextCameraId(nodes, 'cam2')).toBe('cam1');
  });

  it('모르는 활성 id 는 첫 카메라로 간다', () => {
    expect(nextCameraId(nodes, 'gone')).toBe('cam1');
  });
});

describe('isSceneCameraNode', () => {
  // 카메라 판정은 빌더 id 로만 한다. 이름이 'Camera' 인 GLB 를 올렸다고 View
  // 메뉴에 시점이 생기면, 고를 수는 있는데 프러스텀도 fov 도 없는 항목이 된다.
  it('scene-camera 빌더만 카메라다', () => {
    const camera = createTwinNode({
      kind: 'parametric',
      builderId: 'scene-camera',
      params: {},
    });
    const model = createTwinNode({
      kind: 'model',
      modelId: 'm1',
      key: 'Twin/models/abc/camera.glb',
    });

    expect(isSceneCameraNode(camera)).toBe(true);
    expect(isSceneCameraNode(model)).toBe(false);
  });
});
