import {useState} from 'react';

import {Boxes, MoreVertical, Plus, Upload} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import CharCount from '@/ui/CharCount';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/ui/alert-dialog';
import {Button} from '@/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/ui/dropdown-menu';
import {Input} from '@/ui/input';
import {TWIN_MODEL_NAME_MAX} from '@/constants/twin';
import {submitOnEnter} from '@/lib/submit-on-enter';
import {cn} from '@/ui/cn';
import {twinNs} from '@/i18n/useTwinI18n';
import type {TwinModel} from '@/types/twin';

export interface ModelLibraryProps {
  models?: readonly TwinModel[];
  /** 없으면 읽기 전용으로 그린다(가져오기·배치·이름 변경·삭제가 사라진다). */
  canAuthor?: boolean;
  onPlace?: (model: TwinModel) => void;
  onImport?: () => void;
  onRename?: (model: TwinModel, name: string) => void;
  /**
   * `force` 가 false 면 씬이 쓰고 있을 때 서버가 거절한다. 그 거절을 받은 페이지가
   * `blockedDelete` 로 개수를 알려 주면, 여기서 한 번 더 물어 force 로 보낸다.
   */
  onDelete?: (model: TwinModel, force: boolean) => void;
  /** 서버가 "쓰고 있다"고 거절한 결과. 페이지가 채운다. */
  blockedDelete?: {model: TwinModel; count: number} | null;
  onDismissBlocked?: () => void;
  className?: string;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function round(value: number | undefined): number {
  return typeof value === 'number' ? Math.round(value * 10) / 10 : 0;
}

/**
 * 프로젝트가 올린 GLB 목록.
 *
 * 썸네일을 굽지 않는다 — 카탈로그 썸네일 파이프라인은 관리자가 브라우저에서 굽고
 * 전역 R2 키에 올리는 구조라 프로젝트 파일에 그대로 쓸 수 없다. 대신 치수·용량·
 * 삼각형 수를 적는다. 배치 전에 사람이 정말 알고 싶은 것은 그림보다 "이게 얼마나
 * 큰가" 다.
 */
export default function ModelLibrary({
  models = [],
  canAuthor = false,
  onPlace,
  onImport,
  onRename,
  onDelete,
  blockedDelete = null,
  onDismissBlocked,
  className,
}: ModelLibraryProps) {
  const {t} = useTranslation(twinNs);

  const [renaming, setRenaming] = useState<TwinModel | null>(null);
  const [draftName, setDraftName] = useState('');
  const [deleting, setDeleting] = useState<TwinModel | null>(null);

  const startRename = (model: TwinModel) => {
    setRenaming(model);
    setDraftName(model.name);
  };

  const commitRename = () => {
    const next = draftName.trim();
    if (renaming && next && next !== renaming.name) {
      onRename?.(renaming, next);
    }
    setRenaming(null);
  };

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      {canAuthor && (
        <div className="border-b p-2">
          <Button size="sm" variant="outline" className="w-full" onClick={onImport}>
            <Upload className="mr-2 h-4 w-4" />
            {t('editor.importGlb')}
          </Button>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {models.length === 0 ? (
          <div className="space-y-2 p-4 text-xs text-muted-foreground">
            <p>{t('model.library.empty')}</p>
            <p>{t('model.library.hint')}</p>
          </div>
        ) : (
          <ul className="divide-y">
            {models.map(model => (
              <li key={model.id} className="flex items-center gap-2 px-2 py-2">
                <Boxes className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{model.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {t('model.sizeValue', {
                      w: round(model.bbox.w),
                      d: round(model.bbox.d),
                      h: round(model.bbox.h),
                    })}
                    {' · '}
                    {formatBytes(model.byte_size)}
                    {model.triangle_count > 0 &&
                      ` · ${model.triangle_count.toLocaleString()}`}
                  </p>
                </div>

                {canAuthor && (
                  <>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 shrink-0"
                      aria-label={t('model.library.place')}
                      onClick={() => onPlace?.(model)}
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 shrink-0"
                          aria-label={model.name}
                        >
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => startRename(model)}>
                          {t('model.library.rename')}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-destructive focus:text-destructive"
                          onClick={() => setDeleting(model)}
                        >
                          {t('model.library.delete')}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <Dialog
        open={renaming !== null}
        onOpenChange={open => !open && setRenaming(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('model.library.renameTitle')}</DialogTitle>
          </DialogHeader>
          <Input
            value={draftName}
            aria-label={t('model.nameLabel')}
            onChange={event => setDraftName(event.target.value)}
            onKeyDown={event =>
              submitOnEnter(event, commitRename, {disabled: !draftName.trim()})
            }
            maxLength={TWIN_MODEL_NAME_MAX}
            aria-describedby="twin-model-rename-count"
          />
          <CharCount
            id="twin-model-rename-count"
            value={draftName}
            max={TWIN_MODEL_NAME_MAX}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenaming(null)}>
              {t('common.cancel')}
            </Button>
            <Button onClick={commitRename} disabled={!draftName.trim()}>
              {t('common.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 첫 확인. 서버가 "씬이 쓰고 있다"고 거절하면 아래 다이얼로그가 개수를
          들고 다시 묻는다 — 몇 개가 손상되는지 모른 채 강행하게 두지 않는다. */}
      <AlertDialog
        open={deleting !== null}
        onOpenChange={open => !open && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('model.library.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('model.library.deleteDescription', {name: deleting?.name ?? ''})}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleting) {
                  onDelete?.(deleting, false);
                }
                setDeleting(null);
              }}
            >
              {t('model.library.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={blockedDelete !== null}
        onOpenChange={open => !open && onDismissBlocked?.()}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('model.library.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('model.library.deleteInUse', {count: blockedDelete?.count ?? 0})}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={onDismissBlocked}>
              {t('common.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (blockedDelete) {
                  onDelete?.(blockedDelete.model, true);
                }
                onDismissBlocked?.();
              }}
            >
              {t('model.library.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
