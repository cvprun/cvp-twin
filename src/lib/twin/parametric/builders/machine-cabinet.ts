import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 밀폐형 공작기계(머시닝 센터 계열) 캐비닛.
 *
 * 폭이 Z, 깊이가 X 다. 도어·창·손잡이를 전부 +X 면에 몰아 둔 이유는 라인의 작업
 * 통로가 한쪽으로만 나기 때문이다 — 조작 면이 +X 로 고정돼 있어야 에디터에서
 * 회전만으로 여러 대의 정면을 같은 통로에 맞출 수 있다.
 */
const machineCabinet: ParametricBuilder = {
  id: 'machine-cabinet',
  nameKey: 'machineCabinet',
  category: 'machine',
  tags: ['machine', 'cnc', 'cabinet', 'enclosure'],
  params: {
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 2,
      min: 0.6,
      max: 6,
      step: 0.05,
      unit: 'm',
    },
    depth: {
      kind: 'number',
      labelKey: 'depth',
      default: 1.6,
      min: 0.5,
      max: 4,
      step: 0.05,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 2,
      min: 0.8,
      max: 3.5,
      step: 0.05,
      unit: 'm',
    },
    window: {kind: 'boolean', labelKey: 'window', default: true},
    beacon: {kind: 'boolean', labelKey: 'beacon', default: true},
  },
  build(params: ParamValues) {
    const width = num(params.width, 2);
    const depth = num(params.depth, 1.6);
    const height = num(params.height, 2);
    const hasWindow = bool(params.window, true);
    const hasBeacon = bool(params.beacon, true);

    const mesh = new MeshBuilder();
    const halfX = depth / 2;
    const halfZ = width / 2;
    // 하부 받침(plinth)은 몸체보다 들여 세운다. 그 그늘이 없으면 캐비닛이 바닥에
    // 놓인 상자로 보이고 기계로 읽히지 않는다.
    const plinth = Math.min(0.18, height * 0.14);
    const bodyH = Math.max(0.3, height - plinth);
    const bodyY = plinth + bodyH / 2;
    const post = 0.07;

    // 앵커 베이스 플레이트. y = 0 아래로는 아무것도 내려가지 않는다.
    mesh.material('metal').box(depth + 0.08, 0.02, width + 0.08, {at: [0, 0.01, 0]});

    mesh.material('frame');
    mesh.box(depth - 0.12, plinth, width - 0.12, {at: [0, plinth / 2, 0]});

    // 판금 외장 + 모서리 기둥. 기둥을 모서리에 걸쳐 반쯤 튀어나오게 두면 단색
    // 상자에도 실루엣이 생긴다.
    mesh.material('metal').box(depth, bodyH, width, {at: [0, bodyY, 0]});
    mesh.material('frame');
    for (const x of [-halfX, halfX]) {
      for (const z of [-halfZ, halfZ]) {
        mesh.box(post, bodyH, post, {at: [x, bodyY, z]});
      }
    }
    mesh.box(depth + 0.05, 0.06, width + 0.05, {at: [0, height - 0.03, 0]});

    // 정면 도어.
    const doorW = width * 0.62;
    const doorH = bodyH * 0.84;
    const doorY = plinth + doorH / 2 + bodyH * 0.06;
    mesh.material('metal').box(0.03, doorH, doorW, {at: [halfX + 0.015, doorY, 0]});
    mesh.material('frame');
    for (const z of [-doorW / 2, doorW / 2]) {
      mesh.box(0.04, doorH, 0.03, {at: [halfX + 0.02, doorY, z]});
    }
    for (const y of [doorY - doorH / 2, doorY + doorH / 2]) {
      mesh.box(0.04, 0.03, doorW, {at: [halfX + 0.02, y, 0]});
    }

    mesh.material('accent');
    const handleZ = doorW / 2 - 0.12;
    mesh.box(0.04, doorH * 0.42, 0.04, {at: [halfX + 0.09, doorY, handleZ]});
    for (const y of [doorY - doorH * 0.21, doorY + doorH * 0.21]) {
      mesh.box(0.07, 0.03, 0.03, {at: [halfX + 0.055, y, handleZ]});
    }

    if (hasWindow) {
      const winW = width * 0.44;
      const winH = bodyH * 0.36;
      const winY = plinth + bodyH * 0.62;
      mesh.material('glass').box(0.02, winH, winW, {at: [halfX + 0.032, winY, 0]});
      mesh.material('frame');
      for (const z of [-winW / 2 - 0.02, winW / 2 + 0.02]) {
        mesh.box(0.03, winH + 0.08, 0.04, {at: [halfX + 0.03, winY, z]});
      }
      for (const y of [winY - winH / 2 - 0.02, winY + winH / 2 + 0.02]) {
        mesh.box(0.03, 0.04, winW + 0.08, {at: [halfX + 0.03, y, 0]});
      }
    }

    // 후면 흡배기 루버. 장수를 고정하면 낮은 캐비닛에서 몸체를 뚫고 나가므로
    // 몸체 높이로 정하고 5 장을 상한으로 둔다.
    mesh.material('frame');
    const louvres = Math.max(2, Math.min(5, Math.floor(bodyH / 0.28)));
    for (let i = 0; i < louvres; i++) {
      mesh.box(0.02, 0.035, width * 0.5, {
        at: [-halfX - 0.01, plinth + bodyH * 0.45 + i * 0.09, 0],
      });
    }

    // 받침 앞면 경고 띠 — 발이 걸리는 높이라 현장에서 반드시 칠하는 자리다.
    mesh.material('warning');
    mesh.box(0.02, plinth * 0.5, width - 0.2, {at: [halfX - 0.05, plinth / 2, 0]});

    // 측면 펜던트(조작반). 스윙 암 끝에 매달린다. 치수를 몸체에 비례시키는 이유는,
    // 작은 캐비닛에 고정 크기 펜던트를 붙이면 기계보다 조작반이 커 보이기 때문이다.
    const pendX = halfX * 0.5;
    const pendY = plinth + bodyH * 0.7;
    const pendW = Math.min(0.3, depth * 0.5);
    const pendH = Math.min(0.4, bodyH * 0.45);
    mesh.material('frame');
    mesh.cylinder(0.03, 0.03, 0.3, {
      at: [pendX, pendY + pendH * 0.4, halfZ + 0.15],
      rotation: {x: Math.PI / 2},
      segments: 12,
    });
    mesh.box(pendW, pendH, 0.08, {at: [pendX, pendY, halfZ + 0.34]});
    mesh.material('accent');
    mesh.box(pendW * 0.72, pendH * 0.4, 0.02, {
      at: [pendX, pendY + pendH * 0.22, halfZ + 0.39],
    });
    mesh.material('warning').cylinder(0.035, 0.035, 0.03, {
      at: [pendX, pendY - pendH * 0.3, halfZ + 0.39],
      rotation: {x: Math.PI / 2},
      segments: 12,
    });

    if (hasBeacon) {
      // 타워램프. 램프 세 단의 재질을 일부러 갈라 놓는다 — 같은 재질로 쌓으면
      // 멀리서 단순한 봉으로 보여, 밀폐형 기계를 알아보게 하는 실루엣이 사라진다.
      // 크기는 파라미터를 따르지 않는다. 실물이 기계 크기와 무관한 규격품이다.
      const bx = -depth * 0.22;
      const bz = width * 0.28;
      mesh.material('metal').cylinder(0.02, 0.02, 0.1, {
        at: [bx, height + 0.05, bz],
        segments: 12,
      });
      mesh.material('frame').cylinder(0.055, 0.065, 0.05, {
        at: [bx, height + 0.125, bz],
        segments: 12,
      });
      const lamps = ['glass', 'accent', 'warning'] as const;
      lamps.forEach((lamp, i) => {
        mesh.material(lamp).cylinder(0.05, 0.05, 0.07, {
          at: [bx, height + 0.185 + i * 0.07, bz],
          segments: 12,
          caps: false,
        });
      });
      mesh.material('frame').cylinder(0.045, 0.052, 0.03, {
        at: [bx, height + 0.395, bz],
        segments: 12,
      });
    }

    return mesh.finish();
  },
};

export default machineCabinet;
