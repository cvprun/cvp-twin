import {useRef, useState} from 'react';

import {Check, ImageOff, Loader2, Trash2, Upload} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import BusyRegion from '@/ui/BusyRegion';
import LoadErrorPanel from '@/ui/LoadErrorPanel';
import ShimmerBlock from '@/ui/ShimmerBlock';
import DeleteFileDialog from '@/ui/DeleteFileDialog';
import {Button} from '@/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/ui/dialog';
import {byteLimitText} from '@/lib/twin/limits';
import type {QueryViewPhase} from '@/lib/view-phase';
import {twinNs} from '@/i18n/useTwinI18n';
import {TWIN_SCREEN_IMAGE_TYPES, type TwinScreenImage} from '@/types/twin';

export interface ScreenImageLibraryProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** 지금 화면에 건 이미지. 카드에 표시한다. */
  selectedId?: string | null;
  /** 카드를 고르면 그 이미지 id 를 올리고 닫힌다. */
  onPick?: (imageId: string) => void;
  /** 올리기 · 지우기를 할 수 있는가(editor 이상). 아니면 고르기만 한다. */
  canManage?: boolean;
  /** 화면 그림(`useScreenImageLibrary`). 받기 전이면 `undefined` 다. */
  images?: readonly TwinScreenImage[];
  phase?: QueryViewPhase;
  /** 실패 패널의 '다시 시도'. */
  onRetry?: () => void;
  /** 카드의 그림 주소. 없거나 `null` 이면 대체 칸을 그린다. */
  imageUrl?: (imageId: string) => string | null;
  /** 고른 파일을 올린다. 검사(형식 · 크기 · 가로세로)는 받는 쪽이 한다. */
  onUpload?: (file: File) => void;
  /**
   * 파일 크기의 상한(host 의 `limits.screenImageMaxBytes`). 올리기 단추 옆의 안내가 이 값을 적는다. 검사가 쓴 한도와
   * 같아야 하므로 기본값을 두지 않는다(`useScreenImageLibrary` 의 묶음에 들어 있다).
   */
  maxBytes: number;
  uploading?: boolean;
  /** 올리기 거절 · 실패, 지운 그림을 걸었던 씬 수 같은 한 줄 알림. */
  message?: string | null;
  /** 지우기를 확인받는 그림. 있으면 확인 창이 열린다. */
  pendingDelete?: TwinScreenImage | null;
  /** 카드의 지우기 단추. */
  onDeleteRequest?: (image: TwinScreenImage) => void;
  /** 확인 창을 닫는다. */
  onDeleteCancel?: () => void;
  /** 확인 창의 지우기. */
  onDeleteConfirm?: () => void;
  deleting?: boolean;
  deleteError?: string | null;
}

/**
 * 화면 이미지 라이브러리. host 의 화면 그림을 카드로 보이고, 고르면 바인딩의 이미지가 된다. 올리기 전에 브라우저가
 * 형식 · 크기 · 가로세로를 거른다(`useScreenImageLibrary`). 지우면 그 이미지를 건 화면은 꺼진 채가 된다(바인딩은
 * 남는다).
 */
export default function ScreenImageLibrary({
  open = false,
  onOpenChange,
  selectedId = null,
  onPick,
  canManage = false,
  images,
  phase = 'ready',
  onRetry,
  imageUrl,
  onUpload,
  maxBytes,
  uploading = false,
  message = null,
  pendingDelete = null,
  onDeleteRequest,
  onDeleteCancel,
  onDeleteConfirm,
  deleting = false,
  deleteError = null,
}: ScreenImageLibraryProps) {
  const {t} = useTranslation(twinNs);
  const inputRef = useRef<HTMLInputElement>(null);
  /** 그림을 읽지 못한 이미지(손상된 파일 등). 빈 칸 대신 대체 칸을 그린다. */
  const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set());

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t('screenImage.title')}</DialogTitle>
            <DialogDescription>{t('screenImage.description')}</DialogDescription>
          </DialogHeader>

          {canManage && (
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="file"
                accept={TWIN_SCREEN_IMAGE_TYPES.join(',')}
                className="hidden"
                data-testid="screen-image-input"
                onChange={event => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) {
                    onUpload?.(file);
                  }
                }}
              />
              <Button
                variant="outline"
                size="sm"
                disabled={uploading}
                onClick={() => inputRef.current?.click()}
              >
                {uploading ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="mr-2 h-4 w-4" />
                )}
                {t('screenImage.upload')}
              </Button>
              <span className="text-xs text-muted-foreground">
                {t('screenImage.limits', {size: byteLimitText(maxBytes)})}
              </span>
            </div>
          )}

          {message && (
            <p role="status" className="text-sm text-amber-700 dark:text-amber-400">
              {message}
            </p>
          )}

          {phase === 'loading' ? (
            <BusyRegion label={t('common.loading')} className="grid grid-cols-3 gap-3">
              {[0, 1, 2].map(index => (
                <ShimmerBlock
                  key={index}
                  className="aspect-video rounded-md"
                  delayMs={index * 100}
                />
              ))}
            </BusyRegion>
          ) : phase === 'failed' ? (
            <LoadErrorPanel size="compact" onRetry={onRetry} />
          ) : (images ?? []).length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {t('screenImage.empty')}
            </p>
          ) : (
            <ul className="grid max-h-[60vh] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3">
              {(images ?? []).map(image => (
                <li key={image.id} className="relative">
                  <button
                    type="button"
                    aria-pressed={image.id === selectedId}
                    className="group block w-full overflow-hidden rounded-md border text-left hover:border-primary aria-pressed:border-primary aria-pressed:ring-2 aria-pressed:ring-primary/40"
                    onClick={() => {
                      onPick?.(image.id);
                      onOpenChange?.(false);
                    }}
                  >
                    {broken.has(image.id) || !imageUrl?.(image.id) ? (
                      <span className="flex aspect-video w-full items-center justify-center bg-muted text-muted-foreground">
                        <ImageOff className="h-5 w-5" />
                      </span>
                    ) : (
                      <img
                        src={imageUrl?.(image.id) ?? undefined}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="aspect-video w-full bg-muted object-cover"
                        onError={() =>
                          setBroken(current => new Set(current).add(image.id))
                        }
                      />
                    )}
                    <span className="flex items-center gap-1 px-2 py-1.5 text-xs">
                      {image.id === selectedId && (
                        <Check className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span className="min-w-0 flex-1 truncate">{image.name}</span>
                      <span className="shrink-0 text-muted-foreground">
                        {image.width}×{image.height}
                      </span>
                    </span>
                  </button>
                  {canManage && (
                    <Button
                      variant="secondary"
                      size="icon"
                      className="absolute right-1.5 top-1.5 h-7 w-7"
                      aria-label={t('screenImage.delete', {name: image.name})}
                      onClick={() => onDeleteRequest?.(image)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>

      <DeleteFileDialog
        open={pendingDelete !== null}
        onOpenChange={next => {
          if (!next) {
            onDeleteCancel?.();
          }
        }}
        title={t('screenImage.deleteTitle')}
        description={t('screenImage.deleteDescription')}
        fileName={pendingDelete?.name ?? ''}
        cancelLabel={t('common.cancel')}
        deleteLabel={t('common.delete')}
        deletingLabel={t('screenImage.deleting')}
        isDeleting={deleting}
        error={deleteError}
        onConfirm={() => onDeleteConfirm?.()}
      />
    </>
  );
}
