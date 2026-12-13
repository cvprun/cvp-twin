import {useEffect, useLayoutEffect, useRef, useState} from 'react';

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
import {useHostFunctions, useImportModel} from '@/host/hooks';
import {submitOnEnter} from '@/lib/submit-on-enter';
import {
  defaultModelName,
  inspectGlb,
  modelImportOf,
  UNIT_SCALES,
  type GlbInspection,
  type UnitScale,
} from '@/lib/twin/model-import';
import {twinNs} from '@/i18n/useTwinI18n';
import type {TwinModel} from '@/types/twin';

export interface ModelImportDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** 가져오기가 끝났다. `scale` 은 단위 배율(1 이면 그대로). */
  onImported?: (model: TwinModel, scale: number) => void;
  /** 열 때 고른 것으로 둘 파일(바깥에서 놓은 GLB). 열리면 곧바로 검사한다. */
  file?: File | null;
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
  onImported,
  file: initialFile = null,
}: ModelImportDialogProps) {
  const {t} = useTranslation(twinNs);
  // 검사는 여기서, 올리기는 host 의 `models.useImportModel` 이 한다.
  const importModel = useImportModel();
  const {errorText} = useHostFunctions();

  const [file, setFile] = useState<File | null>(null);
  const [inspection, setInspection] = useState<GlbInspection | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [name, setName] = useState('');
  const [scale, setScale] = useState<UnitScale>(1);
  const [percent, setPercent] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // 닫았다 다시 열면 앞사람의 파일이 남아 있지 않아야 한다 — 그대로 두면 "가져오기"
  // 가 방금 고르지 않은 파일을 올린다.
  const [syncedOpen, setSyncedOpen] = useState(false);
  if (open !== syncedOpen) {
    setSyncedOpen(open);
    if (!open) {
      setFile(null);
      setInspection(null);
      setName('');
      setScale(1);
      setPercent(null);
      setError(null);
    }
  }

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

  const choose = async (chosen: File | null | undefined) => {
    if (!chosen) {
      return;
    }
    setError(null);
    setFile(chosen);
    setName(defaultModelName(chosen.name));
    setInspecting(true);
    try {
      const result = await inspectGlb(chosen);
      setInspection(result);
      // 치수가 수백 m 를 넘으면 mm 로 저장된 파일일 가능성이 높다. 값을 바꿔
      // 두지는 않는다 — 추측으로 배율을 걸면 정말 큰 모델이 조용히 작아진다.
      setScale(1);
    } catch (caught) {
      setError(errorText(caught));
      setInspection(null);
    } finally {
      setInspecting(false);
    }
  };

  // 바깥에서 받은 파일로 열리면 고른 것처럼 검사한다.
  const chooseRef = useRef(choose);
  useLayoutEffect(() => {
    chooseRef.current = choose;
  });
  useEffect(() => {
    if (open && initialFile) {
      void chooseRef.current(initialFile);
    }
  }, [open, initialFile]);

  const submit = async () => {
    if (!file || !inspection?.ok) {
      return;
    }
    setError(null);
    setPercent(0);
    try {
      const model = await importModel.mutateAsync({
        ...modelImportOf(file, inspection, name),
        onProgress: progress =>
          setPercent(
            progress.total > 0
              ? Math.round((progress.loaded / progress.total) * 100)
              : 0
          ),
      });
      onImported?.(model, scale);
      onOpenChange?.(false);
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setPercent(null);
    }
  };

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
              onChange={event => void choose(event.target.files?.[0])}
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
                <p key={reason}>{t(`model.reject.${reason}` as never)}</p>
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
                  onChange={event => setName(event.target.value)}
                  maxLength={TWIN_MODEL_NAME_MAX}
                  aria-describedby="twin-model-name-count"
                  onKeyDown={event =>
                    submitOnEnter(event, () => void submit(), {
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
                  onValueChange={value => setScale(Number(value) as UnitScale)}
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
            onClick={() => void submit()}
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
