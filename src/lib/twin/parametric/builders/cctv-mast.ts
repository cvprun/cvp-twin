import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * CCTV 폴(카메라 마스트) — 콘크리트 기초 위 앵커 플레이트에 선 아연도 테이퍼 폴, 점검구, 접속함, 그리고
 * 클램프 밴드로 문 브래킷 끝의 카메라들.
 *
 * 카메라가 물리적으로 어딘가에 있어야 하고, 그 어딘가가 이 에셋이다. 카메라 여러 대를 한 폴에 다는
 * 것이 현장이라 대수를 파라미터로 열고, 대수만큼 방위를 갈라 배치한다(전부 같은
 * 방향을 보면 폴 하나에 여러 대를 달 이유가 없다). 카메라는 흰 하우징에 검은 렌즈 유리를 앞에 두어
 * 멀리서도 어느 쪽을 보는지가 읽힌다.
 */
const cctvMast: ParametricBuilder = {
  id: 'cctv-mast',
  nameKey: 'cctvMast',
  category: 'sensor',
  tags: ['cctv', 'camera', 'surveillance', 'mast'],
  params: {
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 4.5,
      min: 2.5,
      max: 10,
      step: 0.5,
      unit: 'm',
    },
    cameras: {kind: 'integer', labelKey: 'cameras', default: 2, min: 1, max: 8},
    dome: {kind: 'boolean', labelKey: 'dome', default: false},
  },
  build(params: ParamValues) {
    const height = num(params.height, 4.5);
    const cameras = Math.min(8, int(params.cameras, 2));
    const dome = bool(params.dome, false);

    const poleR = Math.max(0.06, height * 0.018);
    const topR = poleR * 0.82;
    const baseR = poleR * 3.2;
    const baseH = 0.14;
    const armLen = Math.max(0.5, height * 0.14);
    // 기초 위 앵커 플레이트의 윗면. 폴은 여기서 선다.
    const plinthH = 0.1;
    const plateTop = plinthH + 0.02;
    const poleTop = height - 0.02;
    /** 높이 y 에서의 폴 반지름(위로 갈수록 가늘다). */
    const radiusAt = (y: number) =>
      poleR +
      (topR - poleR) * Math.min(1, Math.max(0, (y - plateTop) / (poleTop - plateTop)));

    const mesh = new MeshBuilder();

    // 콘크리트 기초, 앵커 플레이트, 너트를 채운 앵커 볼트 넷.
    mesh.lathe(
      [
        [baseR * 1.1, 0],
        [baseR * 1.1, plinthH - 0.02],
        [baseR * 1.04, plinthH],
        [poleR, plinthH],
      ],
      {segments: 20, crease: 30, material: 'concrete'}
    );
    mesh.bevelBox(baseR * 1.4, plateTop - plinthH, baseR * 1.4, {
      at: [0, (plinthH + plateTop) / 2, 0],
      bevel: 0.006,
      material: 'steel',
    });
    mesh.material('metal');
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const [bx, bz] = [Math.cos(a) * baseR * 0.75, Math.sin(a) * baseR * 0.75];
      mesh.cylinder(0.022, 0.022, 0.02, {at: [bx, plateTop + 0.01, bz], segments: 6});
      mesh.cylinder(0.011, 0.011, baseH + 0.04 - plateTop, {
        at: [bx, (baseH + 0.04 + plateTop) / 2, bz],
        segments: 6,
      });
    }

    // 폴 — 위로 갈수록 가늘어지는 아연도 강관. 밑동의 칼라와 점검구, 꼭대기의 둥근 마개.
    mesh.cylinder(topR, poleR, poleTop - plateTop, {
      at: [0, (plateTop + poleTop) / 2, 0],
      segments: 16,
      caps: false,
    });
    mesh.cylinder(poleR + 0.012, poleR + 0.02, 0.06, {
      at: [0, plateTop + 0.03, 0],
      segments: 16,
      material: 'steel',
    });
    mesh.bevelBox(poleR * 0.9, 0.24, 0.012, {
      at: [0, 0.55, radiusAt(0.55) - 0.002],
      bevel: 0.004,
      material: 'steel',
    });
    mesh.lathe(
      [
        [topR + 0.008, poleTop - 0.01],
        [topR + 0.008, poleTop + 0.006],
        [topR * 0.55, height - 0.003],
        [0, height],
      ],
      {segments: 16, crease: 40, material: 'steel'}
    );

    // 접속함 — 폴 아래쪽에 붙는다. 전원·네트워크가 여기로 들어오고, 전선관이 기초로 내려간다.
    const boxX = poleR + 0.13;
    mesh.bevelBox(0.26, 0.36, 0.18, {
      at: [boxX, 1.1, 0],
      bevel: 0.012,
      material: 'housing',
    });
    mesh.box(0.008, 0.3, 0.012, {at: [boxX - 0.1, 1.1, 0.093], material: 'steel'});
    mesh.box(0.012, 0.012, 0.006, {at: [boxX + 0.08, 1.23, 0.092], material: 'led'});
    mesh.box(0.08, 0.02, 0.07, {at: [poleR + 0.0, 1.1, 0], material: 'steel'});
    mesh.cylinder(0.018, 0.018, 1.1 - 0.18 - plateTop, {
      at: [boxX, (1.1 - 0.18 + plateTop) / 2, 0],
      segments: 8,
      caps: false,
      material: 'rubber',
    });

    // 카메라 — 방위를 고르게 갈라 단다. 폴 하나에 여러 대를 다는 이유가
    // "여러 방향을 본다"이므로, 각도를 나누는 것이 이 배치의 전부다.
    const look = 0.22;
    for (let i = 0; i < cameras; i++) {
      const yaw = (i / cameras) * Math.PI * 2;
      const y = height - 0.25 - i * (armLen * 0.35);
      const dir: [number, number, number] = [Math.cos(yaw), 0, -Math.sin(yaw)];
      const reach = poleR + armLen;
      const tip: [number, number, number] = [dir[0] * reach, y, dir[2] * reach];

      // 클램프 밴드와 브래킷 암. 밴드가 있어야 암이 폴에 꽂힌 막대가 아니라 물린 부품으로 읽힌다.
      mesh.cylinder(radiusAt(y) + 0.01, radiusAt(y) + 0.01, 0.1, {
        at: [0, y, 0],
        segments: 16,
        caps: false,
        material: 'steel',
      });
      mesh.box(armLen, 0.05, 0.05, {
        at: [dir[0] * (reach - armLen / 2), y, dir[2] * (reach - armLen / 2)],
        rotation: {y: yaw},
        material: 'metal',
      });

      if (dome) {
        // 돔형 — 암 끝에 매단 펜던트 관, 흰 하우징 원반, 검은 반구 돔.
        mesh.cylinder(0.025, 0.025, 0.05, {
          at: [tip[0], y - 0.045, tip[2]],
          segments: 10,
          material: 'housing',
        });
        mesh.lathe(
          [
            [0.098, y - 0.112],
            [0.112, y - 0.112],
            [0.12, y - 0.1],
            [0.115, y - 0.08],
            [0.08, y - 0.07],
            [0, y - 0.066],
          ],
          {at: [tip[0], 0, tip[2]], segments: 18, crease: 50, material: 'housing'}
        );
        mesh.lathe(
          [
            [0, y - 0.171],
            [0.04, y - 0.168],
            [0.072, y - 0.158],
            [0.096, y - 0.135],
            [0.1, y - 0.11],
          ],
          {at: [tip[0], 0, tip[2]], segments: 18, crease: 60, material: 'screen'}
        );
        continue;
      }

      // 불릿형 — 마운트 기둥에 매달린 원통 하우징, 앞으로 뻗은 선바이저, 검은 렌즈 유리. 렌즈를 22° 숙여
      // 바닥을 내려다보게 둔다.
      const axis: [number, number, number] = [
        dir[0] * Math.cos(look),
        -Math.sin(look),
        dir[2] * Math.cos(look),
      ];
      const up: [number, number, number] = [
        dir[0] * Math.sin(look),
        Math.cos(look),
        dir[2] * Math.sin(look),
      ];
      // 하우징은 마운트 기둥보다 조금 앞으로 나와 매달린다 — 무게중심이 렌즈 쪽에 있는 실물의 자세다.
      const centre: [number, number, number] = [
        tip[0] + dir[0] * 0.1,
        y - 0.09,
        tip[2] + dir[2] * 0.1,
      ];
      const on = (t: number, v: number): [number, number, number] => [
        centre[0] + axis[0] * t + up[0] * v,
        centre[1] + axis[1] * t + up[1] * v,
        centre[2] + axis[2] * t + up[2] * v,
      ];
      const pointing = {y: yaw, z: -(Math.PI / 2 + look)};
      mesh.cylinder(0.018, 0.018, 0.06, {
        at: [tip[0] + dir[0] * 0.03, y - 0.04, tip[2] + dir[2] * 0.03],
        segments: 8,
        material: 'metal',
      });
      mesh.lathe(
        [
          [0.035, -0.13],
          [0.05, -0.118],
          [0.052, -0.1],
          [0.052, 0.12],
          [0.056, 0.124],
          [0.056, 0.135],
        ],
        {
          at: on(0, 0),
          rotation: pointing,
          segments: 14,
          crease: 50,
          material: 'housing',
        }
      );
      mesh.cylinder(0.046, 0.046, 0.004, {
        at: on(0.135, 0),
        rotation: pointing,
        segments: 14,
        material: 'screen',
      });
      mesh.box(0.32, 0.01, 0.13, {
        at: on(0.03, 0.068),
        rotation: {y: yaw, z: -look},
        material: 'housing',
      });
      mesh.box(0.01, 0.006, 0.01, {
        at: on(-0.08, 0.055),
        rotation: {y: yaw, z: -look},
        material: 'led',
      });
    }

    return mesh.finish();
  },
};

export default cctvMast;
