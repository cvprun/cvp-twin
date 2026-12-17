import {useEffect, useLayoutEffect, useRef, useState} from 'react';

import {useHostFunctions, useHostLimits, useImportModel} from '@/host/hooks';
import {
  defaultModelName,
  inspectGlb,
  modelImportOf,
  type GlbInspection,
  type UnitScale,
} from '@/lib/twin/model-import';
import type {TwinModel} from '@/types/twin';

export interface ModelImportOptions {
  /** 대화상자가 열려 있는가. 닫히면 고른 파일 · 검사 · 이름 · 단위 · 오류를 비운다. */
  open: boolean;
  /** 열 때 고른 것으로 둘 파일(바깥에서 놓은 GLB). 열려 있으면 곧바로 검사한다. */
  file?: File | null;
  /**
   * 올리기가 끝났다. `scale` 은 단위 배율(1 이면 그대로)이다. 대화상자를 닫는 것도 부르는 쪽이 여기서 한다(닫히면
   * 이 훅이 상태를 비운다).
   */
  onImported?: (model: TwinModel, scale: number) => void;
}

/**
 * 모델 가져오기. 이름이 `ModelImportDialog` 의 prop 과 같아 그대로 펼쳐 넘긴다
 * (`<ModelImportDialog {...modelImport} open … />`).
 */
export interface TwinModelImportState {
  /** 고른 파일의 검사 결과. 고르기 전 · 검사가 실패했으면 `null`. */
  inspection: GlbInspection | null;
  inspecting: boolean;
  name: string;
  onNameChange: (name: string) => void;
  scale: UnitScale;
  onScaleChange: (scale: UnitScale) => void;
  /** 올리는 중의 진행률(0 ~ 100). 올리는 중이 아니면 `null`. */
  percent: number | null;
  /** 검사 · 올리기의 오류 문구(host 의 `errorText`). */
  error: string | null;
  /** 파일 크기의 상한(host 의 `limits.modelMaxBytes`, 없으면 기본값). 크기 거절 문구가 이 값을 적는다. */
  maxBytes: number;
  /** 파일을 고른다. 이름을 파일 이름으로 채우고 검사한다. */
  onFileChange: (file: File | null | undefined) => Promise<void>;
  /** 검사에 통과한 파일을 올린다. */
  onSubmit: () => Promise<void>;
}

/**
 * GLB 한 장을 검사하고 host 의 `models.useImportModel` 로 올린다. 검사는 브라우저(`inspectGlb`)가 host 의 한도
 * (`limits`)로 하고, 올리기와 진행률은 host 가 한다. 올리는 중에 이 훅을 쓰는 화면이 사라지면(편집기를 떠났다) 올리기를 중단한다(`AbortSignal`). 그 뒤의
 * 결과는 버린다.
 */
export function useModelImport({
  open,
  file: initialFile = null,
  onImported,
}: ModelImportOptions): TwinModelImportState {
  const importModel = useImportModel();
  const {errorText} = useHostFunctions();
  const limits = useHostLimits();

  const [file, setFile] = useState<File | null>(null);
  const [inspection, setInspection] = useState<GlbInspection | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [name, setName] = useState('');
  const [scale, setScale] = useState<UnitScale>(1);
  const [percent, setPercent] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 마지막으로 시작한 검사의 번호. 큰 파일의 검사가 끝나기 전에 다른 파일을 고르거나 대화상자를 닫을 수 있다. 늦게
  // 끝난 검사는 자기가 마지막이 아니면 아무것도 바꾸지 않는다(앞 파일의 결과로 뒤 파일을 올리지 않는다).
  const inspectionRef = useRef(0);

  // 닫았다 다시 열면 앞사람의 파일이 남아 있지 않아야 한다 — 그대로 두면 "가져오기" 가 방금 고르지 않은 파일을
  // 올린다.
  const [syncedOpen, setSyncedOpen] = useState(false);
  if (open !== syncedOpen) {
    setSyncedOpen(open);
    if (!open) {
      setFile(null);
      setInspection(null);
      setInspecting(false);
      setName('');
      setScale(1);
      setPercent(null);
      setError(null);
    }
  }

  // 닫히면 하던 검사를 버린다. 렌더 중에는 ref 를 고치지 않으므로 커밋 직후(늦은 검사의 답이 끼어들기 전)에 올린다.
  useLayoutEffect(() => {
    if (!open) {
      inspectionRef.current += 1;
    }
  }, [open]);

  const choose = async (chosen: File | null | undefined) => {
    if (!chosen) {
      return;
    }
    const turn = ++inspectionRef.current;
    setError(null);
    setFile(chosen);
    setName(defaultModelName(chosen.name));
    setInspection(null);
    setInspecting(true);
    let result: GlbInspection | null = null;
    let failure: unknown = null;
    try {
      result = await inspectGlb(chosen, limits);
    } catch (caught) {
      failure = caught ?? new Error('inspectGlb failed');
    }
    if (turn !== inspectionRef.current) {
      return;
    }
    setInspecting(false);
    if (failure !== null) {
      setError(errorText(failure));
      return;
    }
    setInspection(result);
    // 치수가 수백 m 를 넘으면 mm 로 저장된 파일일 가능성이 높다. 값을 바꿔 두지는 않는다 — 추측으로 배율을 걸면
    // 정말 큰 모델이 조용히 작아진다.
    setScale(1);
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

  // 올리는 중의 중단 신호. 화면이 사라지면 끊는다.
  const uploadRef = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      uploadRef.current?.abort();
    },
    []
  );

  const onSubmit = async () => {
    if (!file || !inspection?.ok) {
      return;
    }
    const upload = new AbortController();
    uploadRef.current = upload;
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
        signal: upload.signal,
      });
      if (!upload.signal.aborted) {
        onImported?.(model, scale);
      }
    } catch (caught) {
      if (!upload.signal.aborted) {
        setError(errorText(caught));
      }
    } finally {
      if (uploadRef.current === upload) {
        uploadRef.current = null;
      }
      setPercent(null);
    }
  };

  return {
    inspection,
    inspecting,
    name,
    onNameChange: setName,
    scale,
    onScaleChange: setScale,
    percent,
    error,
    maxBytes: limits.modelMaxBytes,
    onFileChange: choose,
    onSubmit,
  };
}
