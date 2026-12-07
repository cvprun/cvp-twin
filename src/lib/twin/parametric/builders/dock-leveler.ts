import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 도크 레벨러.
 *
 * 창고 바닥과 트럭 적재함 바닥의 높이 차를 메우는 경첩 램프다. +X 가 트럭 쪽,
 * −X 가 창고 안쪽이고, 힌지는 창고 쪽 끝에 있다 — 그래서 램프를 들면 바깥
 * 끝이 올라간다.
 *
 * **피트 매립형이 아니라 도크 면 장착형(EOD)** 으로 만든다. 씬의 좌표 규약은
 * "설비는 y = 0 위"라 바닥에 파인 자리를 표현할 방법이 없는데, 피트를 파 내려
 * 그리면 에디터의 바닥 앉히기·스냅이 전부 어긋난다. EOD 는 실제로 팔리는
 * 제품군이고, 얕은 프레임 위에 힌지가 앉는 형상이 그 사실을 그대로 보여 준다.
 */
/**
 * 데크 위에 눕힌 판의 회전 — 판을 바닥에 눕히고(Rx −90°) 데크 기울기(Rz)만큼 든 것을 빌더의 회전 순서
 * (Ry·Rx·Rz)로 다시 풀어 낸다. 압출은 XY 단면을 Z 로 밀기 때문에, 사선 줄무늬처럼 데크 면 위에 그려야 하는
 * 단면은 이 회전으로 눕힌다.
 */
function flatOnDeck(angle: number): {x: number; y: number; z: number} {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  // M = Rz(angle) · Rx(−90°). 열이 각각 로컬 X · Y · Z 의 월드 방향이다.
  const m = [
    [c, 0, -s],
    [s, 0, c],
    [0, -1, 0],
  ];
  const x = Math.asin(Math.max(-1, Math.min(1, -m[1][2])));
  return {x, y: Math.atan2(m[0][2], m[2][2]), z: Math.atan2(m[1][0], m[1][1])};
}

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

const dockLeveler: ParametricBuilder = {
  id: 'dock-leveler',
  nameKey: 'dockLeveler',
  category: 'infrastructure',
  tags: ['dock', 'leveler', 'ramp', 'loading', 'warehouse'],
  anim: [{name: 'ramp', kind: 'lift'}],
  params: {
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 2,
      min: 1.5,
      max: 3,
      step: 0.1,
      unit: 'm',
    },
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 2.5,
      min: 1.5,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    ramp: {
      kind: 'number',
      labelKey: 'ramp',
      default: 0,
      min: 0,
      max: 1,
      step: 0.01,
    },
  },
  build(params: ParamValues) {
    const width = num(params.width, 2);
    const length = num(params.length, 2.5);
    const ramp = Math.min(1, Math.max(0, num(params.ramp, 0)));

    const hx = length / 2;
    const hz = width / 2;
    // 힌지가 앉는 프레임 높이. 도크 면에 볼트로 붙는 부분이다.
    const frameH = 0.16;
    const deckT = 0.06;
    // 최대 상승각은 실물 규격에서 12.5 % 남짓이다. 그보다 세우면 지게차가
    // 못 올라가고, 화면에서도 램프가 아니라 벽처럼 보인다.
    const maxRise = length * 0.16;
    const rise = ramp * maxRise;
    const angle = Math.atan2(rise, length);
    const deckLen = Math.hypot(length, rise);

    const mesh = new MeshBuilder();
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const hingeY = frameH;
    /** 데크 윗면 위의 점. 힌지(−X 끝)에서 데크를 따라 `along` 만큼, 윗면에서 `up` 만큼. */
    const onDeck = (along: number, up: number, z: number): Vec3 => [
      -hx + cos * along - sin * up,
      hingeY + sin * along + cos * up,
      z,
    ];

    // 도크 면에 붙는 프레임 — 힌지를 받치고 양옆을 감싼다.
    mesh.material('steel');
    mesh.box(length * 0.5, frameH, width + 0.16, {
      at: [-hx + length * 0.25, frameH / 2, 0],
    });
    mesh.material('frame');
    for (const z of [hz + 0.06, -(hz + 0.06)]) {
      mesh.box(length, frameH * 0.8, 0.08, {at: [0, frameH * 0.4, z]});
    }

    // 유압 실린더 — 프레임 바닥에서 데크 밑면으로. 램프를 들면 드러나 무엇이 데크를 미는지 보인다.
    {
      const base: Vec3 = [-hx + length * 0.32, 0.035, 0];
      const head = onDeck(length * 0.72, -deckT - 0.01, 0);
      const mid: Vec3 = [
        base[0] + (head[0] - base[0]) * 0.55,
        base[1] + (head[1] - base[1]) * 0.55,
        0,
      ];
      mesh.cylinderBetween(base, mid, 0.035, {material: 'steel', segments: 10});
      mesh.cylinderBetween(mid, head, 0.018, {material: 'chrome', segments: 8});
    }

    // 데크 — 힌지(−X, y = frameH)를 중심으로 들린다. box 의 Rz 가 +X 를 들어
    // 올리므로 각도를 그대로 준다. 짙은 무늬강판이다.
    mesh.material('steel');
    mesh.box(deckLen, deckT, width, {
      at: [0, hingeY + rise / 2 - deckT / 2, 0],
      rotation: {z: angle},
    });
    // 무늬강판의 돌기 — 가로 · 세로 돌기를 번갈아 놓는다. 이것이 없으면 평범한 철판이다.
    mesh.material('metal');
    const cols = Math.max(3, Math.round(deckLen / 0.4));
    const rows = Math.max(3, Math.round((width - 0.3) / 0.4));
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const along = (deckLen * (i + 0.5)) / cols;
        const z = -(width - 0.3) / 2 + ((width - 0.3) * (j + 0.5)) / rows;
        const across = (i + j) % 2 === 0;
        mesh.box(across ? 0.03 : 0.12, 0.008, across ? 0.12 : 0.03, {
          at: onDeck(along, 0.004, z),
          rotation: {z: angle},
        });
      }
    }
    // 데크 양 가장자리의 경고 띠 — 노랑 바탕에 검은 사선. 발이 데크 밖으로 나가는 자리다.
    const stripW = 0.1;
    const pitch = 0.12;
    const tilt = flatOnDeck(angle);
    for (const side of [1, -1]) {
      const z = side * (hz - stripW / 2 - 0.01);
      mesh.box(deckLen - 0.02, 0.004, stripW, {
        at: onDeck(deckLen / 2, 0.002, z),
        rotation: {z: angle},
        material: 'warning',
      });
      // 단면은 (데크를 따라, 폭 방향 −Z) 평면의 평행사변형이다.
      const [u0, u1] = [0.02, deckLen - 0.02];
      for (let start = u0 - stripW; start < u1; start += pitch * 2) {
        const poly: [number, number][] = [
          [start, -stripW / 2 + 0.001],
          [start + pitch, -stripW / 2 + 0.001],
          [start + pitch + stripW, stripW / 2 - 0.001],
          [start + stripW, stripW / 2 - 0.001],
        ];
        const clipped = clipU(poly, u0, u1);
        if (clipped.length >= 3) {
          mesh.extrude(clipped, 0.006, {
            at: onDeck(0, 0.002, z),
            rotation: tilt,
            material: 'rubber',
          });
        }
      }
    }

    // 힌지 — 창고 쪽 끝. 데크가 어디를 축으로 도는지 보여 주는 파트다. 프레임 쪽 · 데크 쪽 너클이 번갈아 물린다.
    const knuckles = Math.max(5, Math.round(width / 0.3));
    const knuckleL = (width * 0.9) / knuckles;
    for (let i = 0; i < knuckles; i++) {
      const z = -width * 0.45 + knuckleL * (i + 0.5);
      mesh.cylinder(0.05, 0.05, knuckleL - 0.01, {
        at: [-hx + 0.03, hingeY - deckT / 2, z],
        rotation: {x: Math.PI / 2},
        segments: 10,
        material: i % 2 === 0 ? 'metal' : 'steel',
      });
    }

    // 립 — 데크 앞끝에서 트럭 바닥으로 넘어가는 혀. 램프를 들면 함께 펴진다. 트럭 바닥에 닿는 노란 판이다.
    const lipLen = 0.4;
    const lipAngle = angle * 0.35;
    mesh.material('warning');
    mesh.box(lipLen, deckT * 0.8, width * 0.94, {
      at: [
        hx + (Math.cos(lipAngle) * lipLen) / 2,
        hingeY + rise + (Math.sin(lipAngle) * lipLen) / 2 - deckT / 2,
        0,
      ],
      rotation: {z: lipAngle},
    });
    // 립 힌지 — 데크 앞끝의 가로 봉.
    mesh.cylinder(0.025, 0.025, width * 0.94, {
      at: [hx + 0.005, hingeY + rise - deckT * 0.6, 0],
      rotation: {x: Math.PI / 2},
      segments: 8,
      material: 'chrome',
    });

    // 측면 토가드 — 데크와 프레임 사이 틈을 막는 쐐기판. 발이 끼는 자리라 실물에도 반드시 있고, 램프를
    // 들수록 앞쪽이 드러나는 틈만큼 높아진다(힌지 쪽은 틈이 없다).
    const guardTop = (x: number) => hingeY + (x + hx) * Math.tan(angle) - deckT * 0.5;
    const [gx0, gx1] = [-hx * 0.96, hx * 0.96];
    const guardBottom = hingeY - 0.06;
    mesh.material('accent');
    for (const z of [hz - 0.02, -(hz - 0.02)]) {
      mesh.extrude(
        [
          [gx0, guardBottom],
          [gx1, guardBottom],
          [gx1, guardTop(gx1)],
          [gx0, guardTop(gx0)],
        ],
        0.04,
        {at: [0, 0, z]}
      );
    }

    return mesh.finish();
  },
};

export default dockLeveler;
