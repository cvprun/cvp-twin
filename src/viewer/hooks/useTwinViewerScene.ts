import {useMemo} from 'react';

import {useFormatDateTime, useWritable} from '@/host/hooks';
import type {DateTimeValue} from '@/lib/datetime';
import {parseTwinDocument, type TwinNode} from '@/lib/twin/document';
import {useScenePhase, type ScenePhase} from '@/scene/useScenePhase';
import type {TwinBinding} from '@/types/twin';

export interface TwinViewerScene extends ScenePhase {
  /** 받은 씬의 노드. 씬이 없으면 빈 목록이다. */
  nodes: readonly TwinNode[];
  /** 받은 씬의 바인딩. 씬이 없으면 빈 목록이다. */
  bindings: readonly TwinBinding[];
  /** 기록 · 각본 · 값 쓰기 · 편집은 쓸 수 있을 때만이다. 쓸 수 없으면 값 패널을 보기만 한다. */
  canAuthor: boolean;
  /** 값 패널 · 상태 덮개가 받은 시각을 적는 형식(host 의 시간대 · 언어, D8). */
  formatTime: (value: DateTimeValue) => string;
  /** `<time>` 의 `dateTime` · `title` 에 넣을 ISO 문자열(host 의 것). */
  toISOString: (value: DateTimeValue) => string;
}

const NO_BINDINGS: readonly TwinBinding[] = [];

/** 뷰어가 그릴 씬 하나 — 받기 단계 · 노드 · 바인딩 · 쓰기 권한과 host 의 시각 형식. */
export function useTwinViewerScene(sceneId: string): TwinViewerScene {
  const phase = useScenePhase(sceneId);
  const {scene} = phase;
  const canAuthor = useWritable(sceneId);
  const {formatTime, toISOString} = useFormatDateTime();
  const nodes = useMemo(
    () => (scene ? parseTwinDocument(scene.document) : []),
    [scene]
  );
  const bindings = scene?.bindings ?? NO_BINDINGS;
  return {...phase, nodes, bindings, canAuthor, formatTime, toISOString};
}
