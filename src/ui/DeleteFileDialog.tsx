import {type ReactNode} from 'react';

import {Loader2} from 'lucide-react';

import {Button} from '@/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/ui/dialog';

interface DeleteFileDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title?: string;
  description?: ReactNode;
  fileName?: string;
  cancelLabel?: string;
  deleteLabel?: string;
  deletingLabel?: string;
  isDeleting?: boolean;
  /**
   * 지우지 못한 이유 · 지금 지울 수 없는 이유. 있으면 머리 아래에 한 줄로 보인다 — 대화상자는
   * 닫히지 않고, '취소' 로 닫을 수 있다.
   */
  error?: ReactNode;
  /** 삭제 단추만 끈다(예: 지금은 지울 수 없는 상태다). 이유는 `error` 로 말한다. */
  confirmDisabled?: boolean;
  onConfirm?: () => void;
}

export default function DeleteFileDialog({
  open = false,
  onOpenChange,
  title = 'Delete File',
  description,
  fileName = '',
  cancelLabel = 'Cancel',
  deleteLabel = 'Delete',
  deletingLabel = 'Deleting...',
  isDeleting = false,
  error,
  confirmDisabled = false,
  onConfirm,
}: DeleteFileDialogProps) {
  const handleOpenChange = (nextOpen: boolean) => {
    if (!isDeleting) {
      onOpenChange?.(nextOpen);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {description ?? (
              <>
                Are you sure you want to delete <strong>{fileName}</strong>? This action
                cannot be undone.
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <p role="alert" className="text-sm break-keep text-destructive">
            {error}
          </p>
        ) : null}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={isDeleting}
          >
            {cancelLabel}
          </Button>
          <Button
            variant="destructive"
            onClick={onConfirm}
            disabled={isDeleting || confirmDisabled}
          >
            {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isDeleting ? deletingLabel : deleteLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
