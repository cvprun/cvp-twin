import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 기둥 격자 상한. 간격 하한(1m)과 평면 상한(20m)이 만나면 기둥만 400 개가 되어
 * 데크 하나가 씬 전체의 정점 예산을 소진한다. 그 조합에서는 격자를 성기게 그린다 —
 * 그 거리에서 기둥 몇 개 차이는 안 보이고, 탭이 멈추는 것은 보인다.
 */
const MAX_COLUMNS_X = 11;
const MAX_COLUMNS_Z = 7;
/** 기둥 밑판에 앵커 볼트까지 그리는 기둥 수 상한. 그보다 많으면 볼트는 점 하나도 안 되는 거리에서 본다. */
const BOLTED_COLUMNS = 24;

/**
 * 메자닌(중층 데크). 각관 기둥 위에 H 형강 주 보 · 채널 장선 · 데크판이 얹히고, 둘레에 노란 강관 난간과
 * 발끝막이를 두른다.
 *
 * `height` 는 사람이 서는 데크 상면이다. 구조 하단이 아니라 상면을 기준으로 잡아야
 * 계단(`stair-flight`)의 rise 와 같은 값을 넣는 것만으로 두 에셋이 맞물린다.
 */
const mezzanine: ParametricBuilder = {
  id: 'mezzanine',
  nameKey: 'mezzanine',
  category: 'infrastructure',
  tags: ['mezzanine', 'platform', 'deck', 'level'],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 6,
      min: 1,
      max: 20,
      step: 0.1,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 4,
      min: 1,
      max: 20,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 3,
      min: 1,
      max: 8,
      step: 0.1,
      unit: 'm',
    },
    railing: {kind: 'boolean', labelKey: 'railing', default: true},
    columnSpacing: {
      kind: 'number',
      labelKey: 'columnSpacing',
      default: 3,
      min: 1,
      max: 6,
      step: 0.1,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const length = num(params.length, 6);
    const width = num(params.width, 4);
    const height = num(params.height, 3);
    const railing = bool(params.railing, true);
    const spacing = num(params.columnSpacing, 3);

    const mesh = new MeshBuilder();
    const deck = 0.05;
    const joistDepth = 0.14;
    const beamDepth = 0.26;
    const joistY = height - deck - joistDepth / 2;
    const beamTop = height - deck - joistDepth;
    const beamY = beamTop - beamDepth / 2;
    const columnTop = Math.max(0.2, beamTop - beamDepth);
    const column = 0.14;

    // 데크판 — 1.2 m 모듈 판을 깔고 이음매에 얇은 줄눈을 남긴다. 한 장짜리 판이면 축척이 읽히지 않는다.
    mesh.material('floor').box(length, deck, width, {at: [0, height - deck / 2, 0]});
    const seams = Math.min(16, Math.max(0, Math.round(length / 1.2) - 1));
    mesh.material('steel');
    for (let i = 1; i <= seams; i++) {
      const x = -length / 2 + (length * i) / (seams + 1);
      mesh.box(0.012, 0.003, width - 0.12, {at: [x, height + 0.0015, 0]});
    }

    // 기둥은 데크 가장자리에서 조금 들여 세운다. 모서리에 정확히 맞추면 데크가 기둥
    // 위에 얹힌 것이 아니라 기둥에 매달린 것처럼 읽힌다.
    const inset = Math.min(0.3, Math.min(length, width) * 0.15);
    const spanX = Math.max(0.2, length - inset * 2);
    const spanZ = Math.max(0.2, width - inset * 2);
    const step = Math.max(spacing, 0.5);
    const nx = Math.max(2, Math.min(MAX_COLUMNS_X, Math.round(spanX / step) + 1));
    const nz = Math.max(2, Math.min(MAX_COLUMNS_Z, Math.round(spanZ / step) + 1));
    const xs = Array.from({length: nx}, (_, i) => -spanX / 2 + (spanX * i) / (nx - 1));
    const zs = Array.from({length: nz}, (_, i) => -spanZ / 2 + (spanZ * i) / (nz - 1));

    // 기둥 — 각관 샤프트, 보를 받는 캡 플레이트, 바닥의 밑판과 앵커 볼트.
    const bolted = nx * nz <= BOLTED_COLUMNS;
    for (const x of xs) {
      for (const z of zs) {
        mesh.box(column, columnTop - 0.02, column, {
          at: [x, (columnTop - 0.02) / 2 + 0.02, z],
          material: 'frame',
        });
        mesh.box(column + 0.08, 0.02, 0.2, {
          at: [x, columnTop - 0.01, z],
          material: 'steel',
        });
        mesh.box(0.3, 0.02, 0.3, {at: [x, 0.01, z], material: 'steel'});
        if (bolted) {
          // 대각 두 개만. 네 개를 다 그려도 이 축척에서는 점 둘과 넷이 구분되지 않는다.
          for (const [dx, dz] of [
            [-1, -1],
            [1, 1],
          ]) {
            mesh.cylinder(0.014, 0.014, 0.02, {
              at: [x + dx * 0.11, 0.03, z + dz * 0.11],
              segments: 6,
              material: 'metal',
            });
          }
        }
      }
    }

    // 주 보는 기둥 열을 따라 X 로 흐르는 H 형강(플랜지 둘 + 웨브), 장선은 그 위에 Z 로 흐르는 채널. 두 방향이 다
    // 보여야 데크가 공중에 뜬 판이 아니라 짜인 구조로 읽힌다.
    mesh.material('frame');
    const flangeT = 0.016;
    for (const z of zs) {
      mesh.box(length, flangeT, 0.13, {at: [0, beamTop - flangeT / 2, z]});
      mesh.box(length, flangeT, 0.13, {at: [0, beamTop - beamDepth + flangeT / 2, z]});
      mesh.box(length, beamDepth - flangeT * 2, 0.01, {at: [0, beamY, z]});
    }
    mesh.material('steel');
    const joists = Math.max(2, Math.min(18, Math.round(length / 1.2) + 1));
    const joistSpan = Math.max(0.1, length - 0.08);
    for (let i = 0; i < joists; i++) {
      const x = -joistSpan / 2 + (joistSpan * i) / (joists - 1);
      mesh.box(0.012, joistDepth, width, {at: [x, joistY, 0]});
      // 채널 플랜지 — 아랫단만. 윗단은 데크가 덮는다.
      mesh.box(0.06, 0.01, width, {
        at: [
          x + (i === joists - 1 ? -0.024 : 0.024),
          joistY - joistDepth / 2 + 0.005,
          0,
        ],
      });
    }
    // 둘레 테두리 채널 — 데크 마구리를 덮어 바깥에서 볼 때 층의 두께가 한 줄로 읽힌다.
    mesh.material('frame');
    for (const sz of [1, -1]) {
      mesh.box(length, joistDepth + deck, 0.012, {
        at: [0, height - (joistDepth + deck) / 2, sz * (width / 2 - 0.006)],
      });
    }

    // 무릎 브레이스는 바깥 열에만 건다. 안쪽까지 채워도 실루엣은 그대로고 정점만 는다.
    mesh.material('steel');
    const brace = Math.min(0.9, columnTop * 0.7);
    const reach = brace * Math.SQRT1_2;
    for (const z of [zs[0], zs[nz - 1]]) {
      for (const x of xs) {
        for (const dir of [-1, 1]) {
          // 데크 밖으로 삐져나오는 쪽은 건너뛴다. 발자국(bbox)이 평면 치수보다 커지면
          // 에디터 스냅이 실제보다 넓은 자리를 잡는다.
          if (Math.abs(x + dir * reach) > length / 2 - 0.05) {
            continue;
          }
          mesh.beam(
            [x + dir * column * 0.5, columnTop - reach, z],
            [x + dir * reach, columnTop - 0.01, z],
            0.05,
            {depth: 0.05}
          );
        }
      }
    }

    if (railing) {
      const edgeX = length / 2 - 0.05;
      const edgeZ = width / 2 - 0.05;
      const railH = 1.1;
      const tube = 0.024;

      // 발끝막이 — 공구가 아래로 떨어지는 것을 막는 판. 난간과 항상 한 벌이다.
      mesh.material('frame');
      for (const z of [edgeZ + 0.03, -edgeZ - 0.03]) {
        mesh.box(length - 0.02, 0.12, 0.008, {at: [0, height + 0.06, z]});
      }
      for (const x of [edgeX + 0.03, -edgeX - 0.03]) {
        mesh.box(0.008, 0.12, width - 0.04, {at: [x, height + 0.06, 0]});
      }

      // 난간 — 노란 강관 기둥 · 손스침 · 중간대. 회색 구조 속에서 층 경계가 먼저 읽힌다.
      mesh.material('warning');
      const postsX = Math.max(2, Math.min(14, Math.round(length / 1.5) + 1));
      const postsZ = Math.max(2, Math.min(14, Math.round(width / 1.5) + 1));
      const post = (x: number, z: number) =>
        mesh.cylinder(tube * 0.9, tube * 0.9, railH - tube, {
          at: [x, height + (railH - tube) / 2, z],
          segments: 8,
          caps: false,
        });
      for (let i = 0; i < postsX; i++) {
        const x = -edgeX + (edgeX * 2 * i) / (postsX - 1);
        for (const z of [edgeZ, -edgeZ]) {
          post(x, z);
        }
      }
      // 모서리 기둥은 X 변에서 이미 세웠다. 겹쳐 세우면 같은 면이 두 번 그려져
      // 카메라가 돌 때 z-fighting 이 번쩍인다.
      for (let i = 1; i < postsZ - 1; i++) {
        const z = -edgeZ + (edgeZ * 2 * i) / (postsZ - 1);
        for (const x of [edgeX, -edgeX]) {
          post(x, z);
        }
      }
      for (const [y, r] of [
        [height + railH - tube, tube],
        [height + railH * 0.5, tube * 0.75],
      ] as const) {
        for (const z of [edgeZ, -edgeZ]) {
          mesh.cylinder(r, r, edgeX * 2, {
            at: [0, y, z],
            rotation: {z: Math.PI / 2},
            segments: 8,
            caps: false,
          });
        }
        for (const x of [edgeX, -edgeX]) {
          mesh.cylinder(r, r, edgeZ * 2, {
            at: [x, y, 0],
            rotation: {x: Math.PI / 2},
            segments: 8,
            caps: false,
          });
        }
      }

      // 허용 하중 표지판 — 앞 난간 가운데. 중층 데크는 바닥 하중이 정해진 구조물이라 현장에 반드시 붙는다.
      if (length > 1.6) {
        // 중간대에 물려 걸린다(아랫단이 관을 덮는다).
        const signZ = edgeZ + tube + 0.004;
        const signY = height + railH * 0.5 + 0.12;
        mesh.box(0.42, 0.28, 0.006, {at: [0, signY, signZ], material: 'paint'});
        mesh.box(0.42, 0.07, 0.008, {
          at: [0, signY + 0.105, signZ],
          material: 'accent',
        });
      }
    }

    return mesh.finish();
  },
};

export default mezzanine;
