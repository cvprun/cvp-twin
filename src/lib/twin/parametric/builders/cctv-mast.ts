import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * CCTV 폴(카메라 마스트).
 *
 * 카메라가 물리적으로 어딘가에 있어야 하고, 그 어딘가가 이 에셋이다.
 * 카메라 여러 대를 한 폴에 다는
 * 것이 현장이라 대수를 파라미터로 열고, 대수만큼 방위를 갈라 배치한다(전부 같은
 * 방향을 보면 폴 하나에 여러 대를 달 이유가 없다).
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
    const baseR = poleR * 3.2;
    const baseH = 0.14;
    const armLen = Math.max(0.5, height * 0.14);

    const mesh = new MeshBuilder();

    // 기초와 앵커 볼트.
    mesh.material('frame');
    mesh.cylinder(baseR, baseR * 1.1, baseH, {
      at: [0, baseH / 2, 0],
      segments: 18,
    });
    mesh.material('metal');
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      mesh.cylinder(0.02, 0.02, 0.06, {
        at: [Math.cos(a) * baseR * 0.7, baseH + 0.03, Math.sin(a) * baseR * 0.7],
        segments: 6,
      });
    }

    // 폴 — 위로 갈수록 약간 가늘어진다.
    mesh.material('accent');
    mesh.cylinder(poleR * 0.82, poleR, height - baseH, {
      at: [0, baseH + (height - baseH) / 2, 0],
      segments: 14,
      caps: false,
    });

    // 제어함 — 폴 아래쪽에 붙는다. 전원·네트워크가 여기로 들어온다.
    mesh.material('metal');
    mesh.box(0.26, 0.36, 0.18, {at: [poleR + 0.13, 1.1, 0]});
    mesh.material('warning');
    mesh.box(0.02, 0.08, 0.12, {at: [poleR + 0.27, 1.2, 0]});

    // 카메라 — 방위를 고르게 갈라 단다. 폴 하나에 여러 대를 다는 이유가
    // "여러 방향을 본다"이므로, 각도를 나누는 것이 이 배치의 전부다.
    for (let i = 0; i < cameras; i++) {
      const yaw = (i / cameras) * Math.PI * 2;
      const y = height - 0.25 - i * (armLen * 0.35);
      const dir: [number, number, number] = [Math.cos(yaw), 0, -Math.sin(yaw)];
      const tip: [number, number, number] = [
        dir[0] * (poleR + armLen),
        y,
        dir[2] * (poleR + armLen),
      ];

      // 브래킷 암.
      mesh.material('frame');
      mesh.box(armLen, 0.06, 0.06, {
        at: [dir[0] * (poleR + armLen / 2), y, dir[2] * (poleR + armLen / 2)],
        rotation: {y: yaw},
      });

      if (dome) {
        // 돔형 — 반구 대신 짧은 원통 + 유리 링으로 실루엣만 잡는다.
        mesh.material('accent');
        mesh.cylinder(0.11, 0.12, 0.07, {
          at: [tip[0], y - 0.06, tip[2]],
          segments: 14,
        });
        mesh.material('glass');
        mesh.cylinder(0.075, 0.105, 0.07, {
          at: [tip[0], y - 0.13, tip[2]],
          segments: 14,
        });
      } else {
        // 불릿형 — 몸통 + 렌즈 + 선바이저. 어디를 보는지가 드러난다.
        mesh.material('accent');
        mesh.cylinder(0.055, 0.055, 0.3, {
          at: [tip[0] + dir[0] * 0.12, y - 0.04, tip[2] + dir[2] * 0.12],
          rotation: {y: yaw, z: Math.PI / 2 + 0.22},
          segments: 12,
        });
        mesh.material('glass');
        mesh.cylinder(0.045, 0.045, 0.03, {
          at: [tip[0] + dir[0] * 0.27, y - 0.1, tip[2] + dir[2] * 0.27],
          rotation: {y: yaw, z: Math.PI / 2 + 0.22},
          segments: 12,
        });
        mesh.material('frame');
        mesh.box(0.3, 0.02, 0.13, {
          at: [tip[0] + dir[0] * 0.12, y + 0.04, tip[2] + dir[2] * 0.12],
          rotation: {y: yaw, z: 0.22},
        });
      }
    }

    return mesh.finish();
  },
};

export default cctvMast;
