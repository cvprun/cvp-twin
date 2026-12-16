import {useState} from 'react';

import {useTranslation} from 'react-i18next';

import {
  useDeleteScreenImage,
  useHostFeatures,
  useHostFunctions,
  useHostLimits,
  useScreenImages,
  useUploadScreenImage,
} from '@/host/hooks';
import {twinNs} from '@/i18n/useTwinI18n';
import {byteLimitText} from '@/lib/twin/limits';
import {
  inspectScreenImage,
  type ScreenImageRejection,
} from '@/lib/twin/screen-image-file';
import type {QueryViewPhase} from '@/lib/view-phase';
import type {TwinScreenImage} from '@/types/twin';

/**
 * 화면 그림 라이브러리. 이름이 `ScreenImageLibrary` 의 prop 과 같아 그대로 펼쳐 넘긴다
 * (`<ScreenImageLibrary {...library} open … />`).
 */
export interface TwinScreenImageLibrary {
  /** host 의 화면 그림. 받기 전이면 `undefined` 다. */
  images: readonly TwinScreenImage[] | undefined;
  phase: QueryViewPhase;
  /** 다시 받는다. */
  onRetry: () => void;
  /** 그림의 주소. `null` 이면 그 그림은 읽을 수 없다. */
  imageUrl: (imageId: string) => string | null;
  /** 파일을 검사(형식 · 크기 · 가로세로)하고 올린다. 거절 · 실패는 `message` 로 알린다. */
  onUpload: (file: File) => Promise<void>;
  /** 파일 크기의 상한(host 의 `limits.screenImageMaxBytes`, 없으면 기본값). 안내 문구가 이 값을 적는다. */
  maxBytes: number;
  uploading: boolean;
  /** 올리기 거절 · 실패, 지운 그림을 걸었던 씬 수. 없으면 `null`. */
  message: string | null;
  /** 지우기를 확인받는 그림. 없으면 `null`. */
  pendingDelete: TwinScreenImage | null;
  /** 이 그림을 지울지 묻는다. */
  onDeleteRequest: (image: TwinScreenImage) => void;
  /** 묻기를 걷는다. */
  onDeleteCancel: () => void;
  /** 묻던 그림을 지운다. 성공하면 묻기를 걷고, 실패하면 `deleteError` 를 남긴 채 묻기를 둔다. */
  onDeleteConfirm: () => Promise<void>;
  deleting: boolean;
  deleteError: string | null;
}

/** 화면 그림 목록을 읽는 때. */
export interface ScreenImageLibraryOptions {
  /**
   * 거짓이면 목록을 읽지 않는다(`images` 는 `undefined`, `phase` 는 `loading`). 기본은 참이다. 목록을 쓸 화면이 아직
   * 없을 때 끈다. 이 인자를 따르는 것은 host 의 일이다(docs/guides/host-port.md 의 "선택 묶음").
   */
  enabled?: boolean;
}

/**
 * host 의 화면 그림 묶음(`screenImages`)을 라이브러리 창이 받는 값으로 묶는다. 묶음이 없는 host 에서는 `undefined`
 * 다(D7). 그 화면에는 화면 이미지 바인딩도 라이브러리도 없다. 읽기를 꺼 둔 것(`enabled: false`)은 묶음이 없는 것과
 * 다르다. 그때도 값을 돌려준다.
 *
 * 창이 닫혀 있어도 목록을 읽는다. 읽는 때를 미루려면 `enabled` 로 끈다. 캐시는 host 의 일이다.
 */
export function useScreenImageLibrary(
  options: ScreenImageLibraryOptions = {}
): TwinScreenImageLibrary | undefined {
  const {t} = useTranslation(twinNs);
  const reading = options.enabled ?? true;
  const enabled = useHostFeatures().screenImages;
  const query = useScreenImages({enabled: reading});
  const upload = useUploadScreenImage();
  const remove = useDeleteScreenImage();
  const {errorText, screenImageUrl} = useHostFunctions();
  const limits = useHostLimits();
  const [message, setMessage] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<TwinScreenImage | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  if (!enabled) {
    return undefined;
  }

  const images = query.data;

  /** 거절 문구. 크기 · 변의 문구는 걸린 한도를 적는다. */
  const rejectionText = (reason: ScreenImageRejection) => {
    switch (reason) {
      case 'tooLarge':
        return t('screenImage.rejected.tooLarge', {
          size: byteLimitText(limits.screenImageMaxBytes),
        });
      case 'tooWide':
        return t('screenImage.rejected.tooWide', {side: limits.screenImageMaxSide});
      default:
        return t(`screenImage.rejected.${reason}`);
    }
  };

  const onUpload = async (file: File) => {
    setMessage(null);
    const inspection = await inspectScreenImage(file, limits);
    if (!inspection.ok) {
      setMessage(rejectionText(inspection.reason));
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

  const onDeleteConfirm = async () => {
    if (!pendingDelete) {
      return;
    }
    setDeleteError(null);
    try {
      const result = await remove.mutateAsync(pendingDelete.id);
      setPendingDelete(null);
      setMessage(
        result.referencing_scenes > 0
          ? t('screenImage.deletedInUse', {count: result.referencing_scenes})
          : null
      );
    } catch (error) {
      setDeleteError(errorText(error));
    }
  };

  return {
    images,
    // 받는 중이거나 아직 읽지 않았으면 골격, 받아 둔 것 없이 실패했으면 다시 시도, 그 밖은 목록(빈 목록 포함)이다.
    phase:
      !reading || query.isLoading
        ? 'loading'
        : query.isError && !images
          ? 'failed'
          : 'ready',
    onRetry: () => {
      // 묶음이 없는 host 의 빈 목록에는 다시 받기가 없다.
      if ('refetch' in query) {
        void query.refetch?.();
      }
    },
    imageUrl: imageId => screenImageUrl?.(imageId) ?? null,
    onUpload,
    maxBytes: limits.screenImageMaxBytes,
    uploading: upload.isPending,
    message,
    pendingDelete,
    onDeleteRequest: image => {
      setDeleteError(null);
      setPendingDelete(image);
    },
    onDeleteCancel: () => setPendingDelete(null),
    onDeleteConfirm,
    deleting: remove.isPending,
    deleteError,
  };
}
