import {
  Circle,
  FlaskConical,
  History,
  Pencil,
  SlidersHorizontal,
  Square,
} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import {twinNs} from '@/i18n/useTwinI18n';
import {Button} from '@/ui/button';
import Hint from '@/ui/Hint';

export interface ViewerHeaderActionsProps {
  /** 기록 중이다. 기록 단추가 멈추기가 된다. */
  recording?: boolean;
  /** 지금까지 적은 시점 수(멈추기 단추의 문구). */
  sampleCount?: number;
  /** 기록 시작 · 멈추기. 없으면 기록 단추가 없다. */
  onRecordToggle?: () => void;
  /** 값 패널이 열려 있다. */
  valuesOpen?: boolean;
  /** 값 패널을 열고 닫는다. 없으면 값 단추가 없다. */
  onValuesOpenChange?: (open: boolean) => void;
  /** 되감기로 들어간다. 없으면 되감기 단추가 없다. */
  onReplay?: () => void;
  /** What-if 로 들어간다. 없으면 What-if 단추가 없다. */
  onSimulate?: () => void;
  /** What-if 를 열 수 없는 이유. 있으면 단추가 꺼지고 말풍선으로 이유를 단다. */
  simulationBlocked?: string;
  /** 고른 각본을 고친다. 없으면 각본 고치기 단추가 없다. */
  onEditScenario?: () => void;
  /** 편집기로 간다. 없으면 편집 단추가 없다. */
  onOpenEditor?: () => void;
}

/** 뷰어 제목 줄의 단추(`SceneHeader` 의 `actions`) — 기록 · 값 · 되감기 · What-if · 각본 고치기 · 편집. */
export default function ViewerHeaderActions({
  recording = false,
  sampleCount = 0,
  onRecordToggle,
  valuesOpen = false,
  onValuesOpenChange,
  onReplay,
  onSimulate,
  simulationBlocked,
  onEditScenario,
  onOpenEditor,
}: ViewerHeaderActionsProps) {
  const {t} = useTranslation(twinNs);
  return (
    <div className="flex items-center gap-2">
      {onRecordToggle && (
        <Button
          variant={recording ? 'destructive' : 'outline'}
          onClick={() => onRecordToggle()}
        >
          {recording ? (
            <>
              <Square className="mr-2 h-4 w-4" />
              {t('record.stop', {count: sampleCount})}
            </>
          ) : (
            <>
              <Circle className="mr-2 h-4 w-4" />
              {t('record.start')}
            </>
          )}
        </Button>
      )}
      {onValuesOpenChange && (
        <Button
          variant={valuesOpen ? 'secondary' : 'outline'}
          aria-pressed={valuesOpen}
          onClick={() => onValuesOpenChange(!valuesOpen)}
        >
          <SlidersHorizontal className="mr-2 h-4 w-4" />
          {t('values.toggle')}
        </Button>
      )}
      {onReplay && (
        <Button variant="outline" onClick={() => onReplay()}>
          <History className="mr-2 h-4 w-4" />
          {t('replay.enter')}
        </Button>
      )}
      {onSimulate && (
        // 비활성 단추는 포인터를 받지 않아 말풍선을 감싼 칸에 단다.
        <Hint label={simulationBlocked}>
          <span tabIndex={simulationBlocked ? 0 : undefined} className="inline-flex">
            <Button
              variant="outline"
              disabled={!!simulationBlocked}
              onClick={() => onSimulate()}
            >
              <FlaskConical className="mr-2 h-4 w-4" />
              {t('simulation.enter')}
            </Button>
          </span>
        </Hint>
      )}
      {onEditScenario && (
        <Button variant="outline" onClick={() => onEditScenario()}>
          <Pencil className="mr-2 h-4 w-4" />
          {t('scenario.edit')}
        </Button>
      )}
      {onOpenEditor && (
        <Button variant="outline" onClick={() => onOpenEditor()}>
          <Pencil className="mr-2 h-4 w-4" />
          {t('viewer.edit')}
        </Button>
      )}
    </div>
  );
}
