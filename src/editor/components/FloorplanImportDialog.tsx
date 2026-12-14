import {useMemo} from 'react';

import {Loader2, Ruler} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import NumberInput from '@/ui/NumberInput';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/select';
import {Switch} from '@/ui/switch';
import type {DxfDocument} from '@/lib/dxf';
import {
  DEFAULT_FLOORPLAN_OPTIONS,
  type Floorplan,
  type FloorplanOptions,
  type LayerRole,
  type LayerRoles,
} from '@/lib/twin/floorplan';
import {twinNs} from '@/i18n/useTwinI18n';

import FloorplanPreview from '@/editor/components/FloorplanPreview';

/** 도면 밖에서 정하는 변환 선택(벽 높이 · 기본 두께 · 원점 · 바닥판 · 기둥). */
export type FloorplanDialogOptions = Omit<FloorplanOptions, 'unitScale' | 'roles'>;

export interface FloorplanImportDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** 읽은 도면(`useFloorplanImport`). 없으면 파일 칸만 있다. */
  document?: DxfDocument | null;
  /** 레이어별 역할. 없는 레이어는 무시다. */
  roles?: LayerRoles;
  onRoleChange?: (layer: string, role: LayerRole) => void;
  /** 도면 단위의 미터 배율. 도면이 단위를 말하지 않으면 `null` 이다. */
  unitScale?: number | null;
  onUnitScaleChange?: (unitScale: number) => void;
  options?: FloorplanDialogOptions;
  onOptionChange?: <K extends keyof FloorplanDialogOptions>(
    key: K,
    value: FloorplanDialogOptions[K]
  ) => void;
  /** 도면을 읽는 중이다. */
  reading?: boolean;
  error?: string | null;
  /** 지금 역할 · 단위 · 선택으로 해석한 결과. 미리보기 · 요약이 이것을 그린다. 벽이 없으면 가져오기가 잠긴다. */
  plan?: Floorplan | null;
  /** 파일 칸에서 고른 파일. */
  onFileChange?: (file: File | undefined) => void;
  /** 가져오기 단추. */
  onSubmit?: () => void;
}

const ROLES: LayerRole[] = ['wall', 'door', 'window', 'column', 'outline', 'ignore'];

/** 단위 선택지. 도면이 단위를 말하지 않으면 이 중에서 고른다. */
const UNITS: {scale: number; label: string}[] = [
  {scale: 0.001, label: 'mm'},
  {scale: 0.01, label: 'cm'},
  {scale: 1, label: 'm'},
  {scale: 0.0254, label: 'inch'},
  {scale: 0.3048, label: 'ft'},
];

function unitLabel(scale: number): string {
  return UNITS.find(unit => Math.abs(unit.scale - scale) < 1e-9)?.label ?? '?';
}

/**
 * DXF 한 장을 씬 노드로 옮기는 다이얼로그.
 *
 * 레이어 역할을 사람이 고칠 수 있게 두는 것이 이 화면의 존재 이유다. 도면마다
 * 레이어 이름이 제각각이라(`A-WALL`·`WALL`·`벽`·`0`) 추정만 믿으면 조용히 빈
 * 결과가 나오고, 그때 사용자에게는 "가져왔는데 아무것도 없다" 로만 보인다.
 */
export default function FloorplanImportDialog({
  open = false,
  onOpenChange,
  document = null,
  roles = {},
  onRoleChange,
  unitScale = null,
  onUnitScaleChange,
  options = DEFAULT_FLOORPLAN_OPTIONS,
  onOptionChange,
  reading = false,
  error = null,
  plan = null,
  onFileChange,
  onSubmit,
}: FloorplanImportDialogProps) {
  const {t} = useTranslation(twinNs);

  /** 레이어별 엔티티 수 — 어느 레이어가 도면의 본체인지 한눈에 보인다. */
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const entity of document?.entities ?? []) {
      map.set(entity.layer, (map.get(entity.layer) ?? 0) + 1);
    }
    return map;
  }, [document]);

  const openingCounts = useMemo(() => {
    let doors = 0;
    let windows = 0;
    for (const wall of plan?.walls ?? []) {
      if (wall.opening?.kind === 'door') {
        doors += 1;
      } else if (wall.opening?.kind === 'window') {
        windows += 1;
      }
    }
    return {doors, windows};
  }, [plan]);

  const skipped = Object.entries(document?.skipped ?? {})
    .map(([type, count]) => `${type} ${count}`)
    .join(', ');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t('floorplan.title')}</DialogTitle>
          <DialogDescription>{t('floorplan.description')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="twin-dxf-file">{t('floorplan.fileLabel')}</Label>
            <Input
              id="twin-dxf-file"
              type="file"
              accept=".dxf,image/vnd.dxf"
              onChange={event => onFileChange?.(event.target.files?.[0])}
            />
          </div>

          {reading && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              {t('floorplan.reading')}
            </p>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}

          {document && (
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="twin-dxf-unit">{t('floorplan.unitLabel')}</Label>
                  <Select
                    value={unitScale === null ? '' : String(unitScale)}
                    onValueChange={value => onUnitScaleChange?.(Number(value))}
                  >
                    <SelectTrigger id="twin-dxf-unit">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {UNITS.map(unit => (
                        <SelectItem key={unit.label} value={String(unit.scale)}>
                          {unit.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    {document.unitScale === null
                      ? t('floorplan.unitUnknown')
                      : t('floorplan.unitAuto', {
                          unit: unitLabel(document.unitScale),
                        })}
                  </p>
                </div>

                <div>
                  <p className="mb-1 text-xs font-medium text-muted-foreground">
                    {t('floorplan.layers')}
                  </p>
                  <div className="max-h-56 space-y-1 overflow-y-auto rounded-md border p-1.5">
                    {document.layers.map(layer => (
                      <div key={layer.name} className="flex items-center gap-1.5">
                        <span className="min-w-0 flex-1 truncate text-xs">
                          {layer.name}
                          <span className="ml-1 text-muted-foreground">
                            {counts.get(layer.name) ?? 0}
                          </span>
                        </span>
                        <Select
                          value={roles[layer.name] ?? 'ignore'}
                          onValueChange={value =>
                            onRoleChange?.(layer.name, value as LayerRole)
                          }
                        >
                          <SelectTrigger className="h-7 w-28" aria-label={layer.name}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {ROLES.map(role => (
                              <SelectItem key={role} value={role}>
                                {t(`floorplan.role.${role}` as never)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <FloorplanPreview
                  className="aspect-square w-full"
                  walls={plan?.walls}
                  columns={plan?.columns}
                  slab={plan?.slab}
                  unassigned={plan?.unassigned}
                />

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="twin-dxf-height">{t('floorplan.wallHeight')}</Label>
                    <NumberInput
                      id="twin-dxf-height"
                      spinnerSize="sm"
                      step={0.1}
                      value={options.wallHeight}
                      onChange={event => {
                        const next = Number(event.target.value);
                        if (Number.isFinite(next)) {
                          onOptionChange?.('wallHeight', next);
                        }
                      }}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="twin-dxf-thickness">
                      {t('floorplan.thickness')}
                    </Label>
                    <NumberInput
                      id="twin-dxf-thickness"
                      spinnerSize="sm"
                      step={0.01}
                      value={options.defaultThickness}
                      onChange={event => {
                        const next = Number(event.target.value);
                        if (Number.isFinite(next)) {
                          onOptionChange?.('defaultThickness', next);
                        }
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="twin-dxf-origin">{t('floorplan.origin')}</Label>
                  <Select
                    value={options.origin}
                    onValueChange={value =>
                      onOptionChange?.(
                        'origin',
                        value as FloorplanDialogOptions['origin']
                      )
                    }
                  >
                    <SelectTrigger id="twin-dxf-origin">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="center">
                        {t('floorplan.originCenter')}
                      </SelectItem>
                      <SelectItem value="dxf">{t('floorplan.originDxf')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="twin-dxf-slab" className="text-xs">
                    {t('floorplan.includeSlab')}
                  </Label>
                  <Switch
                    id="twin-dxf-slab"
                    checked={options.includeSlab}
                    onCheckedChange={checked =>
                      onOptionChange?.('includeSlab', checked)
                    }
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="twin-dxf-columns" className="text-xs">
                    {t('floorplan.includeColumns')}
                  </Label>
                  <Switch
                    id="twin-dxf-columns"
                    checked={options.includeColumns}
                    onCheckedChange={checked =>
                      onOptionChange?.('includeColumns', checked)
                    }
                  />
                </div>
              </div>
            </div>
          )}

          {plan && (
            <div className="space-y-1 text-xs text-muted-foreground">
              <p>
                {t('floorplan.summary', {
                  walls: plan.walls.length,
                  doors: openingCounts.doors,
                  windows: openingCounts.windows,
                  columns: plan.columns.length,
                })}
              </p>
              {plan.walls.length === 0 && (
                <p className="text-amber-600 dark:text-amber-500">
                  {t('floorplan.warn.noWalls')}
                </p>
              )}
              {plan.unassigned.length > 0 && (
                <p className="text-amber-600 dark:text-amber-500">
                  {t('floorplan.warn.unassignedOpenings', {
                    count: plan.unassigned.length,
                  })}
                </p>
              )}
              {skipped && <p>{t('floorplan.skipped', {items: skipped})}</p>}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange?.(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={() => onSubmit?.()}
            disabled={!plan || plan.walls.length === 0}
          >
            <Ruler className="mr-2 h-4 w-4" />
            {t('floorplan.import')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
