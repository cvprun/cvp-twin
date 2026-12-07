import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 키오스크 — 세로 화면을 단 바닥 설치형 토템.
 *
 * 공장 로비·출입구에서 안내 영상을 반복 재생하는 물건이다. 화면 비율은 세로로 고정한다 —
 * 토템의 실루엣이 곧 세로 화면이라, 비율을 열면 같은 이름의 다른 물건이 된다.
 * 양면 옵션은 통로 한가운데 설 때를 위한 것이고, 두 화면이 같은 영상을 튼다.
 */
const kiosk: ParametricBuilder = {
  id: 'kiosk',
  nameKey: 'kiosk',
  category: 'prop',
  tags: ['kiosk', 'totem', 'display', 'screen', 'video', 'signage', 'lobby'],
  params: {
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 1.9,
      min: 1.2,
      max: 2.6,
      step: 0.05,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 0.6,
      min: 0.3,
      max: 1.2,
      step: 0.05,
      unit: 'm',
    },
    doubleSided: {kind: 'boolean', labelKey: 'doubleSided', default: false},
  },
  build(params: ParamValues) {
    const height = num(params.height, 1.9);
    const width = num(params.width, 0.6);
    const doubleSided = bool(params.doubleSided, false);

    const plinthH = 0.08;
    const bodyDepth = 0.14;
    const screenW = width * 0.86;
    // 세로 화면. 본체 높이의 55% 를 넘지 않되, 폭 대비 16:9 세로보다 길어지지 않는다 —
    // 낮고 넓은 토템에서 화면이 정사각형에 가까워지는 것을 막는다.
    const screenH = Math.min(height * 0.55, (screenW * 16) / 9);
    const screenY = height * 0.58;
    const frontZ = bodyDepth / 2;

    const mesh = new MeshBuilder();

    // 받침 · 몸체 · 윗덮개. 몸체는 모서리를 깎은 판금 함이고, 받침은 몸체보다 넓고 깊어 토템이 넘어지지 않는다.
    const bodyH = height - plinthH - 0.06;
    mesh.material('steel');
    mesh.bevelBox(width * 1.15, plinthH, 0.5, {at: [0, plinthH / 2, 0], bevel: 0.015});
    mesh.material('housing');
    mesh.bevelBox(width, bodyH, bodyDepth, {
      at: [0, plinthH + bodyH / 2, 0],
      bevel: 0.02,
    });
    mesh.material('accent');
    mesh.bevelBox(width, 0.06, bodyDepth + 0.02, {
      at: [0, height - 0.03, 0],
      bevel: 0.012,
    });

    // 옆면 통풍 슬릿 — 위아래 두 줄씩. 옆면에서 1 mm 띄운다.
    mesh.material('rubber');
    for (const sx of [-1, 1]) {
      for (const y of [plinthH + 0.12, plinthH + 0.15, height - 0.2, height - 0.17]) {
        mesh.box(0.002, 0.008, bodyDepth * 0.5, {at: [sx * (width / 2 + 0.001), y, 0]});
      }
    }

    const screenBottom = screenY - screenH / 2;
    const faces: {z: number; yaw: number}[] = [{z: 1, yaw: 0}];
    if (doubleSided) {
      faces.push({z: -1, yaw: Math.PI});
    }
    for (const face of faces) {
      const rotation = {y: face.yaw};
      const at = (y: number, lift: number): Vec3 => [0, y, face.z * (frontZ + lift)];
      mesh.material('rubber');
      mesh.box(screenW + 0.04, screenH + 0.04, 0.01, {
        at: at(screenY, 0.005),
        rotation,
      });
      // 화면 위의 카메라 — 안내 장치가 사람을 알아보는 눈이다.
      mesh.box(0.07, 0.022, 0.012, {
        at: at(screenY + screenH / 2 + 0.06, 0.006),
        rotation,
      });
      // 화면 아래의 카드 · NFC 리더와 대기 표시등, 그 아래 스피커 그릴 넉 줄.
      mesh.box(Math.min(0.14, screenW * 0.4), 0.08, 0.014, {
        at: at(screenBottom - 0.1, 0.007),
        rotation,
      });
      for (let i = 0; i < 4; i++) {
        mesh.box(screenW * 0.6, 0.006, 0.004, {
          at: at(screenBottom - 0.19 - i * 0.016, 0.002),
          rotation,
        });
      }
      mesh.screen(screenW, screenH, {at: at(screenY, 0.02), rotation});
      mesh.material('led');
      mesh.box(Math.min(0.1, screenW * 0.3), 0.006, 0.004, {
        at: at(screenBottom - 0.1 - 0.05, 0.002),
        rotation,
      });
      mesh.material('screen');
      mesh.box(0.014, 0.014, 0.004, {
        at: at(screenY + screenH / 2 + 0.06, 0.013),
        rotation,
      });
    }

    // 뒷면 점검문 — 이음매 네 줄과 열쇠 구멍. 양면이면 뒤에도 화면이 있어 문을 두지 않는다.
    if (!doubleSided) {
      const doorW = width * 0.7;
      const doorBottom = plinthH + 0.1;
      const doorTop = height - 0.3;
      const backZ = -frontZ - 0.001;
      mesh.material('rubber');
      for (const x of [-doorW / 2, doorW / 2]) {
        mesh.box(0.004, doorTop - doorBottom, 0.002, {
          at: [x, (doorTop + doorBottom) / 2, backZ],
        });
      }
      for (const y of [doorBottom, doorTop]) {
        mesh.box(doorW, 0.004, 0.002, {at: [0, y, backZ]});
      }
      mesh.material('chrome');
      mesh.cylinder(0.012, 0.012, 0.008, {
        at: [doorW / 2 - 0.05, (doorTop + doorBottom) / 2, backZ - 0.003],
        rotation: {x: Math.PI / 2},
        segments: 10,
      });
    }

    return mesh.finish();
  },
};

export default kiosk;
