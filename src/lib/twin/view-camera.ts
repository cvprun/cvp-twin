/**
 * 씬 카메라 노드 ↔ 뷰어 카메라 사이의 순수 수학.
 *
 * three 를 쓰지 않는다. 캔버스는 노드 그룹의 월드 위치·쿼터니언만 넘기고, 여기서
 * 시점(eye·target·up·fov)과 그 역(카메라 → 노드 변형)을 계산한다. 렌더러 없이
 * 단위 테스트되어야 두 규약 — 노드는 로컬 +X 를 보고 three 카메라는 −Z 를 본다 —
 * 의 접합이 맞는지 수치로 증명할 수 있다.
 *
 * 쿼터니언·오일러 수식은 three 의 것과 같다(`Quaternion.setFromEuler` /
 * `Euler.setFromRotationMatrix`, 순서 XYZ). 노드 `rotation` 은 도 단위다.
 */
import type {NodeTransform, Vec3} from '@/lib/modeler/types';
import type {TwinNode} from '@/lib/twin/document';

import {
  SCENE_CAMERA_EYE,
  SCENE_CAMERA_ID,
} from '@/lib/twin/parametric/builders/scene-camera';

/** 단위 쿼터니언 [x, y, z, w]. three 의 `Quaternion` 과 같은 순서. */
export type Quat = readonly [number, number, number, number];

export interface CameraView {
  eye: Vec3;
  /** 시선이 지나는 점. `OrbitControls.target` 이 된다. */
  target: Vec3;
  up: Vec3;
  fov: number;
}

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

/** 노드 로컬 조준 방향. 모든 빌더가 +X 를 진행·조준 방향으로 쓴다. */
const NODE_FORWARD: Vec3 = [1, 0, 0];
const NODE_UP: Vec3 = [0, 1, 0];

/** +X 를 −Z 로 보내는 Y축 +90° 회전. three 카메라의 시선을 노드 규약으로 맞춘다. */
const FORWARD_FIX: Quat = [0, Math.SQRT1_2, 0, Math.SQRT1_2];
const FORWARD_FIX_INVERSE: Quat = [0, -Math.SQRT1_2, 0, Math.SQRT1_2];

export function multiplyQuat(a: Quat, b: Quat): Quat {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    ax * bw + aw * bx + ay * bz - az * by,
    ay * bw + aw * by + az * bx - ax * bz,
    az * bw + aw * bz + ax * by - ay * bx,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

export function rotateVec(q: Quat, v: Vec3): Vec3 {
  const [qx, qy, qz, qw] = q;
  const [vx, vy, vz] = v;
  // t = 2 · (q.xyz × v); v' = v + w·t + q.xyz × t
  const tx = 2 * (qy * vz - qz * vy);
  const ty = 2 * (qz * vx - qx * vz);
  const tz = 2 * (qx * vy - qy * vx);
  return [
    vx + qw * tx + (qy * tz - qz * ty),
    vy + qw * ty + (qz * tx - qx * tz),
    vz + qw * tz + (qx * ty - qy * tx),
  ];
}

/** 노드 `rotation`(도, XYZ) → 쿼터니언. three `Quaternion.setFromEuler` 와 같다. */
export function quatFromEulerDeg(rotation: Vec3): Quat {
  const [x, y, z] = rotation.map(deg => deg * DEG2RAD * 0.5);
  const [c1, s1] = [Math.cos(x), Math.sin(x)];
  const [c2, s2] = [Math.cos(y), Math.sin(y)];
  const [c3, s3] = [Math.cos(z), Math.sin(z)];
  return [
    s1 * c2 * c3 + c1 * s2 * s3,
    c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 + s1 * s2 * c3,
    c1 * c2 * c3 - s1 * s2 * s3,
  ];
}

/** 쿼터니언 → 노드 `rotation`(도, XYZ). three `Euler.setFromRotationMatrix('XYZ')` 와 같다. */
export function eulerDegFromQuat(q: Quat): Vec3 {
  const [x, y, z, w] = q;
  const m11 = 1 - 2 * (y * y + z * z);
  const m12 = 2 * (x * y - z * w);
  const m13 = 2 * (x * z + y * w);
  const m22 = 1 - 2 * (x * x + z * z);
  const m23 = 2 * (y * z - x * w);
  const m32 = 2 * (y * z + x * w);
  const m33 = 1 - 2 * (x * x + y * y);
  const ey = Math.asin(Math.max(-1, Math.min(1, m13)));
  let ex: number;
  let ez: number;
  if (Math.abs(m13) < 0.9999999) {
    ex = Math.atan2(-m23, m33);
    ez = Math.atan2(-m12, m11);
  } else {
    ex = Math.atan2(m32, m22);
    ez = 0;
  }
  return [ex * RAD2DEG, ey * RAD2DEG, ez * RAD2DEG];
}

function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

/**
 * 카메라 노드의 월드 광학 중심과 월드 회전에서 뷰어 카메라가 취할 시점을 만든다.
 *
 * 캔버스는 `group.localToWorld(SCENE_CAMERA_EYE)` 와 `group.getWorldQuaternion()` 을
 * 넘긴다 — 렌더가 쓰는 바로 그 행렬에서 읽어야 빌더·three 회전 순서 차이로 어긋날
 * 여지가 없다.
 */
export function cameraNodeView(eye: Vec3, quat: Quat, fovDeg: number): CameraView {
  const forward = rotateVec(quat, NODE_FORWARD);
  const up = rotateVec(quat, NODE_UP);
  return {eye, target: add(eye, forward), up, fov: fovDeg};
}

/** 노드 변형만으로 시점을 만든다(스케일은 무시). 캔버스가 없는 테스트·정렬 검증용. */
export function cameraViewFromTransform(
  transform: Pick<NodeTransform, 'position' | 'rotation'>,
  fovDeg: number
): CameraView {
  const quat = quatFromEulerDeg(transform.rotation);
  const eye = add(transform.position, rotateVec(quat, SCENE_CAMERA_EYE));
  return cameraNodeView(eye, quat, fovDeg);
}

/**
 * 뷰어 카메라의 위치·회전을 카메라 노드의 변형으로 바꾼다('시점을 카메라에 맞추기').
 *
 * three 카메라는 −Z 를 보고 노드는 +X 를 본다. `R_y(+90°)` 가 (1,0,0) 을 (0,0,−1) 로
 * 보내고 (0,1,0) 은 그대로 두므로, `q_node = q_cam · R_y(90°)` 하나로 시선과 up 이
 * 동시에 맞는다. 원점은 광학 중심이 아니라 발밑이라 오프셋만큼 되돌린다.
 */
export function nodeTransformFromCamera(
  cameraPosition: Vec3,
  cameraQuat: Quat,
  previous: NodeTransform
): NodeTransform {
  const quat = multiplyQuat(cameraQuat, FORWARD_FIX);
  const position = sub(cameraPosition, rotateVec(quat, SCENE_CAMERA_EYE));
  return {
    position,
    rotation: eulerDegFromQuat(quat),
    scale: previous.scale,
  };
}

/** 이 노드가 씬 카메라(`scene-camera` 빌더)인가. */
export function isSceneCameraNode(node: TwinNode): boolean {
  return node.source.kind === 'parametric' && node.source.builderId === SCENE_CAMERA_ID;
}

/** 씬 순서대로의 카메라 노드. View 메뉴 목록과 Numpad 0 순환이 같은 순서를 쓴다. */
export function sceneCameraNodes(nodes: readonly TwinNode[]): TwinNode[] {
  return nodes.filter(isSceneCameraNode);
}

/**
 * Numpad 0 — 활성 카메라가 없으면 첫 카메라, 있으면 다음 카메라(끝에서 처음으로).
 * 카메라가 없으면 `null`. 문서에 "활성 카메라" 가 없어 순환이 곧 선택이다.
 */
export function nextCameraId(
  nodes: readonly TwinNode[],
  activeId: string | null
): string | null {
  const cameras = sceneCameraNodes(nodes);
  if (cameras.length === 0) {
    return null;
  }
  const index =
    activeId === null ? -1 : cameras.findIndex(node => node.id === activeId);
  return cameras[(index + 1) % cameras.length].id;
}

/** 노드 쿼터니언 → 그 시점을 보는 three 카메라의 쿼터니언. `nodeTransformFromCamera` 의 역. */
export function cameraQuatFromNode(nodeQuat: Quat): Quat {
  return multiplyQuat(nodeQuat, FORWARD_FIX_INVERSE);
}

/** 프러스텀 헬퍼의 선분 수. 모서리 4 + 먼 면 4 + 위쪽 ▲ 3. */
export const FRUSTUM_SEGMENTS = 11;

/**
 * 프러스텀 선(노드 로컬 좌표, `LineSegments` 용 xyz 쌍).
 *
 * 꼭짓점은 광학 중심, 먼 면은 +X 로 `range` 앞. 위쪽 ▲ 는 Blender 카메라 헬퍼의
 * 그것 — 롤이 걸렸을 때 어느 쪽이 위인지 선만 보고 알 수 있다.
 */
export function frustumLines(
  fovDeg: number,
  aspect: number,
  range: number,
  eye: Vec3 = SCENE_CAMERA_EYE
): Float32Array {
  const [ex, ey, ez] = eye;
  const halfH = range * Math.tan((fovDeg * DEG2RAD) / 2);
  const halfW = halfH * aspect;
  const fx = ex + range;
  const corner = (sy: number, sz: number): Vec3 => [
    fx,
    ey + sy * halfH,
    ez + sz * halfW,
  ];
  const tl = corner(1, -1);
  const tr = corner(1, 1);
  const br = corner(-1, 1);
  const bl = corner(-1, -1);
  const gap = halfH * 0.12;
  const finBase = ey + halfH + gap;
  const finTop = finBase + halfW * 0.3;
  const finL: Vec3 = [fx, finBase, ez - halfW * 0.35];
  const finR: Vec3 = [fx, finBase, ez + halfW * 0.35];
  const finApex: Vec3 = [fx, finTop, ez];

  const segments: (readonly [Vec3, Vec3])[] = [
    [eye, tl],
    [eye, tr],
    [eye, br],
    [eye, bl],
    [tl, tr],
    [tr, br],
    [br, bl],
    [bl, tl],
    [finL, finR],
    [finR, finApex],
    [finApex, finL],
  ];
  const out = new Float32Array(segments.length * 6);
  segments.forEach(([a, b], i) => {
    out.set(a, i * 6);
    out.set(b, i * 6 + 3);
  });
  return out;
}
