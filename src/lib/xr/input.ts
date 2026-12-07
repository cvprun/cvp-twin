/**
 * WebXR 게임패드 입력의 바닥 — 스냅샷·눌림 edge·스틱 데드존.
 *
 * 도메인을 모른다. "이 버튼이 무슨 동작인가" 는 소비자 몫이다(동영상은
 * `lib/video/xr-input.ts` 의 매핑, 트윈은 `lib/twin/xr-bindings.ts`). 여기 두는 것은
 * xr-standard 매핑의 인덱스와, 프레임마다 같은 방식으로 되풀이되는 판정뿐이다.
 *
 * 트리거·그립은 게임패드가 아니라 세션 이벤트(`selectstart`/`squeezestart`)로 받는
 * 것이 규약이다 — 손 추적(핀치)도 그 길로 오고 사용자 활성화를 준다. 그래서
 * `pressedEdges` 를 쓰는 쪽은 인덱스 0·1 을 무시해야 같은 버튼이 두 번 발화하지 않는다.
 */

/**
 * xr-standard 게임패드 매핑의 자리. 브라우저가 `inputSource.gamepad.mapping === 'xr-standard'`
 * 로 보장하는 순서다(Quest·Pico 모두 같다).
 */
export const XR_STANDARD = {
  trigger: 0,
  squeeze: 1,
  touchpad: 2,
  thumbstick: 3,
  /** A / X */
  primary: 4,
  /** B / Y */
  secondary: 5,
  axes: {stickX: 2, stickY: 3},
} as const;

/** 게임패드 한 장의 스냅샷. */
export interface XrPadState {
  pressed: boolean[];
  axes: number[];
}

export function readGamepad(gamepad: Pick<Gamepad, 'buttons' | 'axes'>): XrPadState {
  return {
    pressed: Array.from(gamepad.buttons, button => button.pressed),
    axes: Array.from(gamepad.axes),
  };
}

/**
 * 직전 스냅샷 이후 **새로 눌린** 버튼 인덱스. 붙들고 있는 버튼은 다시 오지 않는다.
 * 첫 스냅샷(`prev === null`)에서는 이미 눌려 있던 버튼도 edge 로 치지 않는다 —
 * 세션에 들어오며 트리거를 쥐고 있던 손이 첫 프레임에 동작을 내면 곤란하다.
 */
export function pressedEdges(prev: XrPadState | null, now: XrPadState): number[] {
  if (!prev) {
    return [];
  }
  const edges: number[] = [];
  now.pressed.forEach((pressed, index) => {
    if (pressed && !prev.pressed[index]) {
      edges.push(index);
    }
  });
  return edges;
}

/**
 * 스틱 축. 데드존 안은 0 이다 — 아날로그 스틱은 놓아도 0.02 쯤에 머물고, 그것을
 * 이동으로 읽으면 사람이 서 있는데 시점이 흘러간다.
 */
export function stickAxes(
  state: Pick<XrPadState, 'axes'>,
  deadzone: number
): {x: number; y: number} {
  const x = state.axes[XR_STANDARD.axes.stickX] ?? 0;
  const y = state.axes[XR_STANDARD.axes.stickY] ?? 0;
  return {
    x: Math.abs(x) < deadzone ? 0 : x,
    y: Math.abs(y) < deadzone ? 0 : y,
  };
}

/**
 * 폴링할 수 있는 입력 소스인가. 손 추적 소스는 `hand` 가 있고 게임패드가 없다 —
 * 핀치는 이벤트로 오므로 폴링 대상이 아니다.
 */
export function hasGamepad(
  source: Pick<XRInputSource, 'gamepad' | 'hand'>
): source is XRInputSource & {gamepad: Gamepad} {
  return Boolean(source.gamepad) && !source.hand;
}
