import {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';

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
import {DxfParseError, parseDxf, type DxfDocument} from '@/lib/dxf';
import {errorMessage} from '@/lib/errors';
import type {TwinNode} from '@/lib/twin/document';
import {
  DEFAULT_FLOORPLAN_OPTIONS,
  FloorplanTooLargeError,
  MAX_NODES,
  floorplanToNodes,
  guessLayerRoles,
  readFloorplan,
  type LayerRole,
  type LayerRoles,
} from '@/lib/twin/floorplan';
import {twinNs} from '@/i18n/useTwinI18n';

import FloorplanPreview from '@/editor/components/FloorplanPreview';

export interface FloorplanImportDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** 해석이 끝난 노드들. 페이지가 한 번에 스토어에 넣는다(undo 한 칸). */
  onImport?: (nodes: TwinNode[]) => void;
  /** 열 때 고른 것으로 둘 파일(바깥에서 놓은 DXF). 열리면 곧바로 읽는다. */
  file?: File | null;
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
  onImport,
  file: initialFile = null,
}: FloorplanImportDialogProps) {
  const {t} = useTranslation(twinNs);

  const [document, setDocument] = useState<DxfDocument | null>(null);
  const [roles, setRoles] = useState<LayerRoles>({});
  const [unitScale, setUnitScale] = useState<number | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [wallHeight, setWallHeight] = useState(DEFAULT_FLOORPLAN_OPTIONS.wallHeight);
  const [thickness, setThickness] = useState(
    DEFAULT_FLOORPLAN_OPTIONS.defaultThickness
  );
  const [origin, setOrigin] = useState<'center' | 'dxf'>(
    DEFAULT_FLOORPLAN_OPTIONS.origin
  );
  const [includeSlab, setIncludeSlab] = useState(true);
  const [includeColumns, setIncludeColumns] = useState(true);

  // 닫았다 열면 앞 도면이 남아 있지 않아야 한다.
  const [syncedOpen, setSyncedOpen] = useState(false);
  if (open !== syncedOpen) {
    setSyncedOpen(open);
    if (!open) {
      setDocument(null);
      setRoles({});
      setUnitScale(null);
      setError(null);
    }
  }

  /** 레이어별 엔티티 수 — 어느 레이어가 도면의 본체인지 한눈에 보인다. */
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const entity of document?.entities ?? []) {
      map.set(entity.layer, (map.get(entity.layer) ?? 0) + 1);
    }
    return map;
  }, [document]);

  const plan = useMemo(() => {
    if (!document || unitScale === null) {
      return null;
    }
    return readFloorplan(document, {
      unitScale,
      roles,
      defaultThickness: thickness,
      includeSlab,
      includeColumns,
    });
  }, [document, unitScale, roles, thickness, includeSlab, includeColumns]);

  const choose = async (file: File | null | undefined) => {
    if (!file) {
      return;
    }
    setError(null);
    setReading(true);
    try {
      const parsed = parseDxf(await file.text());
      setDocument(parsed);
      setRoles(guessLayerRoles(parsed.layers));
      setUnitScale(parsed.unitScale);
    } catch (caught) {
      setDocument(null);
      setError(
        caught instanceof DxfParseError
          ? t(`floorplan.error.${caught.reason}` as never)
          : errorMessage(caught)
      );
    } finally {
      setReading(false);
    }
  };

  // 바깥에서 받은 파일로 열리면 고른 것처럼 읽는다.
  const chooseRef = useRef(choose);
  useLayoutEffect(() => {
    chooseRef.current = choose;
  });
  useEffect(() => {
    if (open && initialFile) {
      void chooseRef.current(initialFile);
    }
  }, [open, initialFile]);

  const submit = () => {
    if (!plan) {
      return;
    }
    setError(null);
    try {
      const {nodes} = floorplanToNodes(plan, {wallHeight, origin});
      onImport?.(nodes);
      onOpenChange?.(false);
    } catch (caught) {
      setError(
        caught instanceof FloorplanTooLargeError
          ? t('floorplan.warn.tooLarge', {count: caught.count, max: MAX_NODES})
          : errorMessage(caught)
      );
    }
  };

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
              onChange={event => void choose(event.target.files?.[0])}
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
                    onValueChange={value => setUnitScale(Number(value))}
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
                            setRoles({...roles, [layer.name]: value as LayerRole})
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
                      value={wallHeight}
                      onChange={event => {
                        const next = Number(event.target.value);
                        if (Number.isFinite(next)) {
                          setWallHeight(next);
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
                      value={thickness}
                      onChange={event => {
                        const next = Number(event.target.value);
                        if (Number.isFinite(next)) {
                          setThickness(next);
                        }
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="twin-dxf-origin">{t('floorplan.origin')}</Label>
                  <Select
                    value={origin}
                    onValueChange={value => setOrigin(value as 'center' | 'dxf')}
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
                    checked={includeSlab}
                    onCheckedChange={setIncludeSlab}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="twin-dxf-columns" className="text-xs">
                    {t('floorplan.includeColumns')}
                  </Label>
                  <Switch
                    id="twin-dxf-columns"
                    checked={includeColumns}
                    onCheckedChange={setIncludeColumns}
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
          <Button onClick={submit} disabled={!plan || plan.walls.length === 0}>
            <Ruler className="mr-2 h-4 w-4" />
            {t('floorplan.import')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
