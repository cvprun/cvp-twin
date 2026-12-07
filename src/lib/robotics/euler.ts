/**
 * 오일러 각(고정축 XYZ, 도) ↔ 회전 행렬.
 *
 * 데이터셋과 Rainbow 컨트롤러의 TCP 자세 `rx, ry, rz` 는 **고정축 XYZ(RPY)** 다 —
 * R = Rz(rz) · Ry(ry) · Rx(rx). 분석(2026-10-12)에서 교시점 2,964쌍으로 확인한 규약이다.
 * 다른 순서(ZYX 내재 등)는 같은 세 수로 전혀 다른 자세를 낸다.
 *
 * 이 파일은 `cli/src/robotics/euler.ts` 와 글자 그대로 같다. import 를 두지 않는다.
 */

type Mat3 = [number, number, number, number, number, number, number, number, number];
type Vec3 = [number, number, number];

const DEG = Math.PI / 180;

/** 고정축 XYZ 오일러(도) → 행 우선 3×3. */
export function rpyToMatrix(rxDeg: number, ryDeg: number, rzDeg: number): Mat3 {
  const cx = Math.cos(rxDeg * DEG);
  const sx = Math.sin(rxDeg * DEG);
  const cy = Math.cos(ryDeg * DEG);
  const sy = Math.sin(ryDeg * DEG);
  const cz = Math.cos(rzDeg * DEG);
  const sz = Math.sin(rzDeg * DEG);
  // Rz · Ry · Rx
  return [
    cz * cy,
    cz * sy * sx - sz * cx,
    cz * sy * cx + sz * sx,
    sz * cy,
    sz * sy * sx + cz * cx,
    sz * sy * cx - cz * sx,
    -sy,
    cy * sx,
    cy * cx,
  ];
}

/**
 * 행렬 → 고정축 XYZ 오일러(도). ry = ±90° 짐벌 자세에서는 rx 를 0 으로 두고 남은 각을
 * rz 에 싣는다 — 같은 자세로 되돌아오면 된다.
 */
export function matrixToRpy(r: Mat3): Vec3 {
  const sy = -r[6];
  const cy = Math.hypot(r[0], r[3]);
  if (cy < 1e-9) {
    const rz = Math.atan2(-r[1], r[4]);
    return [0, Math.asin(Math.max(-1, Math.min(1, sy))) / DEG, rz / DEG];
  }
  const rx = Math.atan2(r[7], r[8]);
  const ry = Math.atan2(sy, cy);
  const rz = Math.atan2(r[3], r[0]);
  return [rx / DEG, ry / DEG, rz / DEG];
}

/** 두 자세의 차이 각(도). 0 이면 같은 자세다. */
export function rotationAngleBetween(a: Mat3, b: Mat3): number {
  // trace(aᵀ b) = 1 + 2 cos θ
  const trace =
    a[0] * b[0] +
    a[3] * b[3] +
    a[6] * b[6] +
    (a[1] * b[1] + a[4] * b[4] + a[7] * b[7]) +
    (a[2] * b[2] + a[5] * b[5] + a[8] * b[8]);
  const cos = Math.max(-1, Math.min(1, (trace - 1) / 2));
  return Math.acos(cos) / DEG;
}

/** 각을 (-180, 180] 로 접는다. */
export function wrapDeg(deg: number): number {
  let out = ((deg + 180) % 360) - 180;
  if (out <= -180) {
    out += 360;
  }
  return out;
}
