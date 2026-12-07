/**
 * 헤드셋으로 들어가는 문(WebXR `immersive-vr` / `immersive-ar`).
 *
 * 판정과 세션 옵션만 여기 둔다 — 도메인 무관이다. 세션을 실제로 여는 일은 **사용자
 * 제스처 안에서** 호출측(동영상은 `components/video/VideoPlayer.tsx`, 트윈은 뷰어
 * 페이지)이 하고, 열린 세션을 렌더러에 붙이는 일은 three 캔버스를 쥔 쪽이 한다
 * (`renderer.xr` 이 세션을 받아야 두 눈의 카메라가 선다).
 */

/** 우리가 여는 세션의 종류. `immersive-ar` 은 극장 모드의 패스스루 배경에만 쓴다. */
export type ImmersiveMode = 'immersive-vr' | 'immersive-ar';

/**
 * 세션을 열 때 함께 청하는 기능. 전부 **선택 기능**이다 — 이것 때문에 세션이
 * 거절되면 손해다.
 *
 * - `local-floor`: 바닥 기준 참조 공간. 구면 영상은 시선 방향만 있으면 되므로 없어도
 *   된다.
 * - `layers`: WebXR Layers. 있어야 `session.renderState.layers` 가 정의되고 미디어
 *   레이어(`XRMediaBinding`)를 붙일 수 있다. 없으면 메시 경로로 그린다.
 */
export const XR_SESSION_OPTIONS: XRSessionInit = {
  optionalFeatures: ['local-floor', 'layers'],
};

async function isSessionSupported(mode: ImmersiveMode): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.xr) {
    return false;
  }
  try {
    return await navigator.xr.isSessionSupported(mode);
  } catch {
    return false;
  }
}

/**
 * 이 기기에서 몰입 세션을 열 수 있는가.
 *
 * `navigator.xr` 이 있어도 헤드셋이 없으면 false 다. 물어보는 것 자체가 실패할 수
 * 있어(보안 컨텍스트가 아니거나 권한 정책에 막힘) 예외는 "안 된다"로 접는다.
 */
export function isImmersiveVrSupported(): Promise<boolean> {
  return isSessionSupported('immersive-vr');
}

/** 패스스루(현실 배경) 세션을 열 수 있는가. Quest 3 같은 MR 헤드셋에서만 true 다. */
export function isImmersiveArSupported(): Promise<boolean> {
  return isSessionSupported('immersive-ar');
}

/**
 * 몰입 세션 하나를 연다. 못 열면 null.
 *
 * **호출은 사용자 제스처 핸들러 안에서 동기적으로** 해야 한다 — 브라우저는 활성화
 * 밖의 요청을 거절한다. 이 함수는 `await` 없이 곧바로 `requestSession` 을 부르므로
 * 핸들러가 이 함수를 부른 뒤에 `await` 하는 것은 괜찮다.
 *
 * 여는 일이 실패하는 이유는 여럿이다(사용자가 취소, 헤드셋이 다른 앱에 잡힘,
 * 제스처 밖의 요청). 어느 쪽이든 화면은 평면 재생으로 남으면 되므로 던지지 않는다.
 */
export function requestImmersiveSession(
  mode: ImmersiveMode = 'immersive-vr'
): Promise<XRSession | null> {
  if (typeof navigator === 'undefined' || !navigator.xr) {
    return Promise.resolve(null);
  }
  try {
    return navigator.xr.requestSession(mode, XR_SESSION_OPTIONS).catch(() => null);
  } catch {
    return Promise.resolve(null);
  }
}
