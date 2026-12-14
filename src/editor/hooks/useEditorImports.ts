import {useState} from 'react';

import {
  useFloorplanImport,
  type TwinFloorplanImportState,
} from '@/editor/hooks/useFloorplanImport';
import {useModelImport, type TwinModelImportState} from '@/editor/hooks/useModelImport';
import type {TwinNode} from '@/lib/twin/document';
import type {TwinModel} from '@/types/twin';

export interface EditorImportsOptions {
  /**
   * 편집기 바깥에서 받은 파일(놓은 GLB · DXF). 새 파일을 받으면 맞는 가져오기를 그 파일로 연다. 같은 파일 객체를
   * 다시 넘겨도 다시 열지 않는다.
   */
  importFile?: File | null;
  /** 쓸 수 없는 씬이면 받은 파일을 무시한다. */
  canAuthor: boolean;
  /** host 에 모델 묶음이 없으면 GLB 를 무시한다. */
  modelsEnabled: boolean;
  /** 모델을 올렸다. 부른 뒤 대화상자를 닫는다. */
  onModelImported?: (model: TwinModel, scale: number) => void;
  /** 평면도를 노드로 옮겼다. 부른 뒤 대화상자를 닫는다. */
  onFloorplanImported?: (nodes: TwinNode[]) => void;
}

/** 가져오기 대화상자 하나에 펼쳐 넘길 값. 가져오기 흐름에 열림을 더한 것이다. */
interface WithOpen {
  open: boolean;
  /** 닫으면 바깥에서 받은 파일도 놓는다(다시 열면 고르기부터다). */
  onOpenChange: (open: boolean) => void;
}

export interface EditorImports {
  /** `<ModelImportDialog {...imports.model} />`. */
  model: TwinModelImportState & WithOpen;
  /** `<FloorplanImportDialog {...imports.floorplan} />`. */
  floorplan: TwinFloorplanImportState & WithOpen;
}

/**
 * 편집기의 가져오기 대화상자 둘(GLB 모델 · DXF 평면도). 열림과 바깥에서 받은 파일을 맞는 대화상자로 보내는 일을 맡고,
 * 흐름은 `useModelImport` · `useFloorplanImport` 다. 가져오기가 끝나면 알리고 닫는다.
 */
export function useEditorImports({
  importFile = null,
  canAuthor,
  modelsEnabled,
  onModelImported,
  onFloorplanImported,
}: EditorImportsOptions): EditorImports {
  const [modelOpen, setModelOpen] = useState(false);
  const [floorplanOpen, setFloorplanOpen] = useState(false);
  const [modelSeed, setModelSeed] = useState<File | null>(null);
  const [floorplanSeed, setFloorplanSeed] = useState<File | null>(null);
  // 새 파일이면 맞는 가져오기 대화상자를 그 파일로 연다(렌더 중에 한 번).
  const [takenFile, setTakenFile] = useState<File | null>(null);
  if (importFile !== takenFile) {
    setTakenFile(importFile);
    if (importFile && canAuthor) {
      if (/\.glb$/i.test(importFile.name) && modelsEnabled) {
        setModelSeed(importFile);
        setModelOpen(true);
      } else if (/\.dxf$/i.test(importFile.name)) {
        setFloorplanSeed(importFile);
        setFloorplanOpen(true);
      }
    }
  }

  const onModelOpenChange = (open: boolean) => {
    setModelOpen(open);
    if (!open) {
      setModelSeed(null);
    }
  };
  const onFloorplanOpenChange = (open: boolean) => {
    setFloorplanOpen(open);
    if (!open) {
      setFloorplanSeed(null);
    }
  };
  const model = useModelImport({
    open: modelOpen,
    file: modelSeed,
    onImported: (imported, scale) => {
      onModelImported?.(imported, scale);
      onModelOpenChange(false);
    },
  });
  const floorplan = useFloorplanImport({
    open: floorplanOpen,
    file: floorplanSeed,
    onImport: nodes => {
      onFloorplanImported?.(nodes);
      onFloorplanOpenChange(false);
    },
  });

  return {
    model: {...model, open: modelOpen, onOpenChange: onModelOpenChange},
    floorplan: {...floorplan, open: floorplanOpen, onOpenChange: onFloorplanOpenChange},
  };
}
