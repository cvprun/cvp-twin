import {useTranslation} from 'react-i18next';

import SamplePicker from '~/chrome/SamplePicker';
import type {DemoSampleSet} from '~/intake/demo-samples';
import {DEMO_SAMPLES} from '~/intake/samples';
import {Dialog, DialogContent, DialogHeader, DialogTitle} from '~/ui/dialog';

/** 씬을 연 뒤 위 막대의 "견본" 이 여는 고르기 창. 고르면 닫는다. */
export default function SampleDialog({
  open,
  onOpenChange,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (set: DemoSampleSet) => Promise<void>;
}) {
  const {t} = useTranslation();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t('common.close')} className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t('topbar.samples')}</DialogTitle>
        </DialogHeader>
        <SamplePicker
          sets={DEMO_SAMPLES}
          onPick={async set => {
            onOpenChange(false);
            await onPick(set);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
