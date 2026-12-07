/**
 * DXF 도메인 타입.
 *
 * 이 계층은 **평면도만 안다.** 3D 도 트윈도 모른다 — 도면에서 선과 호를 꺼내는
 * 것까지가 여기의 몫이고, 그것을 벽으로 읽는 일은 `lib/twin/floorplan/` 이 한다.
 * 나눈 이유는 파서가 도면 형식의 문제(그룹 코드·블록 전개·단위)만 다루게 하려는
 * 것이다. 둘을 섞으면 "이 도면에서 벽이 안 나온다" 가 파서 버그인지 해석 규칙
 * 문제인지 갈리지 않는다.
 */

/** 도면 좌표(원 단위). 미터 환산은 소비자가 `unitScale` 을 곱해서 한다. */
export type DxfPoint = readonly [number, number];

/**
 * 우리가 읽는 엔티티. 평면도의 벽·문·창·기둥이 이 넷으로 표현된다.
 *
 * 나머지(TEXT·HATCH·DIMENSION·SPLINE…)는 세어서 버린다. 도면 한 장에는 치수선과
 * 실내 표기가 엔티티 수의 절반을 넘기도 하는데, 그것들을 벽으로 읽으면 방 안에
 * 칸막이가 수십 장 선다.
 */
export type DxfEntity =
  | {type: 'line'; layer: string; a: DxfPoint; b: DxfPoint; block?: string}
  | {
      type: 'polyline';
      layer: string;
      points: DxfPoint[];
      closed: boolean;
      block?: string;
    }
  | {
      type: 'arc';
      layer: string;
      center: DxfPoint;
      radius: number;
      startDeg: number;
      endDeg: number;
      block?: string;
    }
  | {type: 'circle'; layer: string; center: DxfPoint; radius: number; block?: string};

export interface DxfLayer {
  name: string;
  /** AutoCAD 색 번호. 음수는 꺼진 레이어다. */
  color: number;
  /** 얼어 있는(frozen) 레이어. 도면에서 숨겨 둔 것이라 벽으로 읽지 않는다. */
  frozen: boolean;
}

export interface DxfDocument {
  /**
   * `$INSUNITS` 를 meter 배율로 환산한 값. **0(unitless)이면 null** —
   * 추측하지 않고 화면이 사람에게 묻는다. 도면 하나가 통째로 1000배 틀리는 것을
   * 조용히 넘길 수는 없다.
   */
  unitScale: number | null;
  layers: DxfLayer[];
  /** `INSERT` 는 블록 엔티티로 전개되어 여기 들어온다(`block` 에 이름을 남긴다). */
  entities: DxfEntity[];
  extents: {min: DxfPoint; max: DxfPoint} | null;
  /** 무시한 엔티티 타입별 개수. 화면이 "무엇을 못 읽었는지" 말할 수 있어야 한다. */
  skipped: Record<string, number>;
}

/** 파싱을 이어 갈 수 없는 상황. 화면이 `dxf.error.*` 로 옮긴다. */
export class DxfParseError extends Error {
  constructor(readonly reason: 'binary' | 'malformed' | 'empty') {
    super(`DXF parse failed: ${reason}`);
    this.name = 'DxfParseError';
  }
}
