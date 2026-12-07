import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {euroPallet} from '@/lib/twin/parametric/builders/pallet';
import {bool, int} from '@/lib/twin/parametric/builders/shared';

/**
 * 200 L 드럼(팔레트 적재).
 *
 * 드럼은 규격이라 치수를 열지 않고 개수와 팔레트 유무만 고른다. 개수는
 * 팔레트 한 장에 넉 통이 실제 배치라, 그 이상은 단을 올린다.
 */
const drumStack: ParametricBuilder = {
  id: 'drum-stack',
  nameKey: 'drumStack',
  category: 'storage',
  tags: ['drum', 'barrel', 'chemical', 'oil', 'goods'],
  params: {
    count: {kind: 'integer', labelKey: 'count', default: 4, min: 1, max: 8},
    withPallet: {kind: 'boolean', labelKey: 'withPallet', default: true},
  },
  build(params: ParamValues) {
    const count = Math.min(8, int(params.count, 4));
    const withPallet = bool(params.withPallet, true);

    // 표준 강재 드럼: 지름 0.585 m · 높이 0.88 m.
    const r = 0.2925;
    const h = 0.88;
    const palletH = withPallet ? 0.144 : 0;
    const spacing = r * 2 + 0.02;

    const mesh = new MeshBuilder();

    if (withPallet) {
      // 드럼은 1200 × 1000 산업용 팔레트에 넉 통이 실린다.
      euroPallet(mesh, {length: 1.2, width: 1, height: palletH, deckBoards: 7});
    }

    // 드럼 단면(반지름, 높이). 아래 · 위 말아 접은 테두리(chime), 몸통의 굴림띠 두 줄, 테두리보다 낮게 들어간
    // 뚜껑까지 한 번의 회전체로 만든다 — 원통 몇 개를 겹치면 이음매마다 빛이 끊겨 장난감처럼 보인다.
    const body = r - 0.006;
    const hoop = (y: number): [number, number][] => [
      [body, y - 0.024],
      [r + 0.008, y],
      [body, y + 0.024],
    ];
    const profile: [number, number][] = [
      [0, 0.004],
      [r - 0.01, 0],
      [r, 0.012],
      [body, 0.03],
      ...hoop(h * 0.33),
      ...hoop(h * 0.67),
      [body, h - 0.03],
      [r, h - 0.012],
      [r - 0.008, h],
      [r - 0.022, h - 0.012],
      [0, h - 0.012],
    ];

    // 팔레트 한 장에 넉 통, 넘치면 위로 쌓는다.
    for (let i = 0; i < count; i++) {
      const level = Math.floor(i / 4);
      const slot = i % 4;
      const x = ((slot % 2) - 0.5) * spacing;
      const z = (Math.floor(slot / 2) - 0.5) * spacing;
      const y0 = palletH + level * h;

      mesh.lathe(profile, {
        at: [x, y0, z],
        segments: 16,
        crease: 70,
        material: 'accent',
      });

      // 뚜껑 마개 둘(2" 주입구 · ¾" 통기구) — 가장자리 가까이, 서로 마주 보게 놓는 것이 규격이다.
      // 드럼마다 바깥쪽을 보게 돌려 마개가 위에서 내려다볼 때 보이게 한다.
      const out = Math.atan2(z, x);
      const lid = y0 + h - 0.012;
      for (const [d, rr] of [
        [r * 0.62, 0.032],
        [-r * 0.62, 0.02],
      ] as const) {
        mesh.cylinder(rr, rr, 0.016, {
          at: [x + Math.cos(out) * d, lid + 0.008, z + Math.sin(out) * d],
          segments: 8,
          material: 'steel',
        });
      }
      // 위험물 표지 — 바깥쪽 몸통에 마름모 라벨 하나. 곡면에 붙는 평판이라 작게 잡아 뜨는 틈을 줄인다.
      mesh.box(0.09, 0.09, 0.003, {
        at: [
          x + Math.cos(out) * (body + 0.002),
          y0 + h * 0.5,
          z + Math.sin(out) * (body + 0.002),
        ],
        rotation: {y: Math.PI / 2 - out, z: Math.PI / 4},
        material: 'paint',
      });
    }

    return mesh.finish();
  },
};

export default drumStack;
