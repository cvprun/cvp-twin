import {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';

import {useTranslation} from 'react-i18next';

import {twinNs} from '@/i18n/useTwinI18n';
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
  type Floorplan,
  type LayerRole,
  type LayerRoles,
} from '@/lib/twin/floorplan';

/** 도면 밖에서 정하는 변환 선택(벽 높이 · 기본 두께 · 원점 · 바닥판 · 기둥). 닫았다 열어도 남는다. */
export type FloorplanConversionOptions = typeof DEFAULT_FLOORPLAN_OPTIONS;

export interface FloorplanImportOptions {
  /** 대화상자가 열려 있는가. 닫히면 읽은 도면 · 레이어 역할 · 단위 · 오류를 비운다. */
  open: boolean;
  /** 열 때 고른 것으로 둘 파일(바깥에서 놓은 DXF). 열려 있으면 곧바로 읽는다. */
  file?: File | null;
  /**
   * 해석이 끝난 노드들. 부르는 쪽이 한 번에 세션에 넣는다(되돌리기 한 칸). 대화상자를 닫는 것도 여기서 한다.
   */
  onImport?: (nodes: TwinNode[]) => void;
}

/**
 * 평면도 가져오기. 이름이 `FloorplanImportDialog` 의 prop 과 같아 그대로 펼쳐 넘긴다
 * (`<FloorplanImportDialog {...floorplanImport} open … />`).
 */
export interface TwinFloorplanImportState {
  /** 읽은 도면. 고르기 전 · 읽지 못했으면 `null`. */
  document: DxfDocument | null;
  /** 레이어별 역할. 읽을 때 이름으로 추정하고 사람이 고친다. */
  roles: LayerRoles;
  onRoleChange: (layer: string, role: LayerRole) => void;
  /** 도면 단위의 미터 배율. 도면이 단위를 말하지 않으면 `null` 이고, 사람이 고를 때까지 해석하지 않는다. */
  unitScale: number | null;
  onUnitScaleChange: (unitScale: number) => void;
  options: FloorplanConversionOptions;
  onOptionChange: <K extends keyof FloorplanConversionOptions>(
    key: K,
    value: FloorplanConversionOptions[K]
  ) => void;
  reading: boolean;
  /** 읽기 · 변환의 오류 문구. */
  error: string | null;
  /** 지금 역할 · 단위 · 선택으로 해석한 결과. 미리보기와 가져오기가 같은 것을 본다. */
  plan: Floorplan | null;
  /** 파일을 고른다. 읽고 레이어 역할 · 단위를 추정한다. */
  onFileChange: (file: File | null | undefined) => Promise<void>;
  /** 해석 결과를 노드로 옮겨 `onImport` 로 넘긴다. 노드가 너무 많으면 넘기지 않고 오류를 남긴다. */
  onSubmit: () => void;
}

/**
 * DXF 한 장을 읽고(`parseDxf`) 레이어 역할 · 단위 · 선택에 따라 해석해(`readFloorplan`) 노드로 옮긴다
 * (`floorplanToNodes`). host 를 부르지 않는다.
 */
export function useFloorplanImport({
  open,
  file: initialFile = null,
  onImport,
}: FloorplanImportOptions): TwinFloorplanImportState {
  const {t} = useTranslation(twinNs);

  const [document, setDocument] = useState<DxfDocument | null>(null);
  const [roles, setRoles] = useState<LayerRoles>({});
  const [unitScale, setUnitScale] = useState<number | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [options, setOptions] = useState<FloorplanConversionOptions>(
    DEFAULT_FLOORPLAN_OPTIONS
  );

  // 닫았다 열면 앞 도면이 남아 있지 않아야 한다. 변환 선택은 남긴다.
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

  const plan = useMemo(() => {
    if (!document || unitScale === null) {
      return null;
    }
    return readFloorplan(document, {
      unitScale,
      roles,
      defaultThickness: options.defaultThickness,
      includeSlab: options.includeSlab,
      includeColumns: options.includeColumns,
    });
  }, [
    document,
    unitScale,
    roles,
    options.defaultThickness,
    options.includeSlab,
    options.includeColumns,
  ]);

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

  const onSubmit = () => {
    if (!plan) {
      return;
    }
    setError(null);
    try {
      const {nodes} = floorplanToNodes(plan, {
        wallHeight: options.wallHeight,
        origin: options.origin,
      });
      onImport?.(nodes);
    } catch (caught) {
      setError(
        caught instanceof FloorplanTooLargeError
          ? t('floorplan.warn.tooLarge', {count: caught.count, max: MAX_NODES})
          : errorMessage(caught)
      );
    }
  };

  return {
    document,
    roles,
    onRoleChange: (layer, role) => setRoles(current => ({...current, [layer]: role})),
    unitScale,
    onUnitScaleChange: setUnitScale,
    options,
    onOptionChange: (key, value) => setOptions(current => ({...current, [key]: value})),
    reading,
    error,
    plan,
    onFileChange: choose,
    onSubmit,
  };
}
