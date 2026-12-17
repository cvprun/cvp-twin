import {useEffect, useRef} from 'react';

import {Loader2, Upload} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import CharCount from '@/ui/CharCount';
import {Button} from '@/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/ui/dialog';
import {Input} from '@/ui/input';
import {Label} from '@/ui/label';
import {Progress} from '@/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/select';
import {TWIN_MODEL_NAME_MAX} from '@/constants/twin';
import {submitOnEnter} from '@/lib/submit-on-enter';
import {byteLimitText, countLimitText} from '@/lib/twin/limits';
import {
  MODEL_LIMITS,
  UNIT_SCALES,
  type GlbInspection,
  type UnitScale,
} from '@/lib/twin/model-import';
import {twinNs} from '@/i18n/useTwinI18n';

export interface ModelImportDialogProps {
  open?: boolean;
  /** 올리는 중(`percent` 가 있다)에는 닫지 않는다. */
  onOpenChange?: (open: boolean) => void;
  /** 고른 파일의 검사 결과(`useModelImport`). 고르기 전이면 `null`. */
  inspection?: GlbInspection | null;
  /** 검사하는 중이다. */
  inspecting?: boolean;
  name?: string;
  onNameChange?: (name: string) => void;
  /** 단위 배율. 치수 표시가 이 배율을 곱해 보인다. */
  scale?: UnitScale;
  onScaleChange?: (scale: UnitScale) => void;
  /** 올리는 중의 진행률(0 ~ 100). 올리는 중이 아니면 `null` 이다. 올리는 중에는 입력 · 닫기가 잠긴다. */
  percent?: number | null;
  error?: string | null;
  /**
   * 파일 크기의 상한(host 의 `limits.modelMaxBytes`). 크기 거절 문구가 이 값을 적는다. 검사가 쓴 한도와 같아야 하므로
   * 기본값을 두지 않는다(`useModelImport` 의 묶음에 들어 있다).
   */
  maxBytes: number;
  /** 파일 칸에서 고른 파일. */
  onFileChange?: (file: File | undefined) => void;
  /** 가져오기 단추 · 이름 칸의 Enter. */
  onSubmit?: () => void;
}

/** 단위 배율 → i18n 접미. 1 은 "그대로"다. */
const UNIT_LABELS: Record<UnitScale, string> = {
  1: 'm',
  0.001: 'mm',
  0.01: 'cm',
  0.0254: 'inch',
};

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * GLB 한 장을 가져오는 다이얼로그.
 *
 * 검사 → 미리보기 → 이름·단위 → 업로드가 한 화면에서 이어진다. 단계를 나누지
 * 않은 이유는, 고를 것이 파일 하나와 값 둘뿐이라 화면을 넘길수록 "지금 무엇을
 * 가져오는 중인가" 가 흐려지기 때문이다.
 */
export default function ModelImportDialog({
  open = false,
  onOpenChange,
  inspection = null,
  inspecting = false,
  name = '',
  onNameChange,
  scale = 1,
  onScaleChange,
  percent = null,
  error = null,
  maxBytes,
  onFileChange,
  onSubmit,
}: ModelImportDialogProps) {
  const {t, i18n} = useTranslation(twinNs);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // 미리보기. WebGL 이 없는 환경(테스트·구형 브라우저)에서는 조용히 넘어간다 —
  // 그림이 없다고 가져오기를 막을 이유가 없다.
  useEffect(() => {
    const canvas = canvasRef.current;
    const scene = inspection?.scene;
    if (!canvas || !scene) {
      return;
    }
    let disposed = false;
    let dispose: (() => void) | undefined;

    void (async () => {
      try {
        const THREE = await import('three');
        const {thumbnailCamera} = await import('@/lib/twin/asset-thumbnail');
        if (disposed) {
          return;
        }

        const renderer = new THREE.WebGLRenderer({
          canvas,
          alpha: true,
          antialias: true,
        });
        renderer.setPixelRatio(1);
        renderer.setSize(canvas.width, canvas.height, false);

        const stage = new THREE.Scene();
        stage.add(new THREE.HemisphereLight(0xffffff, 0x404040, 2.2));
        const sun = new THREE.DirectionalLight(0xffffff, 1.4);
        sun.position.set(4, 6, 3);
        stage.add(sun);
        stage.add(scene as import('three').Object3D);

        const box = new THREE.Box3().setFromObject(scene as import('three').Object3D);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const shot = thumbnailCamera({w: size.x, h: size.y, d: size.z});

        const camera = new THREE.PerspectiveCamera(shot.fov, 1, 0.01, 5000);
        camera.position.set(
          center.x + shot.offset[0],
          center.y + shot.offset[1],
          center.z + shot.offset[2]
        );
        camera.lookAt(center);
        renderer.render(stage, camera);

        dispose = () => {
          stage.remove(scene as import('three').Object3D);
          renderer.dispose();
        };
      } catch {
        // 미리보기는 부속이다.
      }
    })();

    return () => {
      disposed = true;
      dispose?.();
    };
  }, [inspection]);

  const bbox = inspection?.bbox ?? {};
  const uploading = percent !== null;

  return (
    <Dialog open={open} onOpenChange={uploading ? undefined : onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('model.importTitle')}</DialogTitle>
          <DialogDescription>{t('model.importDescription')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="twin-model-file">{t('model.fileLabel')}</Label>
            <Input
              id="twin-model-file"
              type="file"
              accept=".glb,model/gltf-binary"
              disabled={uploading}
              onChange={event => onFileChange?.(event.target.files?.[0])}
            />
          </div>

          {inspecting && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              {t('model.inspecting')}
            </p>
          )}

          {inspection && !inspection.ok && (
            <div className="space-y-1 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
              <p className="font-medium">{t('model.reject.title')}</p>
              {inspection.reasons.map(reason => (
                <p key={reason}>
                  {t(`model.reject.${reason}`, {
                    size: byteLimitText(maxBytes),
                    max: countLimitText(MODEL_LIMITS.maxTriangles, i18n.language),
                  })}
                </p>
              ))}
            </div>
          )}

          {inspection?.ok && (
            <>
              <div className="flex gap-3">
                <canvas
                  ref={canvasRef}
                  width={128}
                  height={128}
                  className="h-32 w-32 shrink-0 rounded-md border bg-muted/40"
                  aria-hidden
                />
                <dl className="min-w-0 flex-1 space-y-1 text-xs text-muted-foreground">
                  <div className="flex justify-between gap-2">
                    <dt>{t('model.sizeLabel')}</dt>
                    <dd>
                      {t('model.sizeValue', {
                        w: round((bbox.w ?? 0) * scale),
                        d: round((bbox.d ?? 0) * scale),
                        h: round((bbox.h ?? 0) * scale),
                      })}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>{t('model.trianglesLabel')}</dt>
                    <dd>{inspection.triangles.toLocaleString()}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>{t('model.bytesLabel')}</dt>
                    <dd>{formatBytes(inspection.byteSize)}</dd>
                  </div>
                </dl>
              </div>

              {inspection.warnings.map(warning => (
                <p key={warning} className="text-xs text-amber-600 dark:text-amber-500">
                  {t(`model.warn.${warning}` as never)}
                </p>
              ))}

              <div className="space-y-1.5">
                <Label htmlFor="twin-model-name">{t('model.nameLabel')}</Label>
                <Input
                  id="twin-model-name"
                  value={name}
                  disabled={uploading}
                  onChange={event => onNameChange?.(event.target.value)}
                  maxLength={TWIN_MODEL_NAME_MAX}
                  aria-describedby="twin-model-name-count"
                  onKeyDown={event =>
                    submitOnEnter(event, () => onSubmit?.(), {
                      disabled: uploading || !inspection?.ok || !name.trim(),
                    })
                  }
                />
                <CharCount
                  id="twin-model-name-count"
                  value={name}
                  max={TWIN_MODEL_NAME_MAX}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="twin-model-unit">{t('model.unitLabel')}</Label>
                <Select
                  value={String(scale)}
                  disabled={uploading}
                  onValueChange={value => onScaleChange?.(Number(value) as UnitScale)}
                >
                  <SelectTrigger id="twin-model-unit">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {UNIT_SCALES.map(option => (
                      <SelectItem key={option} value={String(option)}>
                        {UNIT_LABELS[option]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">{t('model.unitHint')}</p>
              </div>
            </>
          )}

          {uploading && (
            <div className="space-y-1.5">
              <Progress value={percent ?? 0} />
              <p className="text-xs text-muted-foreground">
                {t('model.uploading', {percent: percent ?? 0})}
              </p>
            </div>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            disabled={uploading}
            onClick={() => onOpenChange?.(false)}
          >
            {t('common.cancel')}
          </Button>
          <Button
            onClick={() => onSubmit?.()}
            disabled={uploading || !inspection?.ok || !name.trim()}
          >
            {uploading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Upload className="mr-2 h-4 w-4" />
            )}
            {t('model.import')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
