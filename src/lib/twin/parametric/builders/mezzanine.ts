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

/**
 * 메자닌(중층 데크). 기둥 위에 얹힌 바닥 + 둘레 난간 + 발끝막이.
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
    const beamY = height - deck - joistDepth - beamDepth / 2;
    const columnTop = Math.max(0.2, height - deck - joistDepth - beamDepth);

    mesh.material('floor').box(length, deck, width, {at: [0, height - deck / 2, 0]});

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

    mesh.material('frame');
    for (const x of xs) {
      for (const z of zs) {
        mesh.box(0.14, columnTop, 0.14, {at: [x, columnTop / 2, z]});
      }
    }

    // 주 보는 기둥 열을 따라 X 로, 장선은 그 위에 Z 로 흐른다. 두 방향이 다 보여야
    // 데크가 공중에 뜬 판이 아니라 짜인 구조로 읽힌다.
    for (const z of zs) {
      mesh.box(length, beamDepth, 0.1, {at: [0, beamY, z]});
    }
    const joists = Math.max(2, Math.min(18, Math.round(length / 1.2) + 1));
    const joistSpan = Math.max(0.1, length - 0.08);
    for (let i = 0; i < joists; i++) {
      mesh.box(0.07, joistDepth, width, {
        at: [-joistSpan / 2 + (joistSpan * i) / (joists - 1), joistY, 0],
      });
    }

    // 무릎 브레이스는 바깥 열에만 건다. 안쪽까지 채워도 실루엣은 그대로고 정점만 는다.
    mesh.material('metal');
    const brace = Math.min(0.9, columnTop * 0.7);
    const offset = brace * Math.SQRT1_2 * 0.5;
    for (const z of [zs[0], zs[nz - 1]]) {
      for (const x of xs) {
        for (const dir of [-1, 1]) {
          // 데크 밖으로 삐져나오는 쪽은 건너뛴다. 발자국(bbox)이 평면 치수보다 커지면
          // 에디터 스냅이 실제보다 넓은 자리를 잡는다.
          if (Math.abs(x + dir * offset * 2) > length / 2 - 0.05) {
            continue;
          }
          mesh.box(0.06, brace, 0.06, {
            at: [x + dir * offset, columnTop - offset, z],
            rotation: {z: (-dir * Math.PI) / 4},
          });
        }
      }
    }

    // 베이스 플레이트.
    for (const x of xs) {
      for (const z of zs) {
        mesh.box(0.3, 0.02, 0.3, {at: [x, 0.01, z]});
      }
    }

    if (railing) {
      const edgeX = length / 2 - 0.05;
      const edgeZ = width / 2 - 0.05;

      // 발끝막이. 공구가 아래로 떨어지는 것을 막는 부재라 난간과 항상 한 벌이고,
      // 데크 둘레의 노란 띠가 층 경계를 멀리서도 읽게 한다.
      mesh.material('warning');
      for (const z of [edgeZ, -edgeZ]) {
        mesh.box(length, 0.12, 0.02, {at: [0, height + 0.06, z]});
      }
      for (const x of [edgeX, -edgeX]) {
        mesh.box(0.02, 0.12, width - 0.1, {at: [x, height + 0.06, 0]});
      }

      mesh.material('frame');
      const postsX = Math.max(2, Math.min(14, Math.round(length / 1.5) + 1));
      const postsZ = Math.max(2, Math.min(14, Math.round(width / 1.5) + 1));
      for (let i = 0; i < postsX; i++) {
        const x = -edgeX + (edgeX * 2 * i) / (postsX - 1);
        for (const z of [edgeZ, -edgeZ]) {
          mesh.box(0.05, 1.1, 0.05, {at: [x, height + 0.55, z]});
        }
      }
      // 모서리 기둥은 X 변에서 이미 세웠다. 겹쳐 세우면 같은 면이 두 번 그려져
      // 카메라가 돌 때 z-fighting 이 번쩍인다.
      for (let i = 1; i < postsZ - 1; i++) {
        const z = -edgeZ + (edgeZ * 2 * i) / (postsZ - 1);
        for (const x of [edgeX, -edgeX]) {
          mesh.box(0.05, 1.1, 0.05, {at: [x, height + 0.55, z]});
        }
      }
      for (const y of [height + 1.07, height + 0.55]) {
        for (const z of [edgeZ, -edgeZ]) {
          mesh.box(length, 0.05, 0.05, {at: [0, y, z]});
        }
        for (const x of [edgeX, -edgeX]) {
          mesh.box(0.05, 0.05, width - 0.1, {at: [x, y, 0]});
        }
      }
    }

    return mesh.finish();
  },
};

export default mezzanine;
