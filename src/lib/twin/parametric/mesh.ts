/**
 * 파라메트릭 빌더가 쓰는 지오메트리 조립 도구.
 *
 * three 를 쓰지 않는다. 설비 지오메트리는 상자·원기둥·압출 단면 몇 가지의 조합이라
 * 필요한 만큼만 직접 쌓는 편이 가볍고, 무엇보다 렌더러 없이 단위 테스트된다.
 *
 * 좌표계는 씬과 같다 — Y 가 위, XZ 가 바닥. 설비는 바닥에 서므로 빌더는 대개
 * `y = 0` 을 바닥으로 잡고 위로 쌓는다.
 */
import type {
  EnvironmentSpec,
  MaterialKey,
  MeshAnchor,
  MeshBounds,
  MeshData,
  MeshGroup,
  ScreenRect,
  Vec3,
} from '@/lib/twin/parametric/types';

/** 회전(라디안). 생략한 축은 0. */
export interface Rotation {
  x?: number;
  y?: number;
  z?: number;
}

export interface PartOptions {
  /** 파트 중심의 월드 위치. 생략하면 원점. */
  at?: Vec3;
  rotation?: Rotation;
  material?: MaterialKey;
}

type Mat3 = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

const IDENTITY: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

/**
 * 화면 평면을 상자 앞면에서 띄우는 거리(m). 같은 평면에 두면 z-fight 로 영상이
 * 깜빡이고, 너무 띄우면 비스듬히 볼 때 화면이 베젤에서 떠 보인다.
 */
const SCREEN_LIFT = 0.002;

/** XYZ 오일러 → 행 우선 3x3 회전. 파트 배치에만 쓰므로 스케일·이동은 없다. */
function rotationMatrix(r: Rotation | undefined): Mat3 {
  if (!r || (!r.x && !r.y && !r.z)) {
    return IDENTITY;
  }
  const [cx, sx] = [Math.cos(r.x ?? 0), Math.sin(r.x ?? 0)];
  const [cy, sy] = [Math.cos(r.y ?? 0), Math.sin(r.y ?? 0)];
  const [cz, sz] = [Math.cos(r.z ?? 0), Math.sin(r.z ?? 0)];
  // R = Ry * Rx * Rz — 설비 배치는 "먼저 눕히고(Z) 기울이고(X) 방향을 돌린다(Y)"
  // 순서가 직관에 맞는다.
  return [
    cy * cz + sy * sx * sz,
    -cy * sz + sy * sx * cz,
    sy * cx,
    cx * sz,
    cx * cz,
    -sx,
    -sy * cz + cy * sx * sz,
    sy * sz + cy * sx * cz,
    cy * cx,
  ];
}

function apply(m: Mat3, x: number, y: number, z: number): [number, number, number] {
  return [
    m[0] * x + m[1] * y + m[2] * z,
    m[3] * x + m[4] * y + m[5] * z,
    m[6] * x + m[7] * y + m[8] * z,
  ];
}

/** 상자의 여덟 꼭짓점을 면 순서(각 면 4개)로 나열한 표. */
const BOX_FACES: readonly {normal: Vec3; corners: readonly Vec3[]}[] = [
  {
    normal: [0, 0, 1],
    corners: [
      [-1, -1, 1],
      [1, -1, 1],
      [1, 1, 1],
      [-1, 1, 1],
    ],
  },
  {
    normal: [0, 0, -1],
    corners: [
      [1, -1, -1],
      [-1, -1, -1],
      [-1, 1, -1],
      [1, 1, -1],
    ],
  },
  {
    normal: [1, 0, 0],
    corners: [
      [1, -1, 1],
      [1, -1, -1],
      [1, 1, -1],
      [1, 1, 1],
    ],
  },
  {
    normal: [-1, 0, 0],
    corners: [
      [-1, -1, -1],
      [-1, -1, 1],
      [-1, 1, 1],
      [-1, 1, -1],
    ],
  },
  {
    normal: [0, 1, 0],
    corners: [
      [-1, 1, 1],
      [1, 1, 1],
      [1, 1, -1],
      [-1, 1, -1],
    ],
  },
  {
    normal: [0, -1, 0],
    corners: [
      [-1, -1, -1],
      [1, -1, -1],
      [1, -1, 1],
      [-1, -1, 1],
    ],
  },
];

export class MeshBuilder {
  private positions: number[] = [];
  private normals: number[] = [];
  private groups: MeshGroup[] = [];
  private screens: ScreenRect[] = [];
  private env: EnvironmentSpec | null = null;
  private anchors: Record<string, MeshAnchor> = {};
  private current: MaterialKey = 'frame';
  private groupStart = 0;

  /** 이후 파트의 기본 재질. 파트마다 `material` 로 덮어쓸 수 있다. */
  material(key: MaterialKey): this {
    if (key !== this.current) {
      this.closeGroup();
      this.current = key;
    }
    return this;
  }

  private closeGroup(): void {
    const start = this.groupStart;
    const count = this.positions.length / 3 - start;
    if (count > 0) {
      this.groups.push({start, count, material: this.current});
      this.groupStart = start + count;
    }
  }

  private vertex(p: readonly number[], n: readonly number[]): void {
    this.positions.push(p[0], p[1], p[2]);
    this.normals.push(n[0], n[1], n[2]);
  }

  /**
   * 재질이 다른 파트를 그리는 동안만 재질을 바꾼다. 파트마다 material 을 넘길 때
   * 그룹이 잘게 쪼개지지 않도록, 같은 재질이 이어지면 그룹을 유지한다.
   */
  private withMaterial(key: MaterialKey | undefined, draw: () => void): void {
    if (!key || key === this.current) {
      draw();
      return;
    }
    const previous = this.current;
    this.material(key);
    draw();
    this.material(previous);
  }

  /** 축 정렬 상자. `at` 이 중심이다. */
  box(width: number, height: number, depth: number, options: PartOptions = {}): this {
    const {at = [0, 0, 0] as Vec3, rotation} = options;
    const m = rotationMatrix(rotation);
    const half: Vec3 = [width / 2, height / 2, depth / 2];

    this.withMaterial(options.material, () => {
      for (const face of BOX_FACES) {
        const n = apply(m, face.normal[0], face.normal[1], face.normal[2]);
        const world = face.corners.map(c => {
          const local = apply(m, c[0] * half[0], c[1] * half[1], c[2] * half[2]);
          return [local[0] + at[0], local[1] + at[1], local[2] + at[2]];
        });
        // 사각면 → 삼각형 둘.
        this.vertex(world[0], n);
        this.vertex(world[1], n);
        this.vertex(world[2], n);
        this.vertex(world[0], n);
        this.vertex(world[2], n);
        this.vertex(world[3], n);
      }
    });
    return this;
  }

  /**
   * 화면. `screen` 재질의 얇은 상자를 그리고 **앞면 사각형을 기록**한다 — 뷰어는
   * 이 사각형에 동영상 텍스처 평면을 얹는다. 앞면은 로컬 +Z 이고 회전을 주면
   * 함께 돈다. 상자를 따로 그리는 이유는 영상이 없을 때도 검은 유리가 보여야
   * 빈 프레임이 아니라 꺼진 화면으로 읽히기 때문이다.
   */
  screen(
    width: number,
    height: number,
    options: PartOptions & {depth?: number} = {}
  ): this {
    const {at = [0, 0, 0] as Vec3, rotation, depth = 0.02} = options;
    this.box(width, height, depth, {at, rotation, material: 'screen'});

    const m = rotationMatrix(rotation);
    const right = apply(m, 1, 0, 0);
    const up = apply(m, 0, 1, 0);
    const normal = apply(m, 0, 0, 1);
    const lift = depth / 2 + SCREEN_LIFT;
    this.screens.push({
      center: [
        at[0] + normal[0] * lift,
        at[1] + normal[1] * lift,
        at[2] + normal[2] * lift,
      ],
      right,
      up,
      width,
      height,
    });
    return this;
  }

  /**
   * 이 빌더가 씬 전체에 거는 효과(하늘·지면·안개·실내 보정). 정점이 아니라 값이라
   * 뷰어가 해석한다.
   *
   * 한 빌더가 두 번 부르지 못하게 막는 이유는, 두 번째 호출이 첫 번째를 조용히
   * 덮으면 파라미터 분기를 잘못 짠 빌더가 테스트를 통과해 버리기 때문이다.
   */
  environment(spec: EnvironmentSpec): this {
    if (this.env) {
      throw new Error('MeshBuilder.environment() called twice');
    }
    this.env = spec;
    return this;
  }

  /**
   * Y 축 원기둥(원뿔대 포함). `at` 이 중심이고, 옆면은 방사 법선이라 부드럽게
   * 보인다 — 파이프·기둥·롤러가 각져 보이면 설비 전체가 장난감처럼 읽힌다.
   */
  cylinder(
    radiusTop: number,
    radiusBottom: number,
    height: number,
    options: PartOptions & {segments?: number; caps?: boolean} = {}
  ): this {
    const {at = [0, 0, 0] as Vec3, rotation, segments = 16, caps = true} = options;
    const m = rotationMatrix(rotation);
    const half = height / 2;

    const place = (x: number, y: number, z: number) => {
      const p = apply(m, x, y, z);
      return [p[0] + at[0], p[1] + at[1], p[2] + at[2]];
    };
    const dir = (x: number, y: number, z: number) => apply(m, x, y, z);

    // 원뿔대의 옆면 법선은 수직이 아니다. 기울기를 반영하지 않으면 위아래
    // 반지름이 다른 파트(호퍼·사일로 뚜껑)에서 빛이 어긋난다.
    const slope = (radiusBottom - radiusTop) / Math.max(height, 1e-6);
    const nl = 1 / Math.hypot(1, slope);

    this.withMaterial(options.material, () => {
      for (let i = 0; i < segments; i++) {
        const a0 = (i / segments) * Math.PI * 2;
        const a1 = ((i + 1) / segments) * Math.PI * 2;
        const [c0, s0] = [Math.cos(a0), Math.sin(a0)];
        const [c1, s1] = [Math.cos(a1), Math.sin(a1)];

        const n0 = dir(c0 * nl, slope * nl, s0 * nl);
        const n1 = dir(c1 * nl, slope * nl, s1 * nl);

        const tp0 = place(c0 * radiusTop, half, s0 * radiusTop);
        const tp1 = place(c1 * radiusTop, half, s1 * radiusTop);
        const bp0 = place(c0 * radiusBottom, -half, s0 * radiusBottom);
        const bp1 = place(c1 * radiusBottom, -half, s1 * radiusBottom);

        this.vertex(bp0, n0);
        this.vertex(tp0, n0);
        this.vertex(tp1, n1);
        this.vertex(bp0, n0);
        this.vertex(tp1, n1);
        this.vertex(bp1, n1);

        if (caps) {
          const up = dir(0, 1, 0);
          const down = dir(0, -1, 0);
          if (radiusTop > 0) {
            this.vertex(place(0, half, 0), up);
            this.vertex(tp1, up);
            this.vertex(tp0, up);
          }
          if (radiusBottom > 0) {
            this.vertex(place(0, -half, 0), down);
            this.vertex(bp0, down);
            this.vertex(bp1, down);
          }
        }
      }
    });
    return this;
  }

  /**
   * XZ 평면에서 원호를 따라 이어지는 직사각 단면 띠. 곡선 컨베이어와 배관
   * 엘보가 이것으로 만들어진다. 각도는 도 단위이고 +Y 축 기준 반시계다.
   */
  arcBand(
    innerRadius: number,
    outerRadius: number,
    thickness: number,
    arcDegrees: number,
    options: PartOptions & {segments?: number} = {}
  ): this {
    const {at = [0, 0, 0] as Vec3, rotation} = options;
    const segments = Math.max(
      2,
      options.segments ?? Math.ceil(Math.abs(arcDegrees) / 10)
    );
    const m = rotationMatrix(rotation);
    const sweep = (arcDegrees * Math.PI) / 180;
    const half = thickness / 2;

    const place = (r: number, y: number, a: number) => {
      const p = apply(m, Math.cos(a) * r, y, Math.sin(a) * r);
      return [p[0] + at[0], p[1] + at[1], p[2] + at[2]];
    };
    const dir = (x: number, y: number, z: number) => apply(m, x, y, z);

    this.withMaterial(options.material, () => {
      for (let i = 0; i < segments; i++) {
        const a0 = (i / segments) * sweep;
        const a1 = ((i + 1) / segments) * sweep;

        const up = dir(0, 1, 0);
        const down = dir(0, -1, 0);

        // 윗면 / 아랫면. 반지름이 커지는 쪽과 각이 커지는 쪽의 외적이 -Y 라,
        // 위를 보는 면이 뒤집힌 순서를 쓴다.
        for (const [y, n, flip] of [
          [half, up, true],
          [-half, down, false],
        ] as const) {
          const q = [
            place(innerRadius, y, a0),
            place(outerRadius, y, a0),
            place(outerRadius, y, a1),
            place(innerRadius, y, a1),
          ];
          const order = flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
          for (const index of order) {
            this.vertex(q[index], n);
          }
        }

        // 바깥·안쪽 옆면
        for (const [radius, sign] of [
          [outerRadius, 1],
          [innerRadius, -1],
        ] as const) {
          const n0 = dir(Math.cos(a0) * sign, 0, Math.sin(a0) * sign);
          const n1 = dir(Math.cos(a1) * sign, 0, Math.sin(a1) * sign);
          const q = [
            place(radius, -half, a0),
            place(radius, half, a0),
            place(radius, half, a1),
            place(radius, -half, a1),
          ];
          const order = sign > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
          const ns = sign > 0 ? [n0, n0, n1, n0, n1, n1] : [n0, n1, n0, n0, n1, n1];
          order.forEach((index, k) => this.vertex(q[index], ns[k]));
        }
      }
    });
    return this;
  }

  /**
   * XY 단면을 Z 방향으로 압출한다. 계단 옆판·I 형강·난간 브래킷처럼 상자만으로는
   * 표현이 안 되는 파트를 위한 탈출구다. 단면은 반시계 방향 폐곡선이어야 한다.
   */
  extrude(
    profile: readonly (readonly [number, number])[],
    depth: number,
    options: PartOptions = {}
  ): this {
    if (profile.length < 3) {
      return this;
    }
    const {at = [0, 0, 0] as Vec3, rotation} = options;
    const m = rotationMatrix(rotation);
    const half = depth / 2;

    const place = (x: number, y: number, z: number) => {
      const p = apply(m, x, y, z);
      return [p[0] + at[0], p[1] + at[1], p[2] + at[2]];
    };
    const dir = (x: number, y: number, z: number) => apply(m, x, y, z);

    this.withMaterial(options.material, () => {
      // 앞뒤 뚜껑 — 볼록 다각형 가정의 팬 삼각화. 오목 단면이 필요해지면 그때
      // 빌더가 볼록 조각으로 나눠 넘긴다(귀 자르기를 여기 들이는 것보다 싸다).
      const front = dir(0, 0, 1);
      const back = dir(0, 0, -1);
      for (let i = 1; i < profile.length - 1; i++) {
        this.vertex(place(profile[0][0], profile[0][1], half), front);
        this.vertex(place(profile[i][0], profile[i][1], half), front);
        this.vertex(place(profile[i + 1][0], profile[i + 1][1], half), front);

        this.vertex(place(profile[0][0], profile[0][1], -half), back);
        this.vertex(place(profile[i + 1][0], profile[i + 1][1], -half), back);
        this.vertex(place(profile[i][0], profile[i][1], -half), back);
      }

      // 옆면
      for (let i = 0; i < profile.length; i++) {
        const [x0, y0] = profile[i];
        const [x1, y1] = profile[(i + 1) % profile.length];
        const [ex, ey] = [x1 - x0, y1 - y0];
        const len = Math.hypot(ex, ey) || 1;
        const n = dir(ey / len, -ex / len, 0);

        this.vertex(place(x0, y0, half), n);
        this.vertex(place(x1, y1, -half), n);
        this.vertex(place(x1, y1, half), n);
        this.vertex(place(x0, y0, half), n);
        this.vertex(place(x0, y0, -half), n);
        this.vertex(place(x1, y1, -half), n);
      }
    });
    return this;
  }

  /**
   * 세 점의 삼각형 하나. 감김 방향은 **법선을 보고 맞춘다** — 법선 쪽에서 반시계가 되게 뒤집는다. 손으로 순서를 맞추는
   * 일이 모서리 깎기 · 회전체에서 실수가 가장 잦은 곳이라, 법선만 옳으면 앞면이 밖을 보게 둔다.
   */
  private triangle(
    a: readonly number[],
    b: readonly number[],
    c: readonly number[],
    na: readonly number[],
    nb: readonly number[] = na,
    nc: readonly number[] = na
  ): void {
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cross = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const facing =
      cross[0] * (na[0] + nb[0] + nc[0]) +
      cross[1] * (na[1] + nb[1] + nc[1]) +
      cross[2] * (na[2] + nb[2] + nc[2]);
    if (facing < 0) {
      this.vertex(a, na);
      this.vertex(c, nc);
      this.vertex(b, nb);
    } else {
      this.vertex(a, na);
      this.vertex(b, nb);
      this.vertex(c, nc);
    }
  }

  /**
   * 모서리를 깎은 상자. `at` 이 중심이고 `bevel` 이 깎는 폭(m)이다.
   *
   * 실물의 판금 · 주물은 모서리가 둥글어 빛이 모서리에서 한 줄 맺힌다. 날 선 상자만으로 쌓으면 그 선이 없어 설비가
   * 종이 모형처럼 읽힌다. 깎은 면의 정점은 이웃한 큰 면의 법선을 받아, 한 단만 깎아도 둥근 모서리처럼 빛이
   * 번진다. 정점은 132개로 상자(36개)의 네 배 가량이니 큰 덮개 · 몸체에 쓰고 볼트 · 가는 부재에는 `box` 를 쓴다.
   */
  bevelBox(
    width: number,
    height: number,
    depth: number,
    options: PartOptions & {bevel?: number} = {}
  ): this {
    const {at = [0, 0, 0] as Vec3, rotation} = options;
    const half = [width / 2, height / 2, depth / 2];
    const limit = Math.min(half[0], half[1], half[2]);
    const bevel = Math.min(Math.max(0, options.bevel ?? limit * 0.12), limit * 0.95);
    if (bevel <= 1e-5) {
      return this.box(width, height, depth, options);
    }
    const m = rotationMatrix(rotation);
    const place = (p: readonly number[]) => {
      const q = apply(m, p[0], p[1], p[2]);
      return [q[0] + at[0], q[1] + at[1], q[2] + at[2]];
    };
    const dir = (n: readonly number[]) => {
      const length = Math.hypot(n[0], n[1], n[2]) || 1;
      return apply(m, n[0] / length, n[1] / length, n[2] / length);
    };
    const inner = half.map(h => h - bevel);
    const axisNormal = (axis: number, sign: number) => {
      const n = [0, 0, 0];
      n[axis] = sign;
      return dir(n);
    };

    this.withMaterial(options.material, () => {
      // 큰 면 여섯.
      for (let axis = 0; axis < 3; axis++) {
        const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
        for (const sign of [1, -1]) {
          const corner = (su: number, sv: number) => {
            const p = [0, 0, 0];
            p[axis] = sign * half[axis];
            p[u] = su * inner[u];
            p[v] = sv * inner[v];
            return place(p);
          };
          const n = axisNormal(axis, sign);
          const [p0, p1, p2, p3] = [
            corner(-1, -1),
            corner(1, -1),
            corner(1, 1),
            corner(-1, 1),
          ];
          this.triangle(p0, p1, p2, n);
          this.triangle(p0, p2, p3, n);
        }
      }
      // 모서리 띠 열둘. 띠의 양 가장자리는 이웃 큰 면의 법선을 받는다.
      for (let along = 0; along < 3; along++) {
        const [a, b] = [(along + 1) % 3, (along + 2) % 3];
        for (const sa of [1, -1]) {
          for (const sb of [1, -1]) {
            const point = (end: number, onA: boolean) => {
              const p = [0, 0, 0];
              p[along] = end * inner[along];
              p[a] = sa * (onA ? half[a] : inner[a]);
              p[b] = sb * (onA ? inner[b] : half[b]);
              return place(p);
            };
            const na = axisNormal(a, sa);
            const nb = axisNormal(b, sb);
            const [a0, a1, b0, b1] = [
              point(-1, true),
              point(1, true),
              point(-1, false),
              point(1, false),
            ];
            this.triangle(a0, a1, b1, na, na, nb);
            this.triangle(a0, b1, b0, na, nb, nb);
          }
        }
      }
      // 꼭짓점 세모 여덟.
      for (const sx of [1, -1]) {
        for (const sy of [1, -1]) {
          for (const sz of [1, -1]) {
            const s = [sx, sy, sz];
            const tip = (axis: number) => {
              const p = s.map((sign, k) => sign * (k === axis ? half[k] : inner[k]));
              return place(p);
            };
            this.triangle(
              tip(0),
              tip(1),
              tip(2),
              axisNormal(0, sx),
              axisNormal(1, sy),
              axisNormal(2, sz)
            );
          }
        }
      }
    });
    return this;
  }

  /**
   * 회전체. `profile` 은 `[반지름, 높이]` 점들이고 Y 축을 돌아 감긴다(`at` 이 축의 원점). 탱크의 접시 머리 · 노즐 ·
   * 모터 하우징 · 손잡이처럼 원기둥 몇 개로는 단이 지는 것들을 한 번에 만든다.
   *
   * 둘레 방향은 늘 부드럽게, 단면 방향은 `crease`(도)보다 덜 꺾인 곳만 부드럽게 잇는다 — 접시 머리는 매끈하게,
   * 플랜지의 턱은 날 서게 남는다. 반지름 0 인 점은 축 위의 꼭짓점(막힌 끝)이다.
   *
   * 단면은 **아래에서 위로** 잇는다(진행 방향의 오른쪽이 바깥이다). 거꾸로 이으면 법선이 안을 보아 파트가 속이 빈
   * 껍질로 그려진다 — 내림차순으로 만든 단면은 뒤집어서 넘긴다.
   */
  lathe(
    profile: readonly (readonly [number, number])[],
    options: PartOptions & {segments?: number; crease?: number} = {}
  ): this {
    if (profile.length < 2) {
      return this;
    }
    const {at = [0, 0, 0] as Vec3, rotation, segments = 20} = options;
    const crease = Math.cos(((options.crease ?? 40) * Math.PI) / 180);
    const m = rotationMatrix(rotation);

    // 단면 선분마다 (dr, dy) 의 바깥 법선. 길이 0 인 선분은 건너뛴다.
    const spans: {i: number; nr: number; ny: number}[] = [];
    for (let i = 0; i < profile.length - 1; i++) {
      const dr = profile[i + 1][0] - profile[i][0];
      const dy = profile[i + 1][1] - profile[i][1];
      const length = Math.hypot(dr, dy);
      if (length < 1e-9) {
        continue;
      }
      // 위로 올라가며 바깥(+r)을 보는 법선은 (dy, -dr). 단면이 아래로 내려가면 부호가 뒤집혀 안을 본다 — 그래서
      // 감김은 `triangle` 이 법선에 맞춘다.
      spans.push({i, nr: dy / length, ny: -dr / length});
    }

    // 꺾임이 작으면 이웃 선분과 법선을 나눈다.
    const endNormal = (k: number, end: 0 | 1): [number, number] => {
      const span = spans[k];
      const neighbor = spans[end === 0 ? k - 1 : k + 1];
      const joined =
        neighbor &&
        (end === 0 ? neighbor.i + 1 === span.i : span.i + 1 === neighbor.i) &&
        span.nr * neighbor.nr + span.ny * neighbor.ny >= crease;
      if (!joined) {
        return [span.nr, span.ny];
      }
      const [r, y] = [span.nr + neighbor.nr, span.ny + neighbor.ny];
      const length = Math.hypot(r, y) || 1;
      return [r / length, y / length];
    };

    const place = (r: number, y: number, angle: number) => {
      const p = apply(m, Math.cos(angle) * r, y, Math.sin(angle) * r);
      return [p[0] + at[0], p[1] + at[1], p[2] + at[2]];
    };
    const normal = (nr: number, ny: number, angle: number) =>
      apply(m, Math.cos(angle) * nr, ny, Math.sin(angle) * nr);

    this.withMaterial(options.material, () => {
      spans.forEach((span, k) => {
        const [r0, y0] = profile[span.i];
        const [r1, y1] = profile[span.i + 1];
        const n0 = endNormal(k, 0);
        const n1 = endNormal(k, 1);
        for (let s = 0; s < segments; s++) {
          const a0 = (s / segments) * Math.PI * 2;
          const a1 = ((s + 1) / segments) * Math.PI * 2;
          const p00 = place(r0, y0, a0);
          const p01 = place(r0, y0, a1);
          const p10 = place(r1, y1, a0);
          const p11 = place(r1, y1, a1);
          const q00 = normal(n0[0], n0[1], a0);
          const q01 = normal(n0[0], n0[1], a1);
          const q10 = normal(n1[0], n1[1], a0);
          const q11 = normal(n1[0], n1[1], a1);
          if (r0 > 1e-9) {
            this.triangle(p00, p01, p11, q00, q01, q11);
          }
          if (r1 > 1e-9) {
            this.triangle(p00, p11, p10, q00, q11, q10);
          }
        }
      });
    });
    return this;
  }

  /** 구. `at` 이 중심이다. 손잡이 머리 · 관절 덮개 · 경광등 갓에 쓴다. */
  sphere(
    radius: number,
    options: PartOptions & {segments?: number; rings?: number} = {}
  ): this {
    const rings = Math.max(3, options.rings ?? 10);
    const profile: [number, number][] = [];
    for (let i = 0; i <= rings; i++) {
      const t = -Math.PI / 2 + (i / rings) * Math.PI;
      profile.push([Math.cos(t) * radius, Math.sin(t) * radius]);
    }
    profile[0] = [0, -radius];
    profile[rings] = [0, radius];
    return this.lathe(profile, {
      ...options,
      segments: options.segments ?? 16,
      crease: 90,
    });
  }

  /**
   * 도넛(토러스). XZ 평면에 눕고 Y 축을 돈다(`at` 이 중심). 핸드휠 · 타이어 · 호스 고리 · 케이블 감개처럼 둥근
   * 고리를 만든다. `arc`(도)를 주면 그만큼만 돈다(엘보).
   */
  torus(
    radius: number,
    tube: number,
    options: PartOptions & {segments?: number; tubeSegments?: number; arc?: number} = {}
  ): this {
    const {at = [0, 0, 0] as Vec3, rotation} = options;
    const segments = Math.max(3, options.segments ?? 24);
    const sides = Math.max(3, options.tubeSegments ?? 10);
    const sweep = ((options.arc ?? 360) * Math.PI) / 180;
    const m = rotationMatrix(rotation);
    const point = (u: number, v: number) => {
      const [cu, su, cv, sv] = [Math.cos(u), Math.sin(u), Math.cos(v), Math.sin(v)];
      const r = radius + tube * cv;
      const p = apply(m, cu * r, tube * sv, su * r);
      return {
        p: [p[0] + at[0], p[1] + at[1], p[2] + at[2]],
        n: apply(m, cu * cv, sv, su * cv),
      };
    };
    this.withMaterial(options.material, () => {
      for (let i = 0; i < segments; i++) {
        const u0 = (i / segments) * sweep;
        const u1 = ((i + 1) / segments) * sweep;
        for (let j = 0; j < sides; j++) {
          const v0 = (j / sides) * Math.PI * 2;
          const v1 = ((j + 1) / sides) * Math.PI * 2;
          const [a, b, c, d] = [
            point(u0, v0),
            point(u1, v0),
            point(u1, v1),
            point(u0, v1),
          ];
          this.triangle(a.p, b.p, c.p, a.n, b.n, c.n);
          this.triangle(a.p, c.p, d.p, a.n, c.n, d.n);
        }
      }
    });
    return this;
  }

  /**
   * 두 점을 잇는 원기둥(파이프 · 봉 · 실린더 로드 · 사선 브레이스). 회전을 손으로 구하지 않아도 된다.
   * `radiusEnd` 를 주면 `to` 쪽 반지름이 달라진다(원뿔대).
   */
  cylinderBetween(
    from: Vec3,
    to: Vec3,
    radius: number,
    options: Omit<PartOptions, 'at' | 'rotation'> & {
      segments?: number;
      caps?: boolean;
      radiusEnd?: number;
    } = {}
  ): this {
    const placed = between(from, to);
    if (!placed) {
      return this;
    }
    return this.cylinder(options.radiusEnd ?? radius, radius, placed.length, {
      ...options,
      at: placed.at,
      rotation: placed.rotation,
    });
  }

  /** 두 점을 잇는 각재(사각 단면). 트러스 · 브레이스 · 손잡이 봉에 쓴다. `depth` 를 생략하면 정사각 단면이다. */
  beam(
    from: Vec3,
    to: Vec3,
    width: number,
    options: Omit<PartOptions, 'at' | 'rotation'> & {depth?: number} = {}
  ): this {
    const placed = between(from, to);
    if (!placed) {
      return this;
    }
    return this.box(width, placed.length, options.depth ?? width, {
      material: options.material,
      at: placed.at,
      rotation: placed.rotation,
    });
  }

  /** 기준점을 둔다. 같은 이름이면 마지막 것이 남는다. */
  anchor(name: string, at: Vec3, forward: Vec3): this {
    const length = Math.hypot(forward[0], forward[1], forward[2]) || 1;
    this.anchors[name] = {
      at: [at[0], at[1], at[2]],
      forward: [forward[0] / length, forward[1] / length, forward[2] / length],
    };
    return this;
  }

  /** 지금까지 쌓은 것을 산출물로 굳힌다. */
  finish(): MeshData {
    this.closeGroup();
    const out: MeshData = {
      positions: new Float32Array(this.positions),
      normals: new Float32Array(this.normals),
      groups: this.groups,
    };
    if (this.screens.length > 0) {
      out.screens = this.screens;
    }
    if (this.env) {
      out.environment = this.env;
    }
    if (Object.keys(this.anchors).length > 0) {
      out.anchors = this.anchors;
    }
    return out;
  }
}

/**
 * Y 축을 `from → to` 로 돌리는 회전과 중점 · 길이. 길이가 0 이면 null 이다.
 *
 * 회전 순서가 Ry·Rx·Rz 라 z 를 0 으로 두면 Y 축은 `(sin y · sin x, cos x, cos y · sin x)` 로 간다 — x 로 눕히고 y 로
 * 방위를 돌리면 된다.
 */
export function between(
  from: Vec3,
  to: Vec3
): {at: Vec3; rotation: Rotation; length: number} | null {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const length = Math.hypot(d[0], d[1], d[2]);
  if (!(length > 1e-9)) {
    return null;
  }
  const tilt = Math.acos(Math.min(1, Math.max(-1, d[1] / length)));
  const heading = Math.hypot(d[0], d[2]) > 1e-9 ? Math.atan2(d[0], d[2]) : 0;
  return {
    at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
    rotation: {x: tilt, y: heading},
    length,
  };
}

/** 축 정렬 경계 상자. 카탈로그의 `bbox` 와 에디터 스냅이 같은 값을 쓴다. */
export function meshBounds(mesh: MeshData): MeshBounds {
  const {positions} = mesh;
  if (positions.length === 0) {
    return {w: 0, h: 0, d: 0, min: [0, 0, 0]};
  }
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    for (let axis = 0; axis < 3; axis++) {
      const value = positions[i + axis];
      lo[axis] = Math.min(lo[axis], value);
      hi[axis] = Math.max(hi[axis], value);
    }
  }
  return {
    w: hi[0] - lo[0],
    h: hi[1] - lo[1],
    d: hi[2] - lo[2],
    min: [lo[0], lo[1], lo[2]],
  };
}
