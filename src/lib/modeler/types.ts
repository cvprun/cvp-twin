/**
 * 3D 모델러 도메인 타입.
 *
 * 이 레이어는 특정 렌더러(three)·스토어·UI 에 의존하지 않는 **순수 데이터 모델**이다.
 * `apps/modeler` 앱과, 추후 `app.cvp.run/docs/plans/factory-3d-twin-editor.md` 의 디지털 트윈
 * 에디터가 **동일한 씬 그래프 스키마**를 공유하도록 single source of truth 역할을 한다.
 *
 * 확장 지점:
 * - 새 프리미티브: {@link PrimitiveKind} 추가 + `primitives.ts` 의 레지스트리 항목.
 * - 트윈 바인딩: {@link SceneNode.binding} 에 ISA-95/Station 식별자를 채운다(현재는 미사용 슬롯).
 */

/** 월드 좌표 벡터. 단위는 meter(문서 단위계 기준). */
export type Vec3 = readonly [number, number, number];

/**
 * 프리미티브 종류. 공장 셸 저작(바닥=plane, 벽/기둥=box)과 일반 모델링을 모두 커버한다.
 * 새 종류는 여기에 추가하고 `primitives.ts` 레지스트리에 빌더를 등록하면 전 계층이 자동 반영된다.
 */
export type PrimitiveKind = 'box' | 'plane' | 'cylinder' | 'sphere' | 'cone';

/** 변형 짐벌 모드. */
export type TransformMode = 'translate' | 'rotate' | 'scale';

/**
 * 프리미티브별 치수 파라미터. 종류마다 일부 키만 사용한다(미사용 키는 무시).
 * - box/plane: width(x), height(y), depth(z)
 * - cylinder/cone: radius, height, radialSegments
 * - sphere: radius, widthSegments
 */
export interface PrimitiveParams {
  width?: number;
  height?: number;
  depth?: number;
  radius?: number;
  radialSegments?: number;
  widthSegments?: number;
}

/**
 * 추후 디지털 트윈 바인딩 슬롯. 모델러 앱에서는 비어 있으며,
 * 트윈 에디터가 3D 노드 ↔ 설비/Station 을 양방향 매핑할 때 채운다.
 * (참고: factory-3d-twin-editor.md Phase 3)
 */
export interface NodeBinding {
  /** ISA-95 설비 계층 노드 ID 또는 factory-state-visualization 의 Station ID. */
  entityId?: string;
  /** 바인딩 종류(설비/센서/존 등). 트윈 에디터에서 enum 으로 확정 예정. */
  entityKind?: string;
}

/** 씬 그래프의 단일 노드(현재는 평탄 구조; 추후 parentId 로 계층 확장 가능). */
export interface SceneNode {
  id: string;
  name: string;
  kind: PrimitiveKind;
  /** 위치(meter). */
  position: Vec3;
  /** 회전(오일러, degree). 저장·UI 는 degree, 렌더 시 radian 으로 변환한다. */
  rotation: Vec3;
  /** 스케일(배율). */
  scale: Vec3;
  /** 표면 색(#rrggbb). */
  color: string;
  /** 치수 파라미터. */
  params: PrimitiveParams;
  /** 뷰포트 표시 여부. */
  visible: boolean;
  /** 선택·변형 잠금. */
  locked: boolean;
  /** 추후 트윈 바인딩(현재 미사용). */
  binding?: NodeBinding;
}

/** 노드 변형(position/rotation/scale)만 추린 부분 타입. */
export interface NodeTransform {
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
}

/** 직렬화 문서 포맷. 프론트엔드 전용 영속화(JSON 내보내기/가져오기)의 스키마. */
export interface ModelerDocument {
  /** 스키마 버전. 마이그레이션 분기용. */
  version: 1;
  /** 단위계. 현재 meter 고정. */
  units: 'meter';
  nodes: SceneNode[];
}
