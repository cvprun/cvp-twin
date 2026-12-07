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
import {
  useDeleteScreenImage,
  useHostFunctions,
  useScreenImages,
  useUploadScreenImage,
} from '@/host/hooks';
import {inspectScreenImage} from '@/lib/twin/screen-image-file';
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
}

/**
 * 화면 이미지 라이브러리. host 의 화면 그림(`screenImages` 묶음)을 카드로 보이고, 고르면 바인딩의 이미지가 된다. 올리기 전에
 * 브라우저가 형식 · 10 MiB · 가로세로를 거른다. 지우면 그 이미지를 건 화면은 꺼진 채가 된다(바인딩은 남는다).
 */
export default function ScreenImageLibrary({
  open = false,
  onOpenChange,
  selectedId = null,
  onPick,
  canManage = false,
}: ScreenImageLibraryProps) {
  const {t} = useTranslation(twinNs);
  // 목록은 창이 닫혀 있어도 읽는다(포트의 목록은 켜고 끌 수 없다). 캐시는 host 의 일이다.
  const query = useScreenImages();
  const upload = useUploadScreenImage();
  const remove = useDeleteScreenImage();
  const {errorText, screenImageUrl} = useHostFunctions();
  const inputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<TwinScreenImage | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  /** 그림을 읽지 못한 이미지(깨진 파일 등). 빈 칸 대신 대체 칸을 그린다. */
  const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set());

  const images = query.data;

  const choose = async (file: File | undefined) => {
    if (!file) {
      return;
    }
    setMessage(null);
    const inspection = await inspectScreenImage(file);
    if (!inspection.ok) {
      setMessage(t(`screenImage.rejected.${inspection.reason}` as never));
      return;
    }
    try {
      await upload.mutateAsync({
        file,
        name: inspection.name,
        width: inspection.width,
        height: inspection.height,
      });
    } catch (error) {
      setMessage(errorText(error));
    }
  };

  const confirmDelete = async () => {
    if (!deleting) {
      return;
    }
    setDeleteError(null);
    try {
      const result = await remove.mutateAsync(deleting.id);
      setDeleting(null);
      setMessage(
        result.referencing_scenes > 0
          ? t('screenImage.deletedInUse', {count: result.referencing_scenes})
          : null
      );
    } catch (error) {
      setDeleteError(errorText(error));
    }
  };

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
                  void choose(file);
                }}
              />
              <Button
                variant="outline"
                size="sm"
                disabled={upload.isPending}
                onClick={() => inputRef.current?.click()}
              >
                {upload.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="mr-2 h-4 w-4" />
                )}
                {t('screenImage.upload')}
              </Button>
              <span className="text-xs text-muted-foreground">
                {t('screenImage.limits')}
              </span>
            </div>
          )}

          {message && (
            <p role="status" className="text-sm text-amber-700 dark:text-amber-400">
              {message}
            </p>
          )}

          {query.isLoading ? (
            <BusyRegion label={t('common.loading')} className="grid grid-cols-3 gap-3">
              {[0, 1, 2].map(index => (
                <ShimmerBlock
                  key={index}
                  className="aspect-video rounded-md"
                  delayMs={index * 100}
                />
              ))}
            </BusyRegion>
          ) : query.isError && !images ? (
            <LoadErrorPanel size="compact" onRetry={() => void query.refetch?.()} />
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
                    {broken.has(image.id) || !screenImageUrl?.(image.id) ? (
                      <span className="flex aspect-video w-full items-center justify-center bg-muted text-muted-foreground">
                        <ImageOff className="h-5 w-5" />
                      </span>
                    ) : (
                      <img
                        src={screenImageUrl?.(image.id) ?? undefined}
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
                      onClick={() => {
                        setDeleteError(null);
                        setDeleting(image);
                      }}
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
        open={deleting !== null}
        onOpenChange={next => {
          if (!next) {
            setDeleting(null);
          }
        }}
        title={t('screenImage.deleteTitle')}
        description={t('screenImage.deleteDescription')}
        fileName={deleting?.name ?? ''}
        cancelLabel={t('common.cancel')}
        deleteLabel={t('common.delete')}
        deletingLabel={t('screenImage.deleting')}
        isDeleting={remove.isPending}
        error={deleteError}
        onConfirm={() => void confirmDelete()}
      />
    </>
  );
}
