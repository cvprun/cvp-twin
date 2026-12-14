import {useTranslation} from 'react-i18next';

import {twinNs} from '@/i18n/useTwinI18n';
import {Button} from '@/ui/button';

export interface SaveStatusBarProps {
  /** 저장 실패 문구. 있으면 붉은 띠로 보인다. */
  error?: string | null;
  /** 저장이 충돌로 거절됐다(남이 먼저 저장했다). 있으면 "다시 불러오기 · 덮어쓰기" 를 묻는다. */
  conflict?: {version: number} | null;
  /** 내 변경을 버리고 서버의 지금 씬으로 바꾼다. */
  onReload?: () => void;
  /** 지금 서버 버전을 기대값으로 다시 저장한다(그 저장을 버린다). */
  onOverwrite?: () => void;
}

/** 제목 줄 아래의 저장 상태 띠 — 실패 문구와 충돌 안내. 둘 다 없으면 아무것도 그리지 않는다. */
export default function SaveStatusBar({
  error = null,
  conflict = null,
  onReload,
  onOverwrite,
}: SaveStatusBarProps) {
  const {t} = useTranslation(twinNs);
  return (
    <>
      {error && (
        <p className="border-b bg-destructive/10 px-4 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      {conflict && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-700 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-400"
        >
          <span className="min-w-0 flex-1">{t('editor.conflict')}</span>
          <Button size="sm" variant="outline" onClick={() => onReload?.()}>
            {t('editor.conflictReload')}
          </Button>
          <Button size="sm" onClick={() => onOverwrite?.()}>
            {t('editor.conflictOverwrite')}
          </Button>
        </div>
      )}
    </>
  );
}
