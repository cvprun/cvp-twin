import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

import {bool, num, pick} from '@/lib/twin/parametric/builders/shared';

const PROFILES = ['h', 'square', 'round'] as const;

type Point = [number, number];

/** 볼록 다각형을 `lo ≤ u ≤ hi` 띠로 자른다(서덜랜드-호지먼을 두 번). 볼록끼리의 교집합이라 결과도 볼록이다. */
function clipU(polygon: readonly Point[], lo: number, hi: number): Point[] {
  const clip = (
    input: readonly Point[],
    keep: (u: number) => boolean,
    edge: number
  ) => {
    const out: Point[] = [];
    for (let i = 0; i < input.length; i++) {
      const a = input[i];
      const b = input[(i + 1) % input.length];
      const [inA, inB] = [keep(a[0]), keep(b[0])];
      if (inA) {
        out.push(a);
      }
      if (inA !== inB) {
        const t = (edge - a[0]) / (b[0] - a[0]);
        out.push([edge, a[1] + (b[1] - a[1]) * t]);
      }
    }
    return out;
  };
  return clip(
    clip(polygon, u => u >= lo, lo),
    u => u <= hi,
    hi
  );
}

/**
 * 노랑 바탕에 검은 45° 사선을 얹은 경고 판. 판의 로컬 +Z 가 바깥이고 `turn` 만큼 Y 로 돈다.
 *
 * 가로 띠를 번갈아 쌓으면 바리케이드처럼 읽힌다. 기둥 보호 도색은 사선이라야 그 물건으로 보인다. 사선 조각은
 * 바탕보다 1 mm 두꺼워 앞뒤 면이 겹치지 않고, 가장자리는 0.5 mm 안으로 잘라 옆면도 겹치지 않는다.
 */
function hazardPanel(
  mesh: MeshBuilder,
  width: number,
  height: number,
  thickness: number,
  at: Vec3,
  turn: number
): void {
  mesh.box(width, height, thickness, {at, rotation: {y: turn}, material: 'warning'});
  const pitch = Math.max(0.06, Math.min(0.12, width * 0.4));
  const [u0, u1] = [-width / 2 + 0.0005, width / 2 - 0.0005];
  const [v0, v1] = [-height / 2 + 0.0005, height / 2 - 0.0005];
  for (let start = u0 - height; start < u1; start += pitch * 2) {
    const strip = clipU(
      [
        [start, v0],
        [start + pitch, v0],
        [start + pitch + (v1 - v0), v1],
        [start + (v1 - v0), v1],
      ],
      u0,
      u1
    );
    if (strip.length >= 3) {
      mesh.extrude(strip, thickness + 0.002, {
        at,
        rotation: {y: turn},
        material: 'rubber',
      });
    }
  }
}

/**
 * 철골 기둥. 그라우트 패드 - 베이스 플레이트(앵커 볼트 · 리브) - 샤프트 - 캡 플레이트로 서고, 헌치 브래킷이 보를
 * 받는 자리를 만든다. 하부에는 지게차 통로의 사선 경고 도색을 두른다.
 *
 * 단면을 파라미터로 둔 이유: 같은 건물 그리드에 H 형강·각형강관·강관이 섞여 서는데,
 * 셋을 각각 등록하면 높이·앵커 규격이 세 벌로 갈라져 도면과 어긋나기 시작한다.
 *
 * 공장 그리드에 수십 개가 서는 물건이라 볼트는 6 각 원기둥, 반복 판재는 상자로 두어 정점을 아낀다.
 */
const structuralColumn: ParametricBuilder = {
  id: 'structural-column',
  nameKey: 'structuralColumn',
  category: 'infrastructure',
  tags: ['column', 'steel', 'beam', 'building'],
  params: {
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 5,
      min: 1,
      max: 14,
      step: 0.1,
      unit: 'm',
    },
    profile: {kind: 'enum', labelKey: 'profile', default: 'h', options: PROFILES},
    size: {
      kind: 'number',
      labelKey: 'size',
      default: 0.3,
      min: 0.1,
      max: 0.8,
      step: 0.01,
      unit: 'm',
    },
    brackets: {kind: 'boolean', labelKey: 'brackets', default: true},
  },
  build(params: ParamValues) {
    const height = num(params.height, 5);
    const profile = pick(params.profile, PROFILES, 'h');
    const size = num(params.size, 0.3);
    const brackets = bool(params.brackets, true);

    const mesh = new MeshBuilder();
    // 그라우트 패드(무수축 모르타르) 위에 베이스 플레이트가 앉는다. 패드가 플레이트보다 넓어야 기둥이 바닥에
    // 박힌 것이 아니라 기초 위에 세운 것으로 읽힌다.
    const groutThickness = 0.022;
    const baseThickness = 0.028;
    const capThickness = 0.02;
    const shaftBottom = groutThickness + baseThickness;
    const shaftTop = Math.max(shaftBottom + 0.1, height - capThickness);
    const shaftHeight = shaftTop - shaftBottom;
    const shaftY = shaftBottom + shaftHeight / 2;
    const pad = size * 2;
    const plate = pad * 0.88;
    const half = size / 2;

    mesh.material('concrete');
    mesh.bevelBox(pad, groutThickness, pad, {
      at: [0, groutThickness / 2, 0],
      bevel: Math.min(0.008, groutThickness * 0.4),
    });
    mesh.material('steel');
    mesh.box(plate, baseThickness, plate, {
      at: [0, groutThickness + baseThickness / 2, 0],
    });

    // 앵커 볼트 — 6 각 너트와 그 위로 남는 나사산. 너트가 원기둥이면 리벳처럼 보인다.
    const nutR = Math.min(0.032, Math.max(0.008, size * 0.075));
    const boltAt = plate / 2 - nutR * 1.8;
    mesh.material('metal');
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const [x, z] = [sx * boltAt, sz * boltAt];
        mesh.cylinder(nutR, nutR, nutR * 0.9, {
          at: [x, shaftBottom + nutR * 0.45, z],
          segments: 6,
        });
        mesh.cylinder(nutR * 0.5, nutR * 0.5, nutR * 0.8, {
          at: [x, shaftBottom + nutR * 1.3, z],
          segments: 6,
          caps: false,
        });
      }
    }

    // 샤프트. H 단면은 플랜지 둘 + 웨브 하나. 판 두께에 하한을 두는 이유는 size 최솟값(0.1 m)에서 실제 비율대로
    // 깎으면 5 mm 판이 되어 화면에서 사라지기 때문이다.
    const flange = Math.max(0.014, size * 0.07);
    const web = Math.max(0.01, size * 0.05);
    mesh.material('frame');
    if (profile === 'round') {
      mesh.cylinder(half, half, shaftHeight, {at: [0, shaftY, 0], segments: 24});
    } else if (profile === 'square') {
      mesh.bevelBox(size, shaftHeight, size, {
        at: [0, shaftY, 0],
        bevel: Math.min(0.012, size * 0.06),
      });
    } else {
      for (const sx of [-1, 1]) {
        mesh.box(flange, shaftHeight, size, {
          at: [sx * (half - flange / 2), shaftY, 0],
        });
      }
      mesh.box(size - flange * 2, shaftHeight, web, {at: [0, shaftY, 0]});
    }

    // 베이스 리브 — 샤프트 밑동을 플레이트에 잡아 주는 삼각 보강판. H 는 플랜지 바깥면 둘, 각관·강관은 네 면.
    const ribRun = Math.max(0.01, plate / 2 - half - 0.004);
    const ribRise = Math.min(size * 0.9, 0.3);
    const rib: Point[] = [
      [0, 0],
      [ribRun, 0],
      [0, ribRise],
    ];
    const ribT = Math.max(0.008, size * 0.04);
    const ribSides =
      profile === 'h' ? [0, Math.PI] : [0, Math.PI / 2, Math.PI, -Math.PI / 2];
    mesh.material('steel');
    for (const angle of ribSides) {
      const r = (profile === 'round' ? half * 0.96 : half) - 0.001;
      mesh.extrude(rib, ribT, {
        at: [Math.cos(angle) * r, shaftBottom, -Math.sin(angle) * r],
        rotation: {y: angle},
      });
    }

    mesh.material('steel');
    mesh.box(size * 1.5, capThickness, size * 1.5, {
      at: [0, height - capThickness / 2, 0],
    });

    if (brackets) {
      // 헌치 브래킷 — 직각삼각형 거싯 위에 보를 받는 좌판. H 단면은 웨브 쪽 면이 비어 있어 그쪽에 붙이면 판이
      // 허공에서 시작하므로 플랜지 두 면에만 세운다.
      const leg = Math.min(0.45, size * 1.15);
      const seat = Math.min(0.02, leg * 0.08);
      const gusset: Point[] = [
        [0, -seat],
        [0, -leg],
        [leg, -seat],
      ];
      const sides =
        profile === 'h' ? [0, Math.PI] : [0, Math.PI / 2, Math.PI, -Math.PI / 2];
      for (const angle of sides) {
        const radius = half - 0.004;
        const [c, s] = [Math.cos(angle), -Math.sin(angle)];
        mesh.material('frame');
        mesh.extrude(gusset, Math.max(0.012, size * 0.055), {
          at: [c * radius, shaftTop, s * radius],
          rotation: {y: angle},
        });
        // 좌판. 거싯 윗변을 덮고 보 플랜지 폭만큼 넓다.
        mesh.material('steel');
        mesh.box(leg, seat, Math.min(size * 0.7, 0.3), {
          at: [c * (radius + leg / 2), shaftTop - seat / 2, s * (radius + leg / 2)],
          rotation: {y: angle},
        });
      }
    }

    // 통로 옆 기둥 하부의 경고 도색. 샤프트를 감싸는 대신 면마다 얇은 판을 덧대는 이유는, 같은 크기의 상자를
    // 겹치면 두 면이 깊이값을 다투어 얼룩이 지기 때문이다. 리브 위에서 시작해 리브와 겹치지 않는다.
    const bandBottom = shaftBottom + ribRise + 0.03;
    const bandHeight = Math.min(
      0.8,
      Math.max(0.05, shaftHeight * 0.35 - ribRise * 0.5)
    );
    const bandY = bandBottom + bandHeight / 2;
    if (bandY + bandHeight / 2 < shaftTop - 0.05) {
      if (profile === 'round') {
        // 원통에는 사선을 감을 수 없어(나선) 노랑 · 검정 고리를 번갈아 두른다.
        const rings = 6;
        for (let i = 0; i < rings; i++) {
          mesh.cylinder(half + 0.006, half + 0.006, bandHeight / rings, {
            at: [0, bandBottom + (bandHeight * (i + 0.5)) / rings, 0],
            segments: 24,
            caps: false,
            material: i % 2 === 0 ? 'warning' : 'rubber',
          });
        }
      } else {
        const angles =
          profile === 'square' ? [0, Math.PI / 2, Math.PI, -Math.PI / 2] : [0, Math.PI];
        for (const angle of angles) {
          const radius = half + 0.005;
          // 판의 +Z 가 바깥을 보도록 돌린다(+X 면이면 y = π/2).
          hazardPanel(
            mesh,
            profile === 'square' ? size - 0.024 : size,
            bandHeight,
            0.006,
            [Math.cos(angle) * radius, bandY, -Math.sin(angle) * radius],
            angle + Math.PI / 2
          );
        }
      }
    }

    // 그리드 번호판 — 눈높이의 흰 판. 현장에서 기둥은 "C-4" 처럼 이름으로 불린다.
    const tagY = Math.min(shaftTop - 0.2, 1.8);
    if (tagY > bandY + bandHeight / 2 + 0.15) {
      const tagW = Math.min(0.2, size * 0.7);
      const faceZ = profile === 'h' ? web / 2 : half;
      mesh.material('paint');
      mesh.box(tagW, tagW * 0.6, 0.006, {at: [0, tagY, faceZ + 0.004]});
      mesh.material('accent');
      mesh.box(tagW, tagW * 0.12, 0.008, {at: [0, tagY + tagW * 0.24, faceZ + 0.005]});
    }

    return mesh.finish();
  },
};

export default structuralColumn;
