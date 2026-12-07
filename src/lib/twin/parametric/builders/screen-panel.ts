/**
 * 화면 패널 공용 모듈 — 디스플레이·비디오 월·키오스크·HMI 가 같은 방식으로
 * 베젤·하우징·화면을 그린다.
 *
 * `end-effector.ts`·`humanoid.ts` 와 같은 분업이다: 역할 빌더는 "어디에 얼마나 큰
 * 화면을 어떤 각도로" 만 말하고, 화면이 상자와 사각형(`MeshBuilder.screen`) 두
 * 가지로 기록되는 규약은 여기 한 곳에만 있다. 화면이 실제로 영상을 표시하는지는
 * 빌더가 모른다 — 뷰어가 `MeshData.screens` 를 보고 텍스처 평면을 얹는다.
 *
 * 좌표 규약: 화면 중심이 로컬 원점, 앞면이 로컬 +Z. `tilt` 는 양수일 때 윗변이
 * 뒤로 눕는다(화면이 위를 본다 — 노트북 뚜껑을 젖히는 방향). 조작반은 양수, 높이
 * 걸린 안내판은 음수를 쓴다.
 */
import type {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {MaterialKey, Vec3} from '@/lib/twin/parametric/types';

/** 화면 비율 옵션. 키에 `:` 를 못 쓰는 이유는 i18next 가 그것을 네임스페이스 구분자로 읽기 때문이다. */
export const ASPECT_OPTIONS = ['wide', 'standard', 'portrait', 'ultrawide'] as const;
export type AspectOption = (typeof ASPECT_OPTIONS)[number];

/** 높이/폭. */
const ASPECT_RATIO: Record<AspectOption, number> = {
  wide: 9 / 16,
  standard: 3 / 4,
  portrait: 16 / 9,
  ultrawide: 9 / 21,
};

export function aspectRatio(option: AspectOption): number {
  return ASPECT_RATIO[option];
}

export interface ScreenPanelOptions {
  /** 화면 중심(월드, meter). */
  center: Vec3;
  width: number;
  height: number;
  /** 젖힘(rad). 양수면 화면이 위를 본다. */
  tilt?: number;
  /** 좌우 회전(rad, +Y). 0 이면 앞면이 +Z 다. */
  yaw?: number;
  /** 베젤 폭(m). */
  bezel?: number;
  /** 베젤 뒤 하우징 두께(m). 0 이면 하우징을 그리지 않는다. */
  housingDepth?: number;
  bezelMaterial?: MaterialKey;
  housingMaterial?: MaterialKey;
  /** 베젤 아랫단의 전원 표시등과 명판. 기본은 켠다. */
  badge?: boolean;
}

/** 베젤 두께(m). 화면 상자(0.02)보다 두꺼워 화면이 베젤 안에 앉은 것으로 읽힌다. */
const BEZEL_DEPTH = 0.04;
const SCREEN_DEPTH = 0.02;

/**
 * 로컬(화면 중심 원점, 앞면 +Z) → 월드. `MeshBuilder` 의 회전 순서(Ry·Rx·Rz)와
 * 같은 식이라, 여기서 구한 자리에 같은 `panelRotation` 으로 파트를 놓으면 화면과
 * 정확히 같은 평면에 붙는다.
 */
export function panelPlace(options: ScreenPanelOptions, local: Vec3): Vec3 {
  const rx = -(options.tilt ?? 0);
  const ry = options.yaw ?? 0;
  const [x, y, z] = local;
  const y1 = y * Math.cos(rx) - z * Math.sin(rx);
  const z1 = y * Math.sin(rx) + z * Math.cos(rx);
  const x2 = x * Math.cos(ry) + z1 * Math.sin(ry);
  const z2 = -x * Math.sin(ry) + z1 * Math.cos(ry);
  return [options.center[0] + x2, options.center[1] + y1, options.center[2] + z2];
}

/** 패널 파트에 넘길 회전. `panelPlace` 와 짝이다. */
export function panelRotation(options: ScreenPanelOptions): {x: number; y: number} {
  return {x: -(options.tilt ?? 0), y: options.yaw ?? 0};
}

/**
 * 베젤 + 하우징 + 화면. 화면 앞면은 로컬 z = +0.01 (상자 두께의 절반), 베젤 앞면은
 * z = 0 — 화면이 베젤보다 1 cm 앞이라 비스듬히 봐도 유리가 프레임에 묻히지 않는다.
 *
 * 베젤과 하우징은 모서리를 깎아 빛이 테두리에 한 줄 맺히게 한다 — 날 선 상자 둘이면 화면이 종이 판으로 읽힌다.
 * 하우징 뒷면 위쪽에 통풍 슬릿을, 베젤 아랫단에 전원 표시등과 명판을 둔다. 실물 디스플레이에 늘 있는 것들이라
 * 뒤에서 봐도 앞에서 봐도 "켜지는 물건" 으로 읽힌다.
 */
export function screenPanel(mesh: MeshBuilder, options: ScreenPanelOptions): void {
  const {
    width,
    height,
    bezel = 0.03,
    housingDepth = 0.06,
    bezelMaterial = 'rubber',
    housingMaterial = 'frame',
    badge = true,
  } = options;
  const rotation = panelRotation(options);

  mesh.bevelBox(width + bezel * 2, height + bezel * 2, BEZEL_DEPTH, {
    at: panelPlace(options, [0, 0, -BEZEL_DEPTH / 2]),
    rotation,
    // 깎는 폭은 베젤 폭의 절반까지 — 넘으면 둥근 모서리가 화면 가장자리를 먹는다.
    bevel: Math.min(bezel * 0.5, 0.012),
    material: bezelMaterial,
  });
  if (housingDepth > 0) {
    const housingW = width * 0.92;
    const housingH = height * 0.92;
    mesh.bevelBox(housingW, housingH, housingDepth, {
      at: panelPlace(options, [0, 0, -BEZEL_DEPTH - housingDepth / 2]),
      rotation,
      bevel: Math.min(housingDepth * 0.4, 0.03),
      material: housingMaterial,
    });
    // 통풍 슬릿 — 뒷면 위쪽에 가로 세 줄. 뒷면에서 1 mm 띄워 같은 평면에 겹치지 않게 한다.
    const backZ = -BEZEL_DEPTH - housingDepth - 0.001;
    const slitW = Math.min(housingW * 0.55, 1.2);
    for (let i = 0; i < 3; i++) {
      const y = housingH / 2 - Math.min(0.08, housingH * 0.12) - i * 0.022;
      mesh.box(slitW, 0.008, 0.002, {
        at: panelPlace(options, [0, y, backZ]),
        rotation,
        material: 'rubber',
      });
    }
  }
  if (badge) {
    // 전원 표시등(오른쪽 아래)과 명판(가운데 아래). 베젤 앞면에서 살짝 튀어나온다.
    const y = -height / 2 - bezel / 2;
    mesh.box(Math.min(0.01, bezel * 0.4), Math.min(0.005, bezel * 0.25), 0.003, {
      at: panelPlace(options, [width / 2 - 0.03, y, 0.0015]),
      rotation,
      material: 'led',
    });
    mesh.box(Math.min(0.08, width * 0.12), Math.min(0.01, bezel * 0.4), 0.002, {
      at: panelPlace(options, [0, y, 0.001]),
      rotation,
      material: 'metal',
    });
  }
  mesh.screen(width, height, {
    at: panelPlace(options, [0, 0, 0]),
    rotation,
    depth: SCREEN_DEPTH,
  });
}

/** 하우징 뒷면의 로컬 z. 마운트 부재가 여기에 붙는다. */
export function panelBackZ(options: ScreenPanelOptions): number {
  return -BEZEL_DEPTH - (options.housingDepth ?? 0.06);
}
