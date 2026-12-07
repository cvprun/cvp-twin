/**
 * 헤드셋 안의 라벨 보드 — 레이가 닿은 설비 위에 표시되는 이름·값 카드.
 *
 * 빌보드다(머리를 향한다). 내용은 줄 배열이고, 같은 내용이면 다시 그리지 않는다 —
 * 읽기 값 배열은 매 프레임 새 객체라 텍스처를 그때마다 올리면 헤드셋이 못 버틴다.
 * 그리기는 `drawPanel` 을 그대로 쓴다: 첫 줄은 제목 라벨, 나머지는 상태 점이 붙는 행.
 */

import {drawPanel, type PanelTone, type PanelWidget} from '@/lib/xr/panel';
import {createPanelMesh, type PanelMesh, type ThreeModule} from '@/lib/xr/panel-mesh';

export type {ThreeModule};

import type * as THREE from 'three';

export type Vec3 = readonly [number, number, number];

export interface LabelLine {
  text: string;
  tone?: PanelTone;
}

export interface LabelBoard {
  object: THREE.Mesh;
  /** 줄이 바뀌었을 때만 다시 그린다. */
  setLines: (lines: readonly LabelLine[]) => void;
  /** `point` 위 `LABEL_LIFT_M` 에 세우고 머리를 향한다. */
  place: (point: Vec3, head: Vec3) => void;
  setVisible: (visible: boolean) => void;
  dispose: () => void;
}

export const LABEL_WIDTH_M = 0.4;
export const LABEL_LIFT_M = 0.3;
export const LABEL_PX = {w: 512, h: 288};
const TITLE_H = 44;
const ROW_H = 36;
const PAD = 8;

/** 줄 배열 → 위젯. 첫 줄은 제목, 나머지는 상태 점이 붙는 행. */
export function labelWidgets(lines: readonly LabelLine[]): PanelWidget[] {
  const widgets: PanelWidget[] = [];
  let y = PAD;
  lines.forEach((line, index) => {
    const first = index === 0;
    widgets.push({
      id: `line-${index}`,
      kind: first ? 'label' : 'row',
      rect: {x: PAD, y, w: LABEL_PX.w - PAD * 2, h: first ? TITLE_H : ROW_H},
      text: line.text,
      tone: line.tone,
      enabled: false,
    });
    y += (first ? TITLE_H : ROW_H) + 2;
  });
  return widgets;
}

export function createLabelBoard(three: ThreeModule): LabelBoard {
  const panel: PanelMesh = createPanelMesh(three, {
    widthM: LABEL_WIDTH_M,
    px: LABEL_PX,
  });
  panel.mesh.visible = false;
  let signature = '';

  return {
    object: panel.mesh,
    setLines: lines => {
      const next = JSON.stringify(lines);
      if (next === signature) {
        return;
      }
      signature = next;
      const widgets = labelWidgets(lines);
      panel.redraw((ctx, size) => drawPanel(ctx, widgets, size));
    },
    place: (point, head) => {
      panel.mesh.position.set(point[0], point[1] + LABEL_LIFT_M, point[2]);
      panel.mesh.lookAt(head[0], head[1], head[2]);
    },
    setVisible: visible => {
      panel.mesh.visible = visible;
    },
    dispose: () => panel.dispose(),
  };
}
