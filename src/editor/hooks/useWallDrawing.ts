import {useCallback, useMemo, useState} from 'react';

import type {Vec3} from '@/lib/modeler/types';
import {createTwinNode, type TwinNode} from '@/lib/twin/document';
import {TWIN_SNAP_STEPS} from '@/editor/state/store';

export interface WallDrawingOptions {
  /** 그리는 벽의 높이(m). */
  height: number;
  /** 그리는 벽의 두께(m). */
  thickness: number;
  /** 스냅이 켜져 있으면 이동 스냅 단위로 반올림한다. */
  snap: boolean;
  /** 벽 하나가 완성될 때마다 호출된다. */
  onWall: (node: TwinNode) => void;
}

export interface WallDrawing {
  /** 직전에 찍은 점. 없으면 아직 시작 전이다. */
  last: Vec3 | null;
  /** 캔버스가 부르는 클릭 처리. */
  pick: (point: Vec3, modifiers: {shiftKey: boolean}) => void;
  /** 줄기를 끊는다(Esc·모드 종료). 이미 선 벽은 그대로 남는다. */
  cancel: () => void;
}

/** 이보다 짧으면 벽으로 세우지 않는다 — 같은 자리를 두 번 누른 것이다. */
const MIN_SPAN = 0.05;

function snapTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

/**
 * 탑뷰 벽 그리기.
 *
 * 상태가 훅에 있고 노드는 콜백으로 나간다. 스토어에 직접 넣지 않는 이유는,
 * 그리기가 편집기 밖(도면 임포트 미리보기 등)에서도 쓰일 수 있어서다 — 여기는
 * "클릭 둘이 벽 하나" 라는 규칙만 안다.
 *
 * DXF 변환과 달리 좌표 변환이 없다. 캔버스가 이미 three 좌표(바닥 평면의 교점)를
 * 주므로 그대로 쓴다 — 변환이 두 곳에 있으면 어디서 뒤집혔는지 되짚을 수 없다.
 */
export function useWallDrawing(options: WallDrawingOptions): WallDrawing {
  const {height, thickness, snap, onWall} = options;
  const [last, setLast] = useState<Vec3 | null>(null);

  const pick = useCallback(
    (point: Vec3, modifiers: {shiftKey: boolean}) => {
      let [x, , z] = point;

      if (last && modifiers.shiftKey) {
        // 축 고정 — 긴 쪽을 살리고 짧은 쪽을 직전 점에 맞춘다. 방을 그릴 때
        // 직각이 나오지 않으면 벽이 미세하게 어긋나 모서리가 벌어진다.
        if (Math.abs(x - last[0]) >= Math.abs(z - last[2])) {
          z = last[2];
        } else {
          x = last[0];
        }
      }

      if (snap) {
        const step = TWIN_SNAP_STEPS.translate;
        x = snapTo(x, step);
        z = snapTo(z, step);
      }

      const here: Vec3 = [x, 0, z];

      if (!last) {
        setLast(here);
        return;
      }

      const dx = here[0] - last[0];
      const dz = here[2] - last[2];
      const span = Math.hypot(dx, dz);
      if (span < MIN_SPAN) {
        // 같은 자리를 두 번 눌렀다. 시작점은 그대로 두어 다시 찍을 수 있게 한다.
        return;
      }

      onWall(
        createTwinNode(
          {
            kind: 'parametric',
            builderId: 'interior-wall',
            params: {
              length: round(span),
              height,
              thickness,
              opening: 'none',
              finish: 'painted',
            },
          },
          {
            position: [
              round((last[0] + here[0]) / 2),
              0,
              round((last[2] + here[2]) / 2),
            ],
            // 빌더는 로컬 +X 가 길이 방향이다. three 의 y 회전은 +Z→+X 가 음수라
            // 부호를 뒤집는다(`floorplan/convert.ts` 와 같은 규약).
            rotation: [0, round(-Math.atan2(dz, dx) * (180 / Math.PI)), 0],
          }
        )
      );

      // 이어 그린다 — 방 하나를 네 번 클릭으로 두르는 것이 기본 사용이다.
      setLast(here);
    },
    [height, last, onWall, snap, thickness]
  );

  const cancel = useCallback(() => setLast(null), []);

  return useMemo(() => ({last, pick, cancel}), [last, pick, cancel]);
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}
