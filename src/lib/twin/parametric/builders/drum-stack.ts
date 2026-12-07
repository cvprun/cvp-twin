import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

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
      const palletL = 1.2;
      const palletW = 1;
      const boardT = 0.022;
      const blockH = palletH - boardT * 2;
      mesh.material('frame');
      for (let i = 0; i < 5; i++) {
        const x = -palletL / 2 + 0.07 + (i * (palletL - 0.14)) / 4;
        mesh.box(0.12, boardT, palletW, {at: [x, palletH - boardT / 2, 0]});
      }
      for (const z of [-(palletW / 2 - 0.06), 0, palletW / 2 - 0.06]) {
        mesh.box(palletL, boardT, 0.12, {at: [0, boardT / 2, z]});
      }
      mesh.material('accent');
      for (const z of [-(palletW / 2 - 0.06), 0, palletW / 2 - 0.06]) {
        for (const x of [-(palletL / 2 - 0.07), 0, palletL / 2 - 0.07]) {
          mesh.box(0.14, blockH, 0.11, {at: [x, boardT + blockH / 2, z]});
        }
      }
    }

    // 팔레트 한 장에 넉 통, 넘치면 위로 쌓는다.
    for (let i = 0; i < count; i++) {
      const level = Math.floor(i / 4);
      const slot = i % 4;
      const x = ((slot % 2) - 0.5) * spacing;
      const z = (Math.floor(slot / 2) - 0.5) * spacing;
      const y0 = palletH + level * h;

      mesh.material('accent');
      mesh.cylinder(r, r, h, {at: [x, y0 + h / 2, z], segments: 18});
      // 롤링 후프 두 줄 — 드럼을 굴려 옮길 때 닿는 부분이라 실물에 반드시 있고,
      // 이것이 없으면 단순한 원통이다.
      mesh.material('metal');
      for (const t of [0.33, 0.67]) {
        mesh.cylinder(r + 0.012, r + 0.012, 0.045, {
          at: [x, y0 + h * t, z],
          segments: 18,
          caps: false,
        });
      }
      // 뚜껑 링과 마개.
      mesh.cylinder(r + 0.008, r + 0.008, 0.03, {
        at: [x, y0 + h - 0.015, z],
        segments: 18,
      });
      mesh.material('warning');
      mesh.cylinder(0.035, 0.035, 0.02, {
        at: [x + r * 0.5, y0 + h + 0.005, z],
        segments: 8,
      });
    }

    return mesh.finish();
  },
};

export default drumStack;
