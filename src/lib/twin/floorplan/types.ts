import type {DxfPoint} from '@/lib/dxf';

/**
 * 레이어가 도면에서 맡은 역할.
 *
 * 도면마다 레이어 이름이 제각각이라(`A-WALL`·`WALL`·`벽`·`0`) 이름만으로는
 * 확정할 수 없다. 그래서 추정한 값을 화면이 보여 주고 사람이 고친다 — 추정만
 * 믿으면 조용히 빈 결과가 나오고, 수동만 두면 매번 열 줄을 고르게 된다.
 */
export type LayerRole = 'wall' | 'door' | 'window' | 'column' | 'outline' | 'ignore';

export type LayerRoles = Record<string, LayerRole>;

/** 벽 후보 선분 하나(meter). 이중선 페어링 전의 원재료다. */
export interface Segment {
  a: DxfPoint;
  b: DxfPoint;
  layer: string;
}

/** 개구부 하나. 배정 전에는 도면 위의 점과 폭일 뿐이다. */
export interface Opening {
  kind: 'door' | 'window';
  center: DxfPoint;
  width: number;
}

/** 해석이 끝난 벽 한 구간(meter). 그대로 `interior-wall` 노드가 된다. */
export interface Wall {
  a: DxfPoint;
  b: DxfPoint;
  thickness: number;
  /** 배정된 개구부. 벽 하나에 하나뿐이라 둘 이상이면 벽을 나눈다. */
  opening?: {kind: 'door' | 'window'; offset: number; width: number};
}

/** 기둥 하나(meter). `structural-column` 노드가 된다. */
export interface Column {
  center: DxfPoint;
  profile: 'round' | 'square';
  size: number;
}

/** 바닥 슬래브(meter). `floor-slab` 노드가 된다. */
export interface Slab {
  center: DxfPoint;
  length: number;
  width: number;
}

/** 도면 한 장을 해석한 결과. 미리보기와 노드 변환이 같은 것을 본다. */
export interface Floorplan {
  walls: Wall[];
  columns: Column[];
  slab: Slab | null;
  /** 가까운 벽을 못 찾은 개구부. 미리보기가 빨간 점으로 표시한다. */
  unassigned: Opening[];
}
