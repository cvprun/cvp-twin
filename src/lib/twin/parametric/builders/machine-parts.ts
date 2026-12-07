/**
 * 생산 기계(공작기계 · 사출기 · 프레스 · 오븐 · 제어반) 빌더가 함께 쓰는 2차 디테일.
 *
 * 경광등 · 레벨링 발 · 비상정지 · 루버처럼 기계 크기와 무관한 **규격품**이 대부분이라, 빌더마다 치수를 다시
 * 정하면 같은 부품이 설비마다 다른 크기로 보인다. 여기 모아 한 벌로 맞춘다.
 */
import type {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {MaterialKey, Vec3} from '@/lib/twin/parametric/types';

/**
 * 판금 면 위의 국소 좌표계. `u` 는 밖에서 면을 볼 때 오른쪽, `v` 는 위, `w` 는 면에서 바깥쪽이다.
 *
 * 상자를 `rotation: {y: yaw}` 로 두면 로컬 +Z 가 `(sin yaw, 0, cos yaw)` 를 보므로, 면마다 yaw 하나로 부품을
 * 붙일 수 있다 — +Z 면은 0, +X 면은 π/2, −Z 면은 π, −X 면은 −π/2. 조작반처럼 비스듬한 면도 같은 식으로 다룬다.
 */
export interface Face {
  at(u: number, v: number, w: number): Vec3;
  yaw: number;
}

export function face(origin: Vec3, yaw: number): Face {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  return {
    yaw,
    at: (u, v, w) => [
      origin[0] + c * u + s * w,
      origin[1] + v,
      origin[2] - s * u + c * w,
    ],
  };
}

/** 면 위의 얇은 판(명판 · 화면 · 루버 날개). `w` 는 판의 **뒷면** 위치라, 0 이면 면에 붙는다. */
export function plate(
  mesh: MeshBuilder,
  f: Face,
  u: number,
  v: number,
  width: number,
  height: number,
  thickness: number,
  material: MaterialKey,
  w = 0
): void {
  mesh.box(width, height, thickness, {
    at: f.at(u, v, w + thickness / 2),
    rotation: {y: f.yaw},
    material,
  });
}

/** 면에서 튀어나온 둥근 버튼 · 표시등. */
export function button(
  mesh: MeshBuilder,
  f: Face,
  u: number,
  v: number,
  radius: number,
  material: MaterialKey,
  w = 0
): void {
  mesh.cylinder(radius, radius, 0.016, {
    at: f.at(u, v, w + 0.008),
    rotation: {y: f.yaw, x: Math.PI / 2},
    segments: 8,
    material,
  });
}

/**
 * 비상정지 — 노란 받침판 위의 빨간 버섯 머리. 받침판이 없으면 멀리서 빨간 점 하나로 보여 표시등과 구별되지
 * 않는다. 크기는 규격품이라 고정이다.
 */
export function emergencyStop(
  mesh: MeshBuilder,
  f: Face,
  u: number,
  v: number,
  w = 0
): void {
  plate(mesh, f, u, v, 0.07, 0.07, 0.006, 'warning', w);
  mesh.lathe(
    [
      [0.016, 0],
      [0.016, 0.018],
      [0.03, 0.022],
      [0.03, 0.032],
      [0, 0.038],
    ],
    {
      at: f.at(u, v, w + 0.006),
      rotation: {y: f.yaw, x: Math.PI / 2},
      segments: 8,
      material: 'signal',
    }
  );
}

/**
 * 경광등 탑(초록 · 노랑 · 빨강). `y` 는 달리는 면의 높이이고 높이를 돌려준다. 기본 크기의 높이는 0.209 m 에
 * `pole`(기둥을 더 세우는 길이)을 더한 값이다.
 * 아래에서 위로 초록 → 노랑 → 빨강인 것이 IEC 60073 의 관례라 순서를 바꾸지 않는다.
 */
export function stackLight(
  mesh: MeshBuilder,
  x: number,
  y: number,
  z: number,
  scale = 1,
  pole = 0
): number {
  const k = scale;
  mesh.cylinder(0.034 * k, 0.04 * k, 0.018 * k, {
    at: [x, y + 0.009 * k, z],
    segments: 8,
    material: 'steel',
  });
  mesh.cylinder(0.011 * k, 0.011 * k, 0.05 * k + pole, {
    at: [x, y + 0.043 * k + pole / 2, z],
    segments: 6,
    caps: false,
    material: 'chrome',
  });
  const layers = ['led', 'warning', 'signal'] as const;
  const layerH = 0.042 * k;
  let top = y + 0.068 * k + pole;
  for (const lamp of layers) {
    // 단마다 아래쪽을 살짝 좁힌다 — 같은 원통을 쌓으면 세 등이 한 통으로 읽힌다.
    mesh.cylinder(0.034 * k, 0.03 * k, layerH, {
      at: [x, top + layerH / 2, z],
      segments: 10,
      caps: false,
      material: lamp,
    });
    top += layerH;
  }
  mesh.lathe(
    [
      [0.036 * k, 0],
      [0.03 * k, 0.012 * k],
      [0, 0.015 * k],
    ],
    {at: [x, top, z], segments: 10, material: 'steel'}
  );
  return top + 0.015 * k - y;
}

/**
 * 레벨링 발 — 위가 좁은 육각 패드. 기계 바닥이 이 발 위에 떠 있다는 것이 보여야 무거운 설비로 읽힌다.
 * `height` 는 바닥에서 기계 밑면까지다.
 */
export function levelingFoot(
  mesh: MeshBuilder,
  x: number,
  z: number,
  height: number,
  radius = 0.045
): void {
  // 나사봉 · 너트까지 그리면 발 넷이 기계 본체만큼 정점을 먹는데, 이 거리에서는 보이지 않는다.
  mesh.cylinder(radius * 0.8, radius, height, {
    at: [x, height / 2, z],
    segments: 6,
    material: 'steel',
  });
}

/**
 * 통풍 루버 — 검은 바탕 위에 기울어진 날개 여러 장. 날개 수는 높이에서 정한다(고정하면 작은 기계에서 날개가
 * 바늘처럼 가늘어진다).
 */
export function louvre(
  mesh: MeshBuilder,
  f: Face,
  u: number,
  v: number,
  width: number,
  height: number,
  material: MaterialKey = 'steel'
): void {
  plate(mesh, f, u, v, width, height, 0.004, 'rubber');
  const count = Math.max(2, Math.min(6, Math.floor(height / 0.045)));
  const pitch = height / count;
  for (let i = 0; i < count; i++) {
    mesh.box(width, pitch * 0.6, 0.004, {
      at: f.at(u, v - height / 2 + pitch * (i + 0.5), 0.01),
      rotation: {y: f.yaw, x: -0.6},
      material,
    });
  }
}

/** 손잡이 — 두 받침 위의 크롬 봉. `vertical` 이면 세로로 선다. */
export function pullHandle(
  mesh: MeshBuilder,
  f: Face,
  u: number,
  v: number,
  length: number,
  vertical = true,
  w = 0
): void {
  const reach = 0.045;
  const [du, dv] = vertical ? [0, length / 2] : [length / 2, 0];
  for (const s of [-1, 1]) {
    mesh.box(0.022, 0.022, reach, {
      at: f.at(u + s * du * 0.85, v + s * dv * 0.85, w + reach / 2),
      rotation: {y: f.yaw},
      material: 'steel',
    });
  }
  mesh.cylinderBetween(
    f.at(u - du, v - dv, w + reach),
    f.at(u + du, v + dv, w + reach),
    0.012,
    {segments: 6, caps: false, material: 'chrome'}
  );
}
