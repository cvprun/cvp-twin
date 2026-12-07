import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';
import {
  ALONG_MINUS_X,
  ALONG_MINUS_Y,
  ALONG_PLUS_X,
  dishedHead,
  girthSeam,
  nameplate,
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
 *
 * 모습: 셸(후단은 타원 머리) → 거들 플랜지 쌍(볼트 스터드가 관통) → 채널 동체 → 덮개 플랜지 쌍 → 보닛(타원
 * 머리). 셸 측 · 채널 측 노즐이 위아래로 둘씩, 셸 위의 벤트 · 아래의 드레인, 인양 러그, 앞면의 명판, 콘크리트
 * 받침 위의 안장 둘. 보온을 켜면 셸이 밝은 외장판과 띠로 감싸인다.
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
    const jacket = r + Math.max(0.05, r * 0.14);

    mesh.material('metal');
    tube(mesh, {at: [0, axisY, 0], length: shellLen, radius: r, wall: r * 0.1});

    if (insulated) {
      // 보온재와 외장판. 밴드가 없으면 단순히 굵어진 관으로 보인다. 외장판은 밝은 판금이라 셸의 강철색과 갈린다.
      mesh.material('housing');
      mesh.cylinder(jacket, jacket, shellLen * 0.98, {
        at: [0, axisY, 0],
        rotation: {z: Math.PI / 2},
        segments: 24,
        caps: false,
      });
      // 끝막음 — 외장판 끝을 셸로 접어 넣는 원뿔 띠.
      for (const sign of [1, -1]) {
        mesh.cylinder(r, jacket, 0.04, {
          at: [sign * (shellLen * 0.49 + 0.02), axisY, 0],
          rotation: {z: (-sign * Math.PI) / 2},
          segments: 24,
          caps: false,
        });
      }
      mesh.material('metal');
      const bands = Math.max(2, Math.min(8, Math.floor(shellLen / 0.8)));
      for (let i = 1; i <= bands; i++) {
        mesh.cylinder(jacket + 0.006, jacket + 0.006, 0.03, {
          at: [-hx + (shellLen * i) / (bands + 1), axisY, 0],
          rotation: {z: Math.PI / 2},
          segments: 24,
          caps: false,
        });
      }
    } else {
      // 원주 용접선 — 보온재 아래로는 보이지 않는다.
      const seams = Math.max(1, Math.min(4, Math.floor(shellLen / 1.8)));
      for (let i = 1; i <= seams; i++) {
        girthSeam(mesh, {
          at: [-hx + (shellLen * i) / (seams + 1), axisY, 0],
          radius: r,
          rotation: ALONG_PLUS_X,
        });
      }
    }

    // 후단(-X)은 접시형 헤드로 막는다.
    dishedHead(mesh, {
      at: [-hx, axisY, 0],
      radius: r,
      rotation: ALONG_MINUS_X,
      material: 'metal',
    });
    girthSeam(mesh, {at: [-hx, axisY, 0], radius: r, rotation: ALONG_PLUS_X});

    // 전단(+X) — 거들 플랜지 쌍, 채널, 덮개 플랜지 쌍, 보닛. 끝(보닛 정수리)은 예전 채널 헤드 끝과 같은 자리다.
    const flangeR = r * 1.18;
    const pairT = r * 0.16;
    const channelR = r * 0.97;
    const bonnetRise = r * 0.42;
    const channel0 = hx + pairT;
    const channelLen = Math.max(r * 0.4, length * 0.18 + r * 0.94 - pairT - bonnetRise);
    const channel1 = channel0 + channelLen;
    const channelX = (channel0 + channel1) / 2;
    const bolts = Math.max(8, Math.min(20, Math.round(r * 16) * 2 - 4));
    const boltSize = Math.max(0.016, r * 0.05);
    const flangePair = (x0: number) => {
      mesh.material('steel');
      // 두 장의 플랜지 사이에 가스켓 틈이 있어야 "맞붙인 두 판" 으로 읽힌다.
      for (const [x, t] of [
        [x0 + pairT * 0.24, pairT * 0.46],
        [x0 + pairT * 0.76, pairT * 0.46],
      ] as const) {
        mesh.cylinder(flangeR, flangeR, t, {
          at: [x, axisY, 0],
          rotation: {z: Math.PI / 2},
          segments: 24,
        });
      }
      mesh.material('rubber');
      mesh.cylinder(flangeR * 0.97, flangeR * 0.97, pairT * 0.1, {
        at: [x0 + pairT / 2, axisY, 0],
        rotation: {z: Math.PI / 2},
        segments: 24,
        caps: false,
      });
      // 스터드 볼트 — 두 플랜지를 관통해 양쪽으로 조금씩 나온다.
      mesh.material('metal');
      for (let i = 0; i < bolts; i++) {
        const a = ((i + 0.5) / bolts) * Math.PI * 2;
        const rr = flangeR - boltSize * 1.6;
        mesh.box(pairT + boltSize * 1.6, boltSize, boltSize, {
          at: [x0 + pairT / 2, axisY + Math.cos(a) * rr, Math.sin(a) * rr],
          rotation: {x: a},
        });
      }
    };
    flangePair(hx);
    mesh.material('metal');
    tube(mesh, {
      at: [channelX, axisY, 0],
      length: channelLen,
      radius: channelR,
      wall: r * 0.1,
    });
    flangePair(channel1);
    // 보닛 — 덮개 플랜지 바깥으로 부푸는 타원 머리.
    dishedHead(mesh, {
      at: [channel1 + pairT, axisY, 0],
      radius: channelR,
      rise: bonnetRise,
      rotation: ALONG_PLUS_X,
      material: 'metal',
    });

    // 인양 러그 — 셸 위 양 끝과 채널 위.
    mesh.material('steel');
    const lug = Math.max(0.04, Math.min(0.12, r * 0.18));
    const lugT = Math.max(0.012, lug * 0.25);
    const topOf = insulated ? jacket : r;
    for (const x of [-hx * 0.78, channelX]) {
      const base = x === channelX ? channelR : topOf;
      mesh.box(lug * 1.5, lug, lugT, {at: [x, axisY + base + lug * 0.35, 0]});
      mesh.material('rubber');
      mesh.box(lug * 0.4, lug * 0.4, lugT + 0.004, {
        at: [x, axisY + base + lug * 0.5, 0],
      });
      mesh.material('steel');
    }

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
      for (const sign of [1, -1]) {
        nozzle(mesh, {
          at: [channelX, axisY + sign * channelR * 0.92, 0],
          rotation: sign > 0 ? undefined : ALONG_MINUS_Y,
          radius: Math.min(shellNozzle * 0.85, channelLen * 0.3),
          length: sign > 0 ? r * 0.5 : drop,
        });
      }
      // 벤트(위) · 드레인(아래) — 셸 양 끝의 작은 노즐.
      const small = Math.max(0.025, r * 0.07);
      nozzle(mesh, {
        at: [hx - shellLen * 0.08, axisY + r * 0.98, 0],
        radius: small,
        length: Math.max(0.06, r * 0.18),
      });
      nozzle(mesh, {
        at: [-hx + shellLen * 0.08, axisY - r * 0.98, 0],
        rotation: ALONG_MINUS_Y,
        radius: small,
        length: Math.min(drop, Math.max(0.06, r * 0.18)),
      });
    }

    // 명판 — 앞면(+Z) 가운데, 동체 옆구리.
    {
      const w = Math.min(0.26, r * 0.45);
      const dy = -r * 0.3;
      const surface = insulated ? jacket : r;
      nameplate(mesh, {
        at: [hx * 0.15, axisY + dy, Math.sqrt(surface * surface - dy * dy) + 0.004],
        facing: Math.PI / 2,
        width: w,
        height: w * 0.65,
      });
    }

    // 안장 둘. 열팽창 때문에 실물은 한쪽이 미끄러지지만, 이 축척에서 구별되지 않는다.
    for (const sign of [1, -1]) {
      saddle(mesh, {
        x: sign * hx * 0.62,
        axisY,
        radius: insulated ? jacket : r,
        width: Math.max(0.16, r * 0.42),
      });
    }

    return mesh.finish();
  },
};

export default heatExchanger;
