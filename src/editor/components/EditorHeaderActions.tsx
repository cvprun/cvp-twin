import {Eye, Loader2, LogOut, Save} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import {twinNs} from '@/i18n/useTwinI18n';
import {Button} from '@/ui/button';

export interface EditorHeaderActionsProps {
  /** 저장하지 않은 변경이 있으면 "저장하지 않은 변경" 을 보인다. */
  dirty?: boolean;
  /** 저장 중이면 저장 단추가 돌고 눌리지 않는다. */
  saving?: boolean;
  /** 없으면(쓸 수 없는 씬) 저장 단추가 없다. */
  onSave?: () => void;
  /** 없으면 뷰어 단추가 없다. */
  onOpenViewer?: () => void;
  /** 없으면 나가기 단추가 없다. */
  onExit?: () => void;
}

/** 편집기 제목 줄의 단추(`SceneHeader` 의 `actions`) — 바뀜 표시 · 뷰어 · 나가기 · 저장. */
export default function EditorHeaderActions({
  dirty = false,
  saving = false,
  onSave,
  onOpenViewer,
  onExit,
}: EditorHeaderActionsProps) {
  const {t} = useTranslation(twinNs);
  return (
    <div className="flex items-center gap-2">
      {dirty && (
        <span className="text-xs text-muted-foreground">{t('editor.unsaved')}</span>
      )}
      {onOpenViewer && (
        <Button variant="outline" onClick={() => onOpenViewer()}>
          <Eye className="mr-2 h-4 w-4" />
          {t('editor.openViewer')}
        </Button>
      )}
      {onExit && (
        <Button variant="outline" onClick={() => onExit()}>
          <LogOut className="mr-2 h-4 w-4" />
          {t('editor.exit')}
        </Button>
      )}
      {onSave && (
        <Button onClick={() => onSave()} disabled={saving}>
          {saving ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-2 h-4 w-4" />
          )}
          {t('common.save')}
        </Button>
      )}
    </div>
  );
}
