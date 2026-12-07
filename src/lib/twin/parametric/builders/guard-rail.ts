import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 통로 방호 가드레일 — 바닥 앵커 플레이트에 선 노란 기둥과 수평 레일.
 *
 * 노랑이 이 설비의 기능 그 자체다. 지게차 운전자는 통로 경계를 색으로만 읽으므로
 * 기둥과 레일은 전부 warning 으로 두고, 검정은 충격을 받아 내는 고무 부품(밑동 부트 ·
 * 레일 커플러 · 머리 캡)에, 강철은 도장하지 않는 앵커 플레이트 · 볼트에만 남긴다.
 * 통로를 따라 수십 구간 이어 놓이므로 원기둥 분할은 16 에서 멈춘다.
 */
const guardRail: ParametricBuilder = {
  id: 'guard-rail',
  nameKey: 'guardRail',
  category: 'infrastructure',
  tags: ['rail', 'barrier', 'safety', 'aisle'],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 4,
      min: 0.5,
      max: 30,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 1.1,
      min: 0.4,
      max: 1.5,
      step: 0.05,
      unit: 'm',
    },
    postSpacing: {
      kind: 'number',
      labelKey: 'postSpacing',
      default: 1.5,
      min: 0.5,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    rails: {kind: 'integer', labelKey: 'rails', default: 2, min: 1, max: 3},
  },
  build(params: ParamValues) {
    const length = num(params.length, 4);
    const height = num(params.height, 1.1);
    const spacing = num(params.postSpacing, 1.5);
    const rails = Math.min(3, int(params.rails, 2));

    const mesh = new MeshBuilder();
    const postRadius = 0.055;
    const plateTop = 0.016;
    const segments = 16;

    // 레일 높이. 위 레일은 기둥 캡 바로 아래, 아래로는 42 cm 이상 벌어지지 않게
    // 묶는다 — 실제 규격이 그렇고, 낮은 기둥에서 레일이 겹쳐 붙는 것도 막는다.
    const topRail = height - 0.12;
    const railGap = Math.min(0.42, (topRail - 0.18) / Math.max(1, rails - 1));
    const railY: number[] = [];
    for (let i = 0; i < rails; i++) {
      railY.push(topRail - i * railGap);
    }

    // 레일은 Y 축 원기둥을 Z 로 90도 눕혀 통로 방향(+X)에 맞춘 것이다.
    mesh.material('warning');
    for (const y of railY) {
      mesh.cylinder(0.045, 0.045, length, {
        at: [0, y, 0],
        rotation: {z: Math.PI / 2},
        segments,
        caps: false,
      });
    }

    // 간격만 보고 세우면 구간 끝이 레일만 튀어나온 채로 끝나므로 양 끝은 고정이다.
    const posts = Math.min(
      20,
      Math.max(2, Math.round(length / Math.max(spacing, 0.5)) + 1)
    );
    for (let i = 0; i < posts; i++) {
      const x = -length / 2 + (length * i) / (posts - 1);

      // 앵커 플레이트와 볼트 머리. 이 물건은 콘크리트에 박혀 충격을 받아 내는
      // 부재라, 발이 없으면 단순히 세워 둔 봉으로 보인다.
      mesh.material('steel');
      mesh.box(0.19, plateTop, 0.19, {at: [x, plateTop / 2, 0]});
      mesh.material('metal');
      for (const dx of [-0.068, 0.068]) {
        for (const dz of [-0.068, 0.068]) {
          mesh.cylinder(0.014, 0.014, 0.014, {
            at: [x + dx, plateTop + 0.007, dz],
            segments: 6,
          });
        }
      }
      // 밑동 부트 — 기둥이 판에 닿는 곳을 감싸 충격을 흩는 고무 칼라.
      mesh.lathe(
        [
          [0.082, plateTop],
          [0.078, plateTop + 0.02],
          [0.062, plateTop + 0.075],
        ],
        {at: [x, 0, 0], segments, material: 'rubber'}
      );

      mesh.material('warning');
      const bodyTop = height - 0.035;
      mesh.cylinder(postRadius, postRadius, bodyTop - plateTop, {
        at: [x, (plateTop + bodyTop) / 2, 0],
        segments,
        caps: false,
      });

      // 커플러 — 레일이 기둥을 지나는 자리를 무는 검은 슬리브.
      mesh.material('rubber');
      for (const y of railY) {
        mesh.cylinder(postRadius + 0.012, postRadius + 0.012, 0.11, {
          at: [x, y, 0],
          segments,
          caps: false,
        });
      }
      // 머리 캡 — 둥근 고무 마개. 실물의 파이프 끝은 열려 있지 않다.
      mesh.lathe(
        [
          [postRadius + 0.006, bodyTop - 0.012],
          [postRadius + 0.006, bodyTop + 0.012],
          [postRadius * 0.7, height - 0.006],
          [0, height],
        ],
        {at: [x, 0, 0], segments}
      );
    }

    return mesh.finish();
  },
};

export default guardRail;
