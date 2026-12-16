import type {Ref} from 'react';

import TwinCanvas, {
  type TwinCanvasComponent,
  type TwinCanvasHandle,
  type TwinCanvasProps,
} from '@/canvas/TwinCanvas';
import TwinViewMenu, {type TwinViewMenuProps} from '@/canvas/TwinViewMenu';
import EntryDeleteDialog, {
  type EntryDeleteDialogProps,
} from '@/viewer/components/EntryDeleteDialog';
import ReplayBar, {type ReplayBarProps} from '@/viewer/components/ReplayBar';
import ScenarioDialog, {
  type ScenarioDialogProps,
} from '@/viewer/components/ScenarioDialog';
import TwinEnterSiteMenu, {
  type TwinEnterSiteMenuProps,
} from '@/viewer/components/TwinEnterSiteMenu';
import TwinImmersiveOverlay, {
  type TwinImmersiveOverlayProps,
} from '@/viewer/components/TwinImmersiveOverlay';
import TwinStatusOverlay, {
  type TwinStatusOverlayProps,
} from '@/viewer/components/TwinStatusOverlay';
import ValuesDrawer, {type ValuesDrawerProps} from '@/viewer/components/ValuesDrawer';
import ValuesPanel, {type ValuesPanelProps} from '@/viewer/components/ValuesPanel';
import ViewerNoticeBar, {
  type ViewerNoticeBarProps,
} from '@/viewer/components/ViewerNoticeBar';

/**
 * 뷰어 본문에 넘길 값. 조각마다의 props 를 그대로 든다. `useTwinViewerScreen` 이 만들고
 * `<TwinViewerBody {...screen.body} />` 로 펼쳐 넘긴다. `null` 인 조각은 그리지 않는다.
 */
export interface TwinViewerBodyProps {
  /** 기록을 시작하지 못한 까닭 등의 알림 띠. */
  notice: ViewerNoticeBarProps;
  /** 캔버스의 핸들. 보기와 현장 몰입이 이 핸들로 캔버스를 부른다. */
  canvasRef: Ref<TwinCanvasHandle>;
  canvas: Omit<TwinCanvasProps, 'ref' | 'className'>;
  /** 1인칭의 시작 · 일시정지 덮개. 포인터 락이 없을 때만 있다. */
  immersiveOverlay: TwinImmersiveOverlayProps | null;
  /** 보기 메뉴. 몰입 중에는 없다. */
  viewMenu: Omit<TwinViewMenuProps, 'className'> | null;
  enterSiteMenu: Omit<TwinEnterSiteMenuProps, 'className'>;
  /** 되감기 · What-if 의 막대. 실시간이면 없다. */
  replayBar: Omit<ReplayBarProps, 'className'> | null;
  statusOverlay: Omit<TwinStatusOverlayProps, 'className'>;
  /** 값 패널. 닫혀 있거나 실시간이 아니면 없다. */
  valuesPanel: Omit<ValuesPanelProps, 'className'> | null;
  /** 캔버스 오른쪽 칸의 고른 노드 쪽. 값 패널은 `valuesPanel` 로 따로 받는다. */
  drawer: Omit<ValuesDrawerProps, 'values'>;
  recordingDeletion: Omit<EntryDeleteDialogProps, 'kind'>;
  scenarioDeletion: Omit<EntryDeleteDialogProps, 'kind'>;
  scenarioDialog: Omit<ScenarioDialogProps, 'className'>;
  /**
   * 캔버스 컴포넌트. 기본은 `TwinCanvas` 다. 시험에서 대역으로 바꾸거나(jsdom 에는 WebGL 이 없다) 캔버스를 늦게
   * 받거나 감쌀 때 준다. `TwinCanvasProps` 를 받고 `ref` 로 `TwinCanvasHandle` 을 내야 한다.
   */
  Canvas?: TwinCanvasComponent;
}

/**
 * 뷰어의 본문 — 알림 띠 · 캔버스와 그 위의 덮개 · 오른쪽 칸 · 대화상자. `TwinViewer` 에서 제목 줄과 씬을 받기 전의
 * 틀을 뺀 나머지다. 자기 제목 줄과 틀을 쓰는 화면이 조립을 베끼지 않고 이것을 그린다.
 *
 * 형제 셋을 낸다(띠 · 캔버스의 줄 · 대화상자). 부모는 높이가 있는 세로 flex 여야 한다
 * (`flex h-full min-h-0 flex-col`). 무엇을 그릴지는 받은 값이 정하고, 이 조각은 자리만 잡는다.
 */
export default function TwinViewerBody({
  notice,
  canvasRef,
  canvas,
  immersiveOverlay,
  viewMenu,
  enterSiteMenu,
  replayBar,
  statusOverlay,
  valuesPanel,
  drawer,
  recordingDeletion,
  scenarioDeletion,
  scenarioDialog,
  Canvas = TwinCanvas,
}: TwinViewerBodyProps) {
  return (
    <>
      <ViewerNoticeBar {...notice} />

      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1">
          <Canvas ref={canvasRef} className="h-full w-full" {...canvas} />
          {immersiveOverlay && <TwinImmersiveOverlay {...immersiveOverlay} />}

          {/* 1인칭 시작 · 일시정지 덮개(z-10) 위에 둔다. 포인터를 잠그기 전에도 나가기 칩을 누를 수 있다. */}
          <div className="absolute right-3 top-3 z-20 flex items-start gap-2">
            {viewMenu && <TwinViewMenu {...viewMenu} />}
            <TwinEnterSiteMenu {...enterSiteMenu} />
          </div>

          {replayBar && (
            <ReplayBar className="absolute bottom-3 left-3 right-3" {...replayBar} />
          )}

          <TwinStatusOverlay className="absolute left-3 top-3" {...statusOverlay} />
        </div>

        <ValuesDrawer
          values={valuesPanel && <ValuesPanel {...valuesPanel} />}
          {...drawer}
        />
      </div>

      <EntryDeleteDialog kind="recording" {...recordingDeletion} />
      <EntryDeleteDialog kind="scenario" {...scenarioDeletion} />
      <ScenarioDialog {...scenarioDialog} />
    </>
  );
}
