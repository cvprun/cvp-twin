/**
 * 데스크톱 1인칭 — 마우스 룩과 WASD 걷기의 수학.
 *
 * 헤드셋이 없는 자리에서 같은 "현장 들어가기" 가 열어 주는 경로다. 리그(카메라의
 * 부모)를 옮기는 것은 VR 과 같고, 머리 대신 마우스가 시선을 돌린다.
 *
 * 로드맵: `app.cvp.run/docs/plans/twin-immersive-site-roadmap.md`
 */

export type Vec3 = [number, number, number];

export interface FirstPersonPose {
  position: Vec3;
  /** 월드 yaw(rad). three `rotation.y` 규약 — 0 이면 −Z 를 본다. */
  yaw: number;
  /** 고개 각도(rad). 양수가 위. */
  pitch: number;
}

export interface MoveKeys {
  forward: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
  sprint: boolean;
}

export const IDLE_KEYS: MoveKeys = {
  forward: false,
  back: false,
  left: false,
  right: false,
  sprint: false,
};

/**
 * 데스크톱 걷기(m/s).
 *
 * 실제 성인 보행은 1.4 m/s 지만 화면에서는 답답하다 — 공장동 한 동이 30×48 m 고
 * 부지는 그 몇 배라, 실측 속도로는 끝에서 끝까지 30초가 넘게 걸린다. 3D 게임의
 * 걷기가 대개 3~4 m/s 인 것도 같은 이유다.
 *
 * **VR 의 스틱 이동(`TwinVrSettings.speed`)과 갈라 둔다.** 헤드셋 안에서 빠른 스무스
 * 이동은 멀미를 부르므로 그쪽은 보행 속도에 머물러야 하고, 여기는 그 제약이 없다.
 */
export const WALK_SPEED = 3.2;
/** 달리기 배수(Shift). 넓은 부지를 가로지를 때 쓴다. */
export const SPRINT_FACTOR = 2;
/** 고개를 들고 내리는 한계. 수직을 넘기면 화면이 뒤집힌다. */
export const PITCH_LIMIT_RAD = (85 * Math.PI) / 180;
/** 마우스 1 px 당 회전(rad). */
export const MOUSE_SENSITIVITY = 0.0025;
/** 한 프레임에 적용할 최대 시간(s). 탭이 숨었다 돌아온 긴 delta 가 순간이동이 되지 않게. */
const MAX_STEP_S = 0.1;

/** 마우스 이동(px)을 시선에 더한다. 오른쪽으로 끌면 오른쪽을 본다. */
export function applyLook(
  pose: FirstPersonPose,
  dx: number,
  dy: number
): FirstPersonPose {
  const pitch = Math.max(
    -PITCH_LIMIT_RAD,
    Math.min(PITCH_LIMIT_RAD, pose.pitch - dy * MOUSE_SENSITIVITY)
  );
  return {...pose, yaw: pose.yaw - dx * MOUSE_SENSITIVITY, pitch};
}

/**
 * 키 상태로 한 프레임 걷는다. 앞뒤좌우는 yaw 평면 위에서, 대각선은 정규화해 곧게
 * 걷는 것보다 빨라지지 않게 한다. y 는 건드리지 않는다(바닥은 평평하다).
 */
export function stepWalk(
  pose: FirstPersonPose,
  keys: MoveKeys,
  dt: number,
  speed = WALK_SPEED
): FirstPersonPose {
  const ahead = (keys.forward ? 1 : 0) - (keys.back ? 1 : 0);
  const side = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  if (ahead === 0 && side === 0) {
    return pose;
  }
  const length = Math.hypot(ahead, side);
  const step =
    ((keys.sprint ? speed * SPRINT_FACTOR : speed) * Math.min(dt, MAX_STEP_S)) / length;
  // yaw 0 → 앞 (0, 0, −1), 오른쪽 (1, 0, 0).
  const fx = -Math.sin(pose.yaw);
  const fz = -Math.cos(pose.yaw);
  const rx = Math.cos(pose.yaw);
  const rz = -Math.sin(pose.yaw);
  return {
    ...pose,
    position: [
      pose.position[0] + (fx * ahead + rx * side) * step,
      pose.position[1],
      pose.position[2] + (fz * ahead + rz * side) * step,
    ],
  };
}

/** `KeyboardEvent.code` → 이동 키. 화살표와 WASD 를 같게 본다. */
export function keyToMove(code: string): keyof MoveKeys | null {
  switch (code) {
    case 'KeyW':
    case 'ArrowUp':
      return 'forward';
    case 'KeyS':
    case 'ArrowDown':
      return 'back';
    case 'KeyA':
    case 'ArrowLeft':
      return 'left';
    case 'KeyD':
    case 'ArrowRight':
      return 'right';
    case 'ShiftLeft':
    case 'ShiftRight':
      return 'sprint';
    default:
      return null;
  }
}
