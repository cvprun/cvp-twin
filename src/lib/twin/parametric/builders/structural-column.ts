import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num, pick} from '@/lib/twin/parametric/builders/shared';

const PROFILES = ['h', 'square', 'round'] as const;

/**
 * 철골 기둥. 베이스 플레이트 - 샤프트 - 캡 플레이트로 서고, 헌치 브래킷이 보를
 * 받는 자리를 만든다.
 *
 * 단면을 파라미터로 둔 이유: 같은 건물 그리드에 H 형강·각형강관·강관이 섞여 서는데,
 * 셋을 각각 등록하면 높이·앵커 규격이 세 벌로 갈라져 도면과 어긋나기 시작한다.
 */
const structuralColumn: ParametricBuilder = {
  id: 'structural-column',
  nameKey: 'structuralColumn',
  category: 'infrastructure',
  tags: ['column', 'steel', 'beam', 'building'],
  params: {
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 5,
      min: 1,
      max: 14,
      step: 0.1,
      unit: 'm',
    },
    profile: {kind: 'enum', labelKey: 'profile', default: 'h', options: PROFILES},
    size: {
      kind: 'number',
      labelKey: 'size',
      default: 0.3,
      min: 0.1,
      max: 0.8,
      step: 0.01,
      unit: 'm',
    },
    brackets: {kind: 'boolean', labelKey: 'brackets', default: true},
  },
  build(params: ParamValues) {
    const height = num(params.height, 5);
    const profile = pick(params.profile, PROFILES, 'h');
    const size = num(params.size, 0.3);
    const brackets = bool(params.brackets, true);

    const mesh = new MeshBuilder();
    const baseThickness = 0.028;
    const capThickness = 0.02;
    const shaftBottom = baseThickness;
    const shaftTop = Math.max(shaftBottom + 0.1, height - capThickness);
    const shaftHeight = shaftTop - shaftBottom;
    const shaftY = shaftBottom + shaftHeight / 2;
    const plate = size * 2;

    // 베이스 플레이트와 앵커 볼트. 접합부 없이 바닥에서 단순히 솟은 기둥은 배치도의
    // 선처럼 보이지, 세워 둔 강재로 보이지 않는다.
    mesh.material('metal');
    mesh.box(plate, baseThickness, plate, {at: [0, baseThickness / 2, 0]});
    mesh.material('accent');
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        mesh.cylinder(0.018, 0.018, 0.05, {
          at: [sx * plate * 0.36, baseThickness + 0.02, sz * plate * 0.36],
          segments: 8,
        });
      }
    }

    mesh.material('frame');
    if (profile === 'round') {
      mesh.cylinder(size / 2, size / 2, shaftHeight, {
        at: [0, shaftY, 0],
        segments: 20,
      });
    } else if (profile === 'square') {
      mesh.box(size, shaftHeight, size, {at: [0, shaftY, 0]});
    } else {
      // H 단면은 플랜지 둘 + 웨브 하나. 판 두께에 하한을 두는 이유는 size 최솟값
      // (0.1 m)에서 실제 비율대로 깎으면 5 mm 판이 되어 화면에서 사라지기 때문이다.
      const flange = Math.max(0.014, size * 0.07);
      const web = Math.max(0.01, size * 0.05);
      for (const sx of [-1, 1]) {
        mesh.box(flange, shaftHeight, size, {
          at: [sx * (size / 2 - flange / 2), shaftY, 0],
        });
      }
      mesh.box(size - flange * 2, shaftHeight, web, {at: [0, shaftY, 0]});
    }

    mesh.material('metal');
    mesh.box(size * 1.5, capThickness, size * 1.5, {
      at: [0, height - capThickness / 2, 0],
    });

    if (brackets) {
      // 직각삼각형 거싯을 캡 밑면에 매단다. H 단면은 웨브 쪽 면이 비어 있어 그쪽에
      // 붙이면 판이 허공에서 시작하므로 플랜지 두 면에만 세운다.
      const leg = Math.min(0.45, size * 1.15);
      const gusset: readonly (readonly [number, number])[] = [
        [0, 0],
        [0, -leg],
        [leg, 0],
      ];
      const sides =
        profile === 'h' ? [0, Math.PI] : [0, Math.PI / 2, Math.PI, -Math.PI / 2];
      mesh.material('frame');
      for (const angle of sides) {
        const radius = size / 2 - 0.004;
        mesh.extrude(gusset, 0.016, {
          at: [Math.cos(angle) * radius, shaftTop, -Math.sin(angle) * radius],
          rotation: {y: angle},
        });
      }
    }

    // 통로 옆 기둥 하부의 경고 도색. 샤프트를 감싸는 대신 면마다 얇은 판을 덧대는
    // 이유는, 같은 크기의 상자를 겹치면 두 면이 깊이값을 다투어 얼룩이 지기 때문이다.
    const bandHeight = Math.min(0.8, shaftHeight * 0.35);
    const bandY = shaftBottom + 0.05 + bandHeight / 2;
    mesh.material('warning');
    if (profile === 'round') {
      mesh.cylinder(size / 2 + 0.006, size / 2 + 0.006, bandHeight, {
        at: [0, bandY, 0],
        segments: 20,
        caps: false,
      });
    } else {
      const angles =
        profile === 'square' ? [0, Math.PI / 2, Math.PI, -Math.PI / 2] : [0, Math.PI];
      for (const angle of angles) {
        const radius = size / 2 + 0.004;
        mesh.box(0.008, bandHeight, size, {
          at: [Math.cos(angle) * radius, bandY, -Math.sin(angle) * radius],
          rotation: {y: angle},
        });
      }
    }

    return mesh.finish();
  },
};

export default structuralColumn;
