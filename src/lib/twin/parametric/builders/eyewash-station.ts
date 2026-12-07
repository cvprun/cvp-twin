import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool} from '@/lib/twin/parametric/builders/shared';

/**
 * 세안 · 비상 샤워 스테이션 — 아연도 배관 기둥, 스테인리스 세안 볼과 노란 밀대, 노란 샤워 헤드와 당김 손잡이,
 * 초록 표지.
 *
 * 화학물질을 다루는 구역에서 10초 안에 닿아야 하는 설비다 — 그 "10초"가 배치
 * 검토의 기준이라, 씬에서 눈에 띄는 것이 이 에셋의 일이다. 그래서 사람이 손을 대는 곳(밀대 · 샤워 헤드 ·
 * 당김 손잡이)은 노랑, 표지는 초록 바탕에 흰 십자로 두고, 배관은 무채색으로 물러나게 한다.
 */
const eyewashStation: ParametricBuilder = {
  id: 'eyewash-station',
  nameKey: 'eyewashStation',
  category: 'prop',
  tags: ['eyewash', 'shower', 'safety', 'emergency', 'chemical'],
  params: {
    shower: {kind: 'boolean', labelKey: 'shower', default: true},
  },
  build(params: ParamValues) {
    const withShower = bool(params.shower, true);

    const poleR = 0.035;
    const bowlY = 0.95;
    const bowlX = 0.2;
    const showerY = 2.2;
    const signY = bowlY + 0.55;
    // 샤워가 없으면 기둥은 표지 윗단까지만 선다 — 표지가 허공에 뜨지 않게.
    const height = withShower ? showerY : signY + 0.17;

    const mesh = new MeshBuilder();

    // 바닥 마킹 — 앞을 비워 두어야 하는 자리. 테두리만 바닥 위 1 mm 에 긋는다.
    mesh.material('warning');
    for (const s of [-1, 1]) {
      mesh.box(1.06, 0.004, 0.06, {at: [0.25, 0.002, s * 0.5]});
      mesh.box(0.06, 0.004, 0.94, {at: [0.25 + s * 0.5, 0.002, 0]});
    }

    // 바닥 플랜지와 기둥.
    mesh.lathe(
      [
        [0.15, 0],
        [0.15, 0.018],
        [0.11, 0.03],
        [poleR + 0.012, 0.04],
        [poleR + 0.012, 0.09],
      ],
      {segments: 16, crease: 30, material: 'steel'}
    );
    mesh.material('metal');
    // 샤워 암의 높이와 엘보 반지름. 엘보 바깥이 정확히 showerY 에 닿게 둔다.
    const armY = showerY - poleR * 0.95 - 0.001;
    const bend = 0.04;
    const poleTop = withShower ? armY - bend : height - 0.02;
    mesh.cylinder(poleR, poleR, poleTop, {
      at: [0, poleTop / 2, 0],
      segments: 12,
      caps: false,
    });

    // 세안 볼 — 기둥에서 가지 친 공급관이 받친다. 볼은 안쪽 면까지 감아 위에서 봐도 그릇으로 읽힌다.
    mesh.cylinder(poleR + 0.008, poleR + 0.008, 0.09, {
      at: [0, bowlY - 0.11, 0],
      segments: 12,
    });
    mesh.cylinderBetween([0, bowlY - 0.11, 0], [bowlX, bowlY - 0.11, 0], 0.018, {
      segments: 10,
    });
    // 배수관 — 볼 밑에서 바닥으로 내려간다.
    mesh.cylinder(0.016, 0.016, bowlY - 0.1, {
      at: [bowlX, (bowlY - 0.1) / 2, 0],
      segments: 8,
      caps: false,
    });
    mesh.lathe(
      [
        [0.03, bowlY - 0.12],
        [0.09, bowlY - 0.07],
        [0.165, bowlY - 0.01],
        [0.185, bowlY + 0.035],
        [0.185, bowlY + 0.05],
        [0.172, bowlY + 0.05],
        [0.152, bowlY + 0.01],
        [0.08, bowlY - 0.04],
        [0, bowlY - 0.05],
      ],
      {at: [bowlX, 0, 0], segments: 20, crease: 40, material: 'chrome'}
    );
    // 노즐 둘과 먼지 덮개(노랑) — 물이 나오면 덮개가 튀어 오른다.
    for (const dz of [0.055, -0.055]) {
      mesh.cylinder(0.012, 0.014, 0.06, {
        at: [bowlX, bowlY - 0.02, dz],
        segments: 8,
        material: 'chrome',
      });
      mesh.lathe(
        [
          [0.028, bowlY + 0.01],
          [0.03, bowlY + 0.03],
          [0.018, bowlY + 0.045],
          [0, bowlY + 0.048],
        ],
        {at: [bowlX, 0, dz], segments: 12, material: 'warning'}
      );
    }
    // 밀대 — 밀면 물이 나오는 판. 이 큰 노란 손잡이가 비상 설비의 표식이다.
    mesh.cylinderBetween(
      [bowlX + 0.17, bowlY - 0.06, 0],
      [0.42, bowlY - 0.02, 0],
      0.01,
      {
        segments: 8,
        material: 'chrome',
      }
    );
    mesh.bevelBox(0.04, 0.14, 0.32, {
      at: [0.44, bowlY + 0.01, 0],
      bevel: 0.012,
      material: 'warning',
    });

    if (withShower) {
      // 샤워 암 — 기둥 꼭대기의 엘보에서 앞으로 뻗는다.
      mesh.torus(bend, poleR * 0.95, {
        at: [bend, armY - bend, 0],
        rotation: {x: -Math.PI / 2, y: Math.PI},
        arc: 90,
        segments: 6,
        tubeSegments: 12,
      });
      mesh.cylinderBetween([bend, armY, 0], [0.32, armY, 0], poleR * 0.95, {
        segments: 12,
      });
      mesh.sphere(poleR * 1.05, {at: [0.32, armY, 0], segments: 12, rings: 6});

      // 샤워 헤드 — 노란 우산꼴. 위에서 내려다봐도 넓은 원반이 보여야 샤워로 읽힌다.
      mesh.lathe(
        [
          [0, armY - 0.135],
          [0.148, armY - 0.14],
          [0.15, armY - 0.125],
          [0.12, armY - 0.1],
          [0.035, armY - 0.06],
          [0.03, armY - 0.02],
        ],
        {at: [0.32, 0, 0], segments: 20, crease: 35, material: 'warning'}
      );

      // 당김 손잡이 — 암의 밸브에서 늘어진 봉 끝의 노란 삼각 고리.
      const valveX = 0.17;
      mesh.box(0.06, 0.05, 0.05, {at: [valveX, armY - 0.035, 0], material: 'chrome'});
      const handleY = showerY - 0.95;
      mesh.cylinder(0.007, 0.007, armY - 0.06 - handleY, {
        at: [valveX, (armY - 0.06 + handleY) / 2, 0],
        segments: 6,
        caps: false,
        material: 'chrome',
      });
      mesh.material('warning');
      const ring: [number, number, number][] = [
        [valveX, handleY, 0],
        [valveX - 0.07, handleY - 0.12, 0],
        [valveX + 0.07, handleY - 0.12, 0],
      ];
      for (let k = 0; k < 3; k++) {
        mesh.beam(ring[k], ring[(k + 1) % 3], 0.018);
      }
    } else {
      mesh.lathe(
        [
          [poleR + 0.006, poleTop],
          [poleR + 0.006, height - 0.008],
          [0, height],
        ],
        {segments: 12, material: 'metal'}
      );
    }

    // 표지 — 초록 바탕에 흰 십자와 눈. 기둥에 집게로 물린 깃발형이라 앞뒤 어느 쪽에서도 보인다.
    const signX = -0.215;
    mesh.material('metal');
    for (const dy of [-0.12, 0.12]) {
      mesh.box(0.06, 0.03, 0.03, {at: [-poleR - 0.012, signY + dy, 0]});
    }
    mesh.bevelBox(0.36, 0.36, 0.014, {
      at: [signX, signY, 0],
      bevel: 0.006,
      material: 'foliage',
    });
    mesh.material('paint');
    for (const s of [-1, 1]) {
      const z = s * 0.0075;
      mesh.box(0.2, 0.06, 0.002, {at: [signX, signY + 0.02, z]});
      mesh.box(0.06, 0.2, 0.002, {at: [signX, signY + 0.02, z]});
      mesh.box(0.24, 0.024, 0.002, {at: [signX, signY - 0.135, z]});
    }

    return mesh.finish();
  },
};

export default eyewashStation;
