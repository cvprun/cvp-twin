import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

type P2 = [number, number];

/**
 * 점들의 볼록 껍질(반시계). 벨트 가드는 풀리 원 둘을 감싼 꼴이라, 두 원의 점을 모아 껍질을 뜨면
 * `extrude` 가 요구하는 볼록 단면이 곧바로 나온다.
 */
function convexHull(points: P2[]): P2[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: P2, a: P2, b: P2) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: P2[]) => {
    const out: P2[] = [];
    for (const p of list) {
      while (
        out.length >= 2 &&
        cross(out[out.length - 2], out[out.length - 1], p) <= 0
      ) {
        out.pop();
      }
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}

function circle(cx: number, cy: number, radius: number, steps: number): P2[] {
  return Array.from({length: steps}, (_, i) => {
    const a = (i / steps) * Math.PI * 2;
    return [cx + Math.cos(a) * radius, cy + Math.sin(a) * radius] as P2;
  });
}

/**
 * 공기 압축기(수평 탱크형).
 *
 * 기계실·유틸리티 구역을 채우는 설비다. 수평 리시버 탱크 위 받침판에 전동기와 왕복동 펌프가
 * 나란히 얹히고, 둘을 잇는 벨트가 앞(+Z)의 노란 가드 안에 든다. 그 실루엣이 탱크
 * (storage-tank)와 구분되는 지점은 탱크가 **누워 있다**는 것이다.
 *
 * 탱크는 2:1 타원 접시 머리(회전체)이고 새들 다리 둘이 받친다. 펌프는 냉각 핀이 달린 V 형
 * 실린더 둘 · 헤드 · 흡기 필터로, 전동기는 축 방향 냉각 핀 · 단자함 · 팬 덮개로 알아본다. 압력
 * 스위치와 압력계는 전동기 쪽 탱크 위에 선다.
 */
const airCompressor: ParametricBuilder = {
  id: 'air-compressor',
  nameKey: 'airCompressor',
  category: 'machine',
  tags: ['compressor', 'air', 'utility', 'pneumatic', 'plant-room'],
  params: {
    tankLength: {
      kind: 'number',
      labelKey: 'tankLength',
      default: 1.8,
      min: 0.8,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 0.6,
      min: 0.3,
      max: 1.2,
      step: 0.05,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const tankLength = num(params.tankLength, 1.8);
    const diameter = num(params.diameter, 0.6);

    const r = diameter / 2;
    const legH = Math.max(0.16, r * 0.5);
    const tankY = legH + r;
    const hx = tankLength / 2;
    // 설비 꼭대기(흡기 필터 윗면). 이전 모습의 높이를 지켜 배치 간격이 어긋나지 않게 한다.
    const topY = tankY + r * 3.5 + 0.015;

    const mesh = new MeshBuilder();

    // 새들 다리 — 탱크를 받치는 웨브 · 바닥판 · 방진 고무. 두 개가 실물이다.
    for (const sx of [1, -1]) {
      const x = sx * hx * 0.62;
      mesh.material('rubber');
      mesh.box(0.2, 0.014, diameter * 1.2, {at: [x, 0.007, 0]});
      mesh.material('steel');
      mesh.box(0.24, 0.02, diameter * 1.25, {at: [x, 0.024, 0]});
      const webTop = tankY - r * 0.55;
      mesh.box(0.1, webTop - 0.034, r * 1.5, {at: [x, (webTop + 0.034) / 2, 0]});
      // 웨브 양옆 보강판.
      mesh.box(0.24, legH * 0.5, 0.016, {at: [x, 0.034 + legH * 0.25, r * 0.5]});
      mesh.box(0.24, legH * 0.5, 0.016, {at: [x, 0.034 + legH * 0.25, -r * 0.5]});
    }

    // 리시버 탱크 — 원통 동체와 2:1 타원 접시 머리를 한 번에 돌린다.
    const tank: P2[] = [[0, -(hx + r * 0.5)]];
    const steps = 5;
    for (let i = 1; i <= steps; i++) {
      const t = (i / steps) * (Math.PI / 2);
      tank.push([r * Math.sin(t), -(hx + r * 0.5 * Math.cos(t))]);
    }
    for (let i = steps; i >= 1; i--) {
      const t = (i / steps) * (Math.PI / 2);
      tank.push([r * Math.sin(t), hx + r * 0.5 * Math.cos(t)]);
    }
    tank.push([0, hx + r * 0.5]);
    mesh.material('accent');
    mesh.lathe(tank, {at: [0, tankY, 0], rotation: {z: Math.PI / 2}, segments: 18});

    // 명판 · 배수 밸브.
    mesh.material('chrome');
    mesh.box(r * 0.5, r * 0.32, 0.006, {
      at: [hx * 0.35, tankY - r * 0.1, Math.sqrt(1 - 0.01) * r + 0.002],
    });
    mesh.cylinder(0.016, 0.016, Math.max(0.03, legH * 0.4), {
      at: [hx * 0.2, legH - Math.max(0.03, legH * 0.4) / 2 + 0.01, 0],
      segments: 8,
    });

    // 받침판 — 탱크 위에 용접된 두 줄 레일 위에 놓여 전동기와 펌프를 함께 받는다.
    const k = Math.min(r * 1.4, Math.max(hx * 0.5, r * 0.5 + 0.05));
    const plateL = Math.min(2 * k + r * 1.4, tankLength + r * 0.2);
    const plateY = tankY + r + 0.03;
    mesh.material('steel');
    for (const sz of [1, -1]) {
      mesh.box(plateL * 0.92, 0.05 + r * 0.14, 0.04, {
        at: [0, plateY - 0.025 - r * 0.07, sz * r * 0.42],
      });
    }
    mesh.box(plateL, 0.02, r * 1.3, {at: [0, plateY - 0.01, 0]});

    // 전동기(-X) — 축이 Z 로 눕는다. 몸통 · 앞뒤 엔드벨 · 팬 덮개를 회전체 하나로 돌린다.
    const xm = -k;
    const rm = r * 0.5;
    const ym = plateY + rm + 0.03;
    const lm = r * 1.05;
    mesh.material('housing');
    mesh.lathe(
      [
        [0, -lm / 2 - r * 0.12],
        [rm * 0.86, -lm / 2 - r * 0.12],
        [rm * 0.9, -lm / 2],
        [rm, -lm / 2 + r * 0.06],
        [rm, lm / 2 - r * 0.06],
        [rm * 0.86, lm / 2],
        [rm * 0.36, lm / 2 + r * 0.04],
        [0, lm / 2 + r * 0.04],
      ],
      {at: [xm, ym, 0], rotation: {x: Math.PI / 2}, segments: 14, crease: 35}
    );
    // 축 방향 냉각 핀.
    for (let i = 0; i < 4; i++) {
      const a = Math.PI * (0.14 + (i * 0.72) / 3);
      mesh.box(rm * 0.12, rm * 0.24, lm - r * 0.2, {
        at: [xm + Math.cos(a) * rm * 1.02, ym + Math.sin(a) * rm * 1.02, 0],
        rotation: {z: a - Math.PI / 2},
      });
    }
    mesh.box(rm * 0.9, rm * 0.5, rm * 0.8, {at: [xm, ym + rm + rm * 0.2, -lm * 0.12]});
    mesh.material('steel');
    for (const sz of [1, -1]) {
      mesh.box(rm * 1.5, ym - rm * 0.7 - plateY, 0.05, {
        at: [xm, (ym - rm * 0.7 + plateY) / 2, sz * lm * 0.32],
      });
    }

    // 펌프(+X) — 크랭크실과 V 형 실린더 둘. 실린더는 냉각 핀 단면을 돌린 회전체다.
    const xp = k;
    const crankH = r * 1.0;
    const crankY = plateY + crankH / 2;
    mesh.material('steel');
    mesh.bevelBox(r * 0.95, crankH, r * 0.9, {at: [xp, crankY, 0], bevel: r * 0.06});
    // 핀은 촘촘하고 얇아야 냉각 핀으로 읽힌다. 듬성하면 나사산처럼 보인다.
    const barrel = r * 0.2;
    const fin = r * 0.31;
    const barrelL = r * 1.05;
    const headH = r * 0.24;
    const finned: P2[] = [
      [0, 0],
      [barrel, 0],
    ];
    const fins = 4;
    for (let i = 0; i < fins; i++) {
      const y = barrelL * (0.22 + (i * 0.66) / (fins - 1));
      const t = barrelL * 0.05;
      finned.push([barrel, y - t], [fin, y], [barrel, y + t]);
    }
    finned.push([barrel, barrelL], [0, barrelL]);
    for (const side of [1, -1]) {
      const tilt = side * 0.45;
      const base: [number, number, number] = [
        xp + side * r * 0.2,
        plateY + crankH - 0.01,
        0,
      ];
      const axis = [Math.sin(tilt), Math.cos(tilt)];
      mesh.material('steel');
      mesh.lathe(finned, {at: base, rotation: {z: -tilt}, segments: 8, crease: 50});
      // 헤드 — 실린더 끝에 얹힌 각진 덩어리.
      const reach = barrelL + headH / 2 - 0.005;
      const headC: [number, number, number] = [
        base[0] + axis[0] * reach,
        base[1] + axis[1] * reach,
        0,
      ];
      mesh.material('metal');
      mesh.bevelBox(fin * 2.1, headH, fin * 2.1, {
        at: headC,
        rotation: {z: -tilt},
        bevel: r * 0.03,
      });
      // 흡기 필터 — 헤드 위의 납작한 깡통. 윗면이 설비 꼭대기다.
      const filterBase = headC[1] + headH * 0.45;
      const filterH = Math.max(r * 0.15, topY - filterBase);
      mesh.material('rubber');
      mesh.cylinder(r * 0.24, r * 0.24, filterH, {
        at: [headC[0] + side * r * 0.06, filterBase + filterH / 2, 0],
        segments: 12,
      });
    }

    // 벨트 가드 — 전동기 풀리와 펌프 플라이휠을 감싼 판. 노란 가드가 이 기계를 알아보게 한다.
    const flyR = r * 0.6;
    const pulleyR = r * 0.3;
    const crankAxisY = plateY + crankH * 0.5;
    const guardZ = lm / 2 + r * 0.14;
    const guardT = r * 0.14;
    const guard = convexHull([
      ...circle(xm, ym, pulleyR + r * 0.06, 12),
      ...circle(xp, crankAxisY, flyR + r * 0.06, 16),
    ]);
    mesh.material('warning');
    mesh.extrude(guard, guardT, {at: [0, 0, guardZ]});
    // 가드 테두리 · 통풍 구멍(어두운 띠) — 판 하나보다 덮개로 읽힌다.
    mesh.material('steel');
    for (let i = 0; i < 3; i++) {
      mesh.box(r * 0.5, r * 0.035, 0.004, {
        at: [xp, crankAxisY + (i - 1) * r * 0.14, guardZ + guardT / 2 + 0.002],
      });
    }
    mesh.material('chrome');
    mesh.cylinder(r * 0.05, r * 0.05, guardZ - lm / 2, {
      at: [xm, ym, (lm / 2 + guardZ) / 2],
      rotation: {x: Math.PI / 2},
      segments: 8,
    });

    // 토출관 — 펌프 헤드에서 탱크 끝으로 내려간다.
    const pipeR = Math.max(0.012, r * 0.06);
    const pipeX = xp + r * 0.75;
    const pipeTop = plateY + crankH * 0.8;
    const pipeEnd = Math.min(hx + r * 0.2, pipeX + r * 0.35);
    mesh.material('chrome');
    mesh.cylinderBetween(
      [xp + r * 0.45, pipeTop, -r * 0.25],
      [pipeX, pipeTop, -r * 0.25],
      pipeR,
      {
        segments: 8,
      }
    );
    mesh.cylinderBetween(
      [pipeX, pipeTop, -r * 0.25],
      [pipeEnd, tankY + r * 0.6, -r * 0.25],
      pipeR,
      {
        segments: 8,
      }
    );

    // 압력 스위치 · 압력계 · 안전 밸브 — 전동기 쪽 탱크 위 라이저에 모인다.
    const sx = Math.max(-(hx + r * 0.05), xm - rm - r * 0.32);
    const sz = r * 0.3;
    const riserBase = tankY + Math.sqrt(1 - 0.09) * r - 0.01;
    const switchY = plateY + r * 0.65;
    mesh.material('chrome');
    mesh.cylinder(pipeR, pipeR, switchY - riserBase, {
      at: [sx, (switchY + riserBase) / 2, sz],
      segments: 8,
    });
    mesh.cylinder(pipeR * 0.8, pipeR * 1.1, r * 0.22, {
      at: [sx, riserBase + r * 0.11, -sz],
      segments: 8,
    });
    mesh.cylinder(pipeR * 0.5, pipeR * 1.4, r * 0.08, {
      at: [sx, riserBase + r * 0.26, -sz],
      segments: 8,
    });
    mesh.material('housing');
    mesh.bevelBox(r * 0.3, r * 0.34, r * 0.24, {
      at: [sx, switchY + r * 0.17, sz],
      bevel: r * 0.025,
    });
    mesh.material('signal');
    mesh.box(r * 0.08, r * 0.08, r * 0.05, {at: [sx, switchY + r * 0.38, sz]});
    // 압력계 — 앞(+Z)을 보는 다이얼.
    const gaugeY = switchY - r * 0.12;
    const gaugeZ = sz + r * 0.2;
    mesh.material('chrome');
    mesh.cylinder(r * 0.13, r * 0.13, r * 0.06, {
      at: [sx, gaugeY, gaugeZ],
      rotation: {x: Math.PI / 2},
      segments: 10,
    });
    mesh.cylinder(pipeR * 0.7, pipeR * 0.7, gaugeZ - sz, {
      at: [sx, gaugeY, (gaugeZ + sz) / 2],
      rotation: {x: Math.PI / 2},
      segments: 6,
    });
    mesh.material('paint');
    mesh.cylinder(r * 0.11, r * 0.11, 0.004, {
      at: [sx, gaugeY, gaugeZ + r * 0.03 + 0.002],
      rotation: {x: Math.PI / 2},
      segments: 10,
    });
    mesh.material('signal');
    mesh.box(r * 0.012, r * 0.09, 0.003, {
      at: [sx + r * 0.02, gaugeY + r * 0.02, gaugeZ + r * 0.03 + 0.005],
      rotation: {z: -0.7},
    });

    return mesh.finish();
  },
};

export default airCompressor;
