import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 호퍼 / 피더.
 *
 * 위가 넓고 아래가 좁은 깔때기 — 벌크 자재가 컨베이어·믹서로 떨어지는 자리다.
 *
 * 깔때기를 **쐐기형**(두 면만 기울고 배출구가 슬롯)으로 만든다. 사각뿔은
 * 네 면이 전부 기울어 MeshBuilder 의 평면 파트로는 모서리가 벌어지고, 4 분할
 * 원뿔로 흉내 내면 법선이 방사형이라 평면이 둥글게 셰이딩된다. 쐐기형은 실제
 * 공장 호퍼의 표준형 중 하나이며 압출 한 번으로 정확히 떨어진다. 원형이
 * 필요하면 탱크 빌더(storage-tank)가 이미 있다.
 */
const hopper: ParametricBuilder = {
  id: 'hopper',
  nameKey: 'hopper',
  category: 'storage',
  tags: ['hopper', 'feeder', 'bulk', 'funnel', 'silo'],
  params: {
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 1.4,
      min: 0.6,
      max: 3,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 1.8,
      min: 0.8,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    outlet: {
      kind: 'number',
      labelKey: 'outlet',
      default: 0.3,
      min: 0.1,
      max: 1,
      step: 0.05,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const width = num(params.width, 1.4);
    const height = num(params.height, 1.8);
    // 배출구가 입구보다 넓으면 깔때기가 뒤집힌다. 상한을 입구의 절반으로 자른다.
    const outlet = Math.min(num(params.outlet, 0.3), width * 0.5);

    const legH = height * 0.3;
    const coneH = height * 0.42;
    const bodyH = height - legH - coneH;
    const hw = width / 2;
    const ho = outlet / 2;

    const mesh = new MeshBuilder();

    // 다리 넷 — 배출구 아래로 컨베이어가 지나가야 하므로 안쪽이 비어야 한다.
    mesh.material('frame');
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) {
        mesh.box(0.08, legH, 0.08, {
          at: [sx * (hw - 0.06), legH / 2, sz * (hw - 0.06)],
        });
        mesh.material('metal');
        mesh.box(0.16, 0.02, 0.16, {
          at: [sx * (hw - 0.06), 0.01, sz * (hw - 0.06)],
        });
        mesh.material('frame');
      }
    }
    // 다리를 묶는 가새.
    mesh.material('metal');
    for (const sz of [1, -1]) {
      mesh.box(width - 0.12, 0.05, 0.05, {at: [0, legH * 0.45, sz * (hw - 0.06)]});
    }
    for (const sx of [1, -1]) {
      mesh.box(0.05, 0.05, width - 0.22, {at: [sx * (hw - 0.06), legH * 0.45, 0]});
    }

    // 깔때기 — 사다리꼴 단면을 Z 로 통째 압출한 쐐기. 배출구는 Z 방향 슬롯이다.
    mesh.material('accent');
    mesh.extrude(
      [
        [-ho, -coneH / 2],
        [ho, -coneH / 2],
        [hw, coneH / 2],
        [-hw, coneH / 2],
      ],
      width,
      {at: [0, legH + coneH / 2, 0]}
    );

    // 위 몸통(스트레이트 섹션)과 보강 링.
    mesh.box(width, bodyH, width, {
      at: [0, legH + coneH + bodyH / 2, 0],
    });
    mesh.material('metal');
    for (const y of [legH + coneH + 0.06, height - 0.06]) {
      for (const sz of [1, -1]) {
        mesh.box(width + 0.03, 0.06, 0.03, {at: [0, y, sz * (hw + 0.015)]});
      }
      for (const sx of [1, -1]) {
        mesh.box(0.03, 0.06, width + 0.03, {at: [sx * (hw + 0.015), y, 0]});
      }
    }

    // 배출 슈트와 슬라이드 게이트 — 호퍼가 "닫을 수 있는" 물건임을 보여 준다.
    // 게이트가 슬롯을 가로질러 빠져나오는 방향이 +X 다.
    mesh.material('metal');
    mesh.box(outlet, legH * 0.35, width * 0.92, {
      at: [0, legH - (legH * 0.35) / 2, 0],
    });
    mesh.material('warning');
    mesh.box(outlet + 0.22, 0.04, width * 0.5, {
      at: [outlet * 0.5, legH * 0.72, 0],
    });

    return mesh.finish();
  },
};

export default hopper;
