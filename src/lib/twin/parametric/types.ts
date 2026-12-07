/**
 * 파라메트릭 에셋 도메인 타입.
 *
 * 이 계층은 **three 를 모른다.** 빌더는 정점 배열만 만들고, three 로 옮기는 일은
 * 3D 번들 안의 얇은 어댑터(`toBufferGeometry`)가 한다. 그래서 빌더 전부가
 * 렌더러 없이 단위 테스트되고, 무거운 3D 청크가 카탈로그 화면까지 끌려오지 않는다.
 */
import type {TwinAssetCategory} from '@/types/twin';

/** 월드 좌표(meter). */
export type Vec3 = readonly [number, number, number];

/**
 * 파트별 재질 키. 색을 빌더가 직접 들고 있지 않은 이유는, 같은 컨베이어라도
 * 테마(라이트/다크)와 상태(정상/알람)에 따라 칠이 달라져야 하기 때문이다.
 * 빌더는 "여기는 벨트, 저기는 프레임"만 말하고 칠은 뷰어가 정한다.
 */
export type MaterialKey =
  | 'frame'
  | 'belt'
  | 'metal'
  | 'accent'
  | 'floor'
  | 'warning'
  | 'glass'
  | 'rubber'
  | 'skin'
  | 'cloth'
  | 'screen'
  // 천장 등기구. `screen` 과 갈라 두는 이유는 상태색(`setEmissive`)이 화면은 덮어도
  // 켜진 등은 덮으면 안 되기 때문이다.
  | 'lamp'
  // 저폴리 수목. 설비 팔레트(슬레이트)로 나무를 칠하면 배경이 회색 덩어리가 된다.
  | 'foliage'
  // 도로 차선·바닥 표시의 흰 도료.
  | 'paint'
  // 짙은 구조강 · 가공한 강철(베이스 · 받침대 · 기계 몸체의 아랫단). `frame` 보다 무거운 덩어리다.
  | 'steel'
  // 연마한 크롬 · 스테인리스(실린더 로드 · 축 · 가이드 레일). `metal` 보다 매끈해 빛을 한 줄로 맺는다.
  | 'chrome'
  // 밝은 회색으로 칠한 판금 외함(RAL 7035 꼴 — 제어반 · 공작기계 · 협동로봇 몸체).
  | 'housing'
  // 안전 주황(랙 빔 · 크레인 거더 · 산업용 로봇 팔). `warning`(노랑 · 위험 표시)과 가른다.
  | 'safety'
  // 신호 적색(비상 정지 · 소화 설비 · 적색등).
  | 'signal'
  // 목재(팔레트 · 나무 상자).
  | 'wood'
  // 콘크리트(기초 · 볼라드 · 블록).
  | 'concrete'
  // 켜진 표시등(초록 LED). `lamp` 처럼 스스로 빛나고 상태색이 덮지 않는다.
  | 'led';

/**
 * 영상이 얹히는 화면 사각형.
 *
 * 파라메트릭 메시에는 UV 가 없어 텍스처를 상자 면에 직접 입힐 수 없다. 그래서
 * "어디가 화면인가"를 정점이 아니라 사각형 하나로 따로 전하고, 뷰어가 그 자리에
 * 동영상 텍스처 평면을 얹는다. 기저 벡터를 그대로 싣는 이유는 오일러 각을 넘기면
 * 빌더(Ry·Rx·Rz)와 three(XYZ) 의 회전 순서가 달라 기울인 화면이 어긋나기 때문이다.
 */
export interface ScreenRect {
  /** 앞면 중심(meter). 화면 상자 표면에서 약간 앞이다 — 평면이 상자와 z-fight 하지 않게. */
  center: Vec3;
  /** 폭 방향 단위 벡터. */
  right: Vec3;
  /** 높이 방향 단위 벡터. 앞면 법선은 `right × up` 이다. */
  up: Vec3;
  width: number;
  height: number;
}

/**
 * 천창·채광창이 흘리는 빛줄기 한 가닥. 위치·크기만 싣고 **방향은 태양이 정한다** —
 * 하늘돔의 태양 고도·방위가 바뀌면 같은 천창에서 다른 각도로 빛이 든다.
 */
export interface LightShaft {
  /** 천창 중심(노드 로컬, meter). */
  center: Vec3;
  width: number;
  length: number;
}

/**
 * 빌더가 **씬 전체에 거는 효과**. 하늘·지면·안개·그림자처럼 정점으로 표현할 수 없는
 * 것들이다.
 *
 * 이 계층은 three 를 모른다는 규약을 지키려고 값만 싣고, 해석은 뷰어
 * (`lib/twin/environment/stage.ts`)가 한다. `MeshData.screens` 가 "어디가 화면인가"를
 * 정점 밖으로 전한 것과 같은 자리다.
 */
export interface EnvironmentSpec {
  /**
   * true 면 이 노드의 메시는 **에디터 전용 기즈모**다(태양 방향 화살표 같은 것).
   * 뷰어(`readOnly`)와 몰입 화면에서는 숨긴다 — 현장에 표시될 물건이 아니다.
   */
  gizmo?: boolean;
  /** 하늘·태양·안개·노출. 씬에 하나만 선다. */
  sky?: {
    preset: SkyPreset;
    /** 태양 고도(deg, 0 = 지평선). `studio` 는 무시한다. */
    sunElevation: number;
    /** 태양 방위(deg, 0 = +Z 에서 시계 방향). */
    sunAzimuth: number;
    /** 0..1. 하늘 탁도와 안개 밀도에 함께 쓴다. */
    haze: number;
    /** 톤매핑 노출. */
    exposure: number;
    /** 태양이 그림자를 드리우는가. VR 설정이 이 값을 한 번 더 깎는다. */
    shadows: boolean;
  };
  /** 지평선까지 덮는 바닥. */
  ground?: {
    surface: GroundSurface;
    /** 한 변(meter). */
    size: number;
    /** 무늬 한 칸(meter). */
    tileSize: number;
    /** 노랑 통로선. */
    walkways: boolean;
    tint: GroundTint;
  };
  /**
   * 실내 셸(공장동·캐노피)이 낸다. 지붕이 태양을 가리면 안이 검어지므로 반구광을
   * 이만큼 올린다. 실광원을 늘리지 않는 이유는 VR 이 포인트 라이트 수십 개를
   * 감당하지 못해서다.
   */
  interior?: {ambient: number; shafts?: readonly LightShaft[]};
  /** 원경 링. 안개 far 계산과 맞춤 경계 판단에 쓴다. */
  backdrop?: {radius: number};
  /** 부유 먼지. 카메라 주변에서만 떠돈다. */
  particles?: {
    count: number;
    radius: number;
    height: number;
    size: number;
    speed: number;
  };
}

/** 하늘 프리셋. 표는 `lib/twin/environment/presets.ts` 가 갖는다. */
export type SkyPreset = 'clear' | 'overcast' | 'sunset' | 'night' | 'studio';

/** 바닥 표면. 무늬는 `lib/twin/environment/ground-texture.ts` 가 그린다. */
export type GroundSurface =
  'epoxy' | 'concrete' | 'asphalt' | 'gravel' | 'grass' | 'tile';

/** 바닥 색조 보정. 같은 콘크리트도 조명에 따라 따뜻하거나 차갑게 읽힌다. */
export type GroundTint = 'neutral' | 'warm' | 'cool';

/** 한 재질로 그릴 정점 구간. `start`·`count` 는 정점 개수 단위다. */
export interface MeshGroup {
  start: number;
  count: number;
  material: MaterialKey;
}

/**
 * 빌더의 산출물. 인덱스를 두지 않는다 — 산업 설비는 대부분 평면 셰이딩이라
 * 면마다 법선이 갈리고, 그러면 인덱스를 써도 정점을 공유할 수 없어 이득이 없다.
 * 원통처럼 부드러워야 하는 면은 빌더가 정점마다 방사 법선을 직접 넣는다.
 */
/**
 * 빌더가 밖에 알리는 기준점. 로봇의 TCP 처럼 "메시의 어디가 작업점인가" 를
 * 정점이 아니라 점·방향 하나로 전한다. 궤적선·검증이 이 값을 읽는다.
 */
export interface MeshAnchor {
  at: Vec3;
  /** 작업점이 향하는 단위 방향. */
  forward: Vec3;
}

export interface MeshData {
  positions: Float32Array;
  normals: Float32Array;
  groups: MeshGroup[];
  /** 기준점(`tcp` 등). 없으면(대부분의 설비) 생략된다. */
  anchors?: Readonly<Record<string, MeshAnchor>>;
  /** 동영상을 표시할 수 있는 화면. 없으면(대부분의 설비) 생략된다. */
  screens?: readonly ScreenRect[];
  /** 씬 전체에 거는 효과. 환경 빌더와 실내 셸만 낸다. */
  environment?: EnvironmentSpec;
}

/** 축 정렬 경계 상자(meter). 에디터가 배치 전에 발자국을 알아야 스냅이 된다. */
export interface MeshBounds {
  w: number;
  h: number;
  d: number;
  /** 최소 모서리. 바닥 정렬(y=0 에 앉히기)에 쓴다. */
  min: Vec3;
}

/** 파라미터 한 칸의 정의. 속성 패널의 편집 폼이 이 값으로 생성된다. */
export type ParamDef =
  | {
      kind: 'number';
      labelKey: string;
      default: number;
      min: number;
      max: number;
      step: number;
      /** 표시 단위. 'm' 은 미터, 'deg' 는 도. */
      unit?: 'm' | 'deg';
    }
  | {kind: 'integer'; labelKey: string; default: number; min: number; max: number}
  | {kind: 'boolean'; labelKey: string; default: boolean}
  | {kind: 'enum'; labelKey: string; default: string; options: readonly string[]};

/** 빌더가 실제로 받는 값. 폼이 만들어 내는 평면 맵이다. */
export type ParamValues = Record<string, number | boolean | string>;

/**
 * 뷰어가 이 에셋에서 움직일 수 있는 채널.
 *
 * - `beltScroll` — 표면이 흐른다(컨베이어 벨트·롤러). 값은 m/s.
 * - `spin`       — 축 회전(팬·롤러·스핀들). 값은 rpm.
 * - `travel`     — 경로를 따라 이동(AGV·크레인 트롤리). 값은 0..1 진행도.
 * - `lift`       — 상하 이동(리프트·프레스 램). 값은 0..1 행정.
 * - `joint`      — 관절 각도(로봇 팔). 값은 도.
 */
export type AnimChannelKind = 'beltScroll' | 'spin' | 'travel' | 'lift' | 'joint';

export interface AnimChannel {
  /** 바인딩 slot 이름과 맞춘다. 뷰어는 이 이름으로 값을 찾는다. */
  name: string;
  kind: AnimChannelKind;
  /**
   * 값을 접는 단위(`joint` 는 도, `lift` 는 행정). 생략하면 드라이버의 기본값
   * (관절 0.5°)이다. 실 로봇 궤적을 그대로 보여야 하는 빌더만 촘촘하게 둔다 —
   * 전역값을 낮추면 다른 로봇 씬의 재생성 빈도가 그만큼 뛴다.
   */
  quantum?: number;
}

/** 파라메트릭 에셋 하나의 정의. 레지스트리 항목이 곧 카탈로그 행이 된다. */
export interface ParametricBuilder {
  /** `twin_assets.builder_id` 이자 slug. 배포 후 바꾸면 배치된 노드가 전부 빌더를 찾지 못한다. */
  id: string;
  /** i18n 키 일부(`parametric.${nameKey}`). */
  nameKey: string;
  category: TwinAssetCategory;
  tags: readonly string[];
  params: Readonly<Record<string, ParamDef>>;
  /** 뷰어가 값을 걸 수 있는 채널. 없으면 정적 설비다. */
  anim?: readonly AnimChannel[];
  /**
   * 옛 문서의 파라미터를 현재 정의로 옮긴다. `resolveParams` 가 clamp 와 미정의
   * 키 제거보다 먼저 호출한다. 파라미터를 개명하면 옛 키가 조용히 버려지므로,
   * 씬 문서에 이미 배포된 키를 바꿀 때는 여기서 이관해야 한다.
   */
  migrateParams?: (raw: Readonly<ParamValues>) => ParamValues;
  build: (params: ParamValues) => MeshData;
}
