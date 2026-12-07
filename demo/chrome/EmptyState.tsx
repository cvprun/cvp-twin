import {FileUp} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import SamplePicker from '~/chrome/SamplePicker';
import type {DemoSampleSet} from '~/intake/demo-samples';
import {DEMO_SAMPLES} from '~/intake/samples';
import {Button} from '~/ui/button';

export interface EmptyStateProps {
  onAddFiles: () => void;
  onNewScene: () => void;
  onPickSample: (set: DemoSampleSet) => Promise<void>;
}

/** 씬이 없을 때의 화면: 놓는 곳 안내 · 받는 형식 · 메모리에만 있다는 알림 · 빈 씬으로 시작 · 견본. */
export default function EmptyState({
  onAddFiles,
  onNewScene,
  onPickSample,
}: EmptyStateProps) {
  const {t} = useTranslation();
  return (
    // 창이 낮으면 위아래로 넘친다. 가운데 맞춤은 안쪽의 `m-auto` 가 맡아 위가 잘리지 않는다.
    <div className="flex min-h-0 flex-1 overflow-y-auto p-8">
      <div className="m-auto flex w-full max-w-4xl flex-col items-center gap-8">
        <div className="flex w-full flex-col items-center gap-4 rounded-xl border-2 border-dashed p-10 text-center break-keep">
          <FileUp className="size-10 text-muted-foreground" aria-hidden />
          <p className="text-base font-medium">{t('empty.hint')}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={onAddFiles}>{t('topbar.addFiles')}</Button>
            <Button variant="outline" onClick={onNewScene}>
              {t('empty.start')}
            </Button>
          </div>
          <ul className="space-y-1 text-sm text-muted-foreground">
            <li>{t('empty.formats')}</li>
            <li>{t('empty.memory')}</li>
          </ul>
        </div>
        <SamplePicker sets={DEMO_SAMPLES} onPick={onPickSample} />
      </div>
    </div>
  );
}
