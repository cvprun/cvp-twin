/**
 * 헤드셋 컨트롤러 입력 → 현장 몰입 동작. 고정 매핑이다.
 *
 * | 입력                          | 손   | 동작                                  |
 * | ----------------------------- | ---- | ------------------------------------- |
 * | 오른 스틱 X (데드존 0.5 edge) | 오른 | 스냅 턴 ±`snapDeg`                    |
 * | 왼 스틱 X·Y (데드존 0.15)     | 왼   | 스무스 이동 (`settings.smooth` 일 때) |
 * | B / Y (`secondary`, edge)     | 둘   | 세션 종료                             |
 *
 * 트리거(텔레포트·클릭·라벨 핀)와 그립(손목 패널)은 이벤트라 여기 없다 —
 * `immersive-rig.ts` 가 레이가 닿은 것을 보고 정한다. 따라가기 중에는 이동이 빠진다
 * (값이 끌고 가는 시점과 스틱이 싸우지 않게).
 */

import type {TwinVrSettings} from '@/lib/twin/vr-settings';
import type {StickAxes, XrHand} from '@/lib/xr/controllers';
import {XR_STANDARD} from '@/lib/xr/input';
import {SMOOTH_DEADZONE, snapTurnEdge} from '@/lib/xr/locomotion';

export interface TwinXrInput {
  hand: XrHand;
  edges: readonly number[];
  axes: StickAxes;
  prevAxes: StickAxes;
}

export type TwinXrAction =
  | {type: 'snapTurn'; dir: -1 | 1}
  | {type: 'move'; x: number; y: number}
  | {type: 'exit'};

export function resolveTwinXrActions(
  input: TwinXrInput,
  settings: Pick<TwinVrSettings, 'smooth'>,
  follow: boolean
): TwinXrAction[] {
  const actions: TwinXrAction[] = [];
  if (input.edges.includes(XR_STANDARD.secondary)) {
    actions.push({type: 'exit'});
  }
  if (input.hand === 'right') {
    const dir = snapTurnEdge(input.prevAxes.x, input.axes.x);
    if (dir !== 0) {
      actions.push({type: 'snapTurn', dir});
    }
  }
  if (input.hand === 'left' && settings.smooth && !follow) {
    const {x, y} = input.axes;
    if (Math.abs(x) >= SMOOTH_DEADZONE || Math.abs(y) >= SMOOTH_DEADZONE) {
      actions.push({type: 'move', x, y});
    }
  }
  return actions;
}
