import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';
import {
  ALONG_MINUS_X,
  ALONG_MINUS_Y,
  dishedHead,
  nozzle,
  saddle,
  tube,
} from '@/lib/twin/parametric/builders/vessel';

/**
 * 셸 앤 튜브 열교환기.
 *
 * 한쪽 끝의 **채널 헤드(볼트 플랜지)** 가 이 장치를 드럼과 갈라 놓는 유일한 특징이다 —
 * 튜브 다발을 뽑아 청소해야 하므로 그쪽만 뜯을 수 있게 만들어져 있고, 배치 검토에서
 * 그 앞의 인출 공간을 비워 둬야 하는 이유가 된다.
 */
const heatExchanger: ParametricBuilder = {
  id: 'heat-exchanger',
  nameKey: 'heatExchanger',
  category: 'machine',
  tags: ['exchanger', 'shell-and-tube', 'process', 'plant', 'pipe'],
  params: {
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 0.8,
      min: 0.3,
      max: 2.5,
      step: 0.05,
      unit: 'm',
    },
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 4,
      min: 1.5,
      max: 12,
      step: 0.1,
      unit: 'm',
    },
    elevation: {
      kind: 'number',
      labelKey: 'elevation',
      default: 1.2,
      min: 0.3,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    nozzles: {kind: 'boolean', labelKey: 'nozzles', default: true},
    insulation: {kind: 'boolean', labelKey: 'insulation', default: false},
  },
  build(params: ParamValues) {
    const diameter = num(params.diameter, 0.8);
    const length = num(params.length, 4);
    const elevation = num(params.elevation, 1.2);
    const nozzles = bool(params.nozzles, true);
    const insulated = bool(params.insulation, false);

    const mesh = new MeshBuilder();
    const r = diameter / 2;
    const axisY = Math.max(elevation, r + 0.3);
    const shellLen = length * 0.78;
    const hx = shellLen / 2;

    mesh.material('metal');
    tube(mesh, {at: [0, axisY, 0], length: shellLen, radius: r, wall: r * 0.1});

    if (insulated) {
      // 보온재와 외장판. 밴드가 없으면 단순히 굵어진 관으로 보인다.
      const jacket = r + Math.max(0.05, r * 0.14);
      mesh.material('frame');
      mesh.cylinder(jacket, jacket, shellLen * 0.98, {
        at: [0, axisY, 0],
        rotation: {z: Math.PI / 2},
        segments: 24,
        caps: false,
      });
      mesh.material('metal');
      const bands = Math.max(2, Math.min(8, Math.floor(shellLen / 0.8)));
      for (let i = 1; i <= bands; i++) {
        mesh.cylinder(jacket + 0.012, jacket + 0.012, 0.03, {
          at: [-hx + (shellLen * i) / (bands + 1), axisY, 0],
          rotation: {z: Math.PI / 2},
          segments: 24,
          caps: false,
        });
      }
    }

    // 후단(-X)은 접시형 헤드로 막고, 전단(+X)은 볼트 플랜지 + 채널 헤드다.
    dishedHead(mesh, {
      at: [-hx, axisY, 0],
      radius: r,
      rotation: ALONG_MINUS_X,
      material: 'metal',
    });

    const flangeR = r * 1.18;
    mesh.material('accent');
    mesh.cylinder(flangeR, flangeR, r * 0.16, {
      at: [hx + r * 0.08, axisY, 0],
      rotation: {z: Math.PI / 2},
      segments: 24,
    });
    mesh.material('metal');
    const bolts = Math.max(8, Math.min(20, Math.round(r * 16)));
    for (let i = 0; i < bolts; i++) {
      const a = (i / bolts) * Math.PI * 2;
      const boltSize = Math.max(0.02, r * 0.07);
      mesh.box(r * 0.28, boltSize, boltSize, {
        at: [
          hx + r * 0.08,
          axisY + Math.cos(a) * (flangeR - boltSize),
          Math.sin(a) * (flangeR - boltSize),
        ],
        rotation: {x: a},
      });
    }
    // 채널(수실) 통과 — 여기로 튜브 다발이 드나든다.
    mesh.material('metal');
    tube(mesh, {
      at: [hx + r * 0.16 + length * 0.09, axisY, 0],
      length: length * 0.18,
      radius: r * 0.94,
      wall: r * 0.1,
    });
    dishedHead(mesh, {
      at: [hx + r * 0.16 + length * 0.18, axisY, 0],
      radius: r * 0.94,
      rise: r * 0.4,
      material: 'metal',
    });

    if (nozzles) {
      // 셸 측 상하 노즐 + 채널 측 노즐 둘. 넷이 있어야 두 유체가 지나는 장치로 읽힌다.
      const shellNozzle = Math.max(0.05, r * 0.3);
      // 아래로 뻗는 노즐은 바닥까지의 여유가 상한이다. 지름만 보고 길이를 잡으면
      // 굵고 낮게 앉은 교환기에서 노즐이 바닥을 뚫는다.
      const drop = Math.max(0.08, Math.min(r * 0.55, axisY - r * 0.95 - 0.2));
      nozzle(mesh, {
        at: [-hx + shellLen * 0.18, axisY + r * 0.95, 0],
        radius: shellNozzle,
        length: r * 0.55,
      });
      nozzle(mesh, {
        at: [hx - shellLen * 0.18, axisY - r * 0.95, 0],
        rotation: ALONG_MINUS_Y,
        radius: shellNozzle,
        length: drop,
      });
      const channelX = hx + r * 0.16 + length * 0.09;
      for (const sign of [1, -1]) {
        nozzle(mesh, {
          at: [channelX, axisY + sign * r * 0.9, 0],
          rotation: sign > 0 ? undefined : ALONG_MINUS_Y,
          radius: shellNozzle * 0.85,
          length: sign > 0 ? r * 0.5 : drop,
        });
      }
    }

    // 안장 둘. 열팽창 때문에 실물은 한쪽이 미끄러지지만, 이 축척에서 구별되지 않는다.
    for (const sign of [1, -1]) {
      saddle(mesh, {
        x: sign * hx * 0.62,
        axisY,
        radius: insulated ? r + Math.max(0.05, r * 0.14) : r,
        width: Math.max(0.16, r * 0.42),
      });
    }

    return mesh.finish();
  },
};

export default heatExchanger;
