import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 경사 컨베이어(층간 이송).
 *
 * 길이 +X · 폭 Z · 바닥 y = 0 규약을 따르되, 짐이 흘러 올라가는 방향이 +X 다.
 * 양 끝에 짧은 수평 구간을 두는 이유는 실물이 그렇기 때문이다 — 경사면이 바닥에
 * 바로 꽂히면 짐을 실을 자리가 없고, 위쪽도 마찬가지로 받아 넘길 자리가 필요하다.
 *
 * 모습은 직선 벨트 컨베이어와 한 계열이다 — 알루미늄 측판이 꺾이는 자리에서 접혀 이어지고,
 * 벨트는 양 끝 드럼에서 되감긴다. 위쪽 수평 구간 아래에 구동 모터가 매달리고, 다리는
 * 높이 조절 발 위에 서며 키가 큰 다리는 X 자 버팀으로 묶인다.
 */
const conveyorIncline: ParametricBuilder = {
  id: 'conveyor-incline',
  nameKey: 'conveyorIncline',
  category: 'conveyor',
  tags: ['conveyor', 'incline', 'belt', 'elevator', 'transport'],
  anim: [{name: 'speed', kind: 'beltScroll'}],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 6,
      min: 2,
      max: 20,
      step: 0.5,
      unit: 'm',
    },
    rise: {
      kind: 'number',
      labelKey: 'rise',
      default: 2,
      min: 0.5,
      max: 8,
      step: 0.1,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 0.6,
      min: 0.2,
      max: 1.6,
      step: 0.05,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const length = num(params.length, 6);
    const rise = num(params.rise, 2);
    const width = num(params.width, 0.6);

    const hx = length / 2;
    const lowY = 0.75;
    const highY = lowY + rise;
    // 수평 구간은 전장의 1/5 씩, 짧은 컨베이어에서도 최소 0.4 m 는 남긴다.
    const flat = Math.max(0.4, Math.min(length * 0.2, 1.5));
    const runX = length - flat * 2;
    const angle = Math.atan2(rise, runX);
    const slopeLen = Math.hypot(runX, rise);
    /** x 에서의 벨트 중심 높이. */
    const deckAt = (x: number): number => {
      const t = (x - (-hx + flat)) / runX;
      return t <= 0 ? lowY : t >= 1 ? highY : lowY + rise * t;
    };

    const beltT = 0.06;
    const frameT = 0.07;
    const frameH = 0.16;
    const frameZ = width / 2 + frameT / 2;
    const frameOut = width / 2 + frameT;
    const legW = 0.06;

    /** 아래 수평 · 경사 · 위 수평 세 토막을 같은 단면으로 그린다(벨트 중심에서 dy 아래). */
    const run3 = (
      dy: number,
      draw: (len: number, at: [number, number], rot: number) => void
    ) => {
      draw(flat, [-hx + flat / 2, lowY + dy], 0);
      draw(slopeLen, [0, (lowY + highY) / 2 + dy], angle);
      draw(flat, [hx - flat / 2, highY + dy], 0);
    };

    const mesh = new MeshBuilder();

    // 벨트 — 아래 수평 · 경사 · 위 수평 세 토막. 경사 토막은 중점에 각도를 준다.
    // 양 끝 드럼을 벨트 재질로 감싸고, 아래로 돌아오는 리턴 벨트도 같은 재질로 둔다.
    const headR = 0.09;
    const tailR = 0.08;
    const headX = hx - 0.06;
    const tailX = -hx + 0.06;
    mesh.material('belt');
    run3(0, (len, [x, y], rot) => {
      mesh.box(len, beltT, width, {at: [x, y, 0], rotation: {z: rot}});
    });
    run3(-0.13, (len, [x, y], rot) => {
      mesh.box(len, 0.012, width * 0.98, {at: [x, y, 0], rotation: {z: rot}});
    });
    const headY = highY + beltT / 2 - headR;
    const tailY = lowY + beltT / 2 - tailR;
    mesh.cylinder(headR, headR, width, {
      at: [headX, headY, 0],
      rotation: {x: Math.PI / 2},
      segments: 14,
    });
    mesh.cylinder(tailR, tailR, width, {
      at: [tailX, tailY, 0],
      rotation: {x: Math.PI / 2},
      segments: 14,
    });

    // 측판 — 벨트 양옆을 따라 같은 세 토막의 알루미늄 프로파일. 벨트보다 3cm 높게 올라와
    // 경사면에서 짐이 옆으로 흐르지 않게 한다.
    mesh.material('metal');
    for (const zs of [1, -1]) {
      run3(-0.02, (len, [x, y], rot) => {
        mesh.bevelBox(len, frameH, frameT, {
          at: [x, y, zs * frameZ],
          rotation: {z: rot},
          bevel: 0.01,
        });
      });
    }

    // 꺾이는 자리 — 토막 사이의 쐐기 틈을 이등분 방향의 짧은 토막으로 메워 측판이 접혀
    // 이어진 것처럼 보이게 한다. 같은 재질 · 같은 면이라 겹쳐도 깜빡이지 않는다.
    const miter = frameH * Math.tan(angle / 2) + 0.01;
    for (const [x, y] of [
      [-hx + flat, lowY - 0.02],
      [hx - flat, highY - 0.02],
    ] as const) {
      for (const zs of [1, -1]) {
        mesh.box(miter, frameH, frameT, {
          at: [x, y, zs * frameZ],
          rotation: {z: angle / 2},
        });
      }
    }

    // 드럼 축과 플랜지 베어링. 축은 측판을 뚫고 나와 바깥면 베어링에 물린다.
    const driveRoom = flat >= 0.75 && highY - 0.1 >= 0.6;
    mesh.material('chrome');
    for (const [x, y] of [
      [headX, headY],
      [tailX, tailY],
    ] as const) {
      mesh.cylinder(0.02, 0.02, frameOut * 2 + 0.06, {
        at: [x, y, 0],
        rotation: {x: Math.PI / 2},
        segments: 8,
      });
    }
    mesh.material('steel');
    for (const [x, y, head] of [
      [headX, headY, true],
      [tailX, tailY, false],
    ] as const) {
      for (const zs of [1, -1]) {
        if (driveRoom && head && zs < 0) {
          continue;
        }
        mesh.box(0.1, 0.1, 0.008, {at: [x, y, zs * (frameOut + 0.004)]});
      }
    }

    // 다리 — 경사 구간 아래는 길이가 제각각이라 x 를 따라 높이를 계산한다. 기둥은 측판
    // 바로 밑에 서고, 높이 조절 발 위에 앉는다. 키가 큰 스탠드는 X 자 버팀을 더한다.
    const legs = Math.max(2, Math.round(length / 2.2) + 1);
    const footTop = 0.06;
    const legXs: number[] = [];
    for (let i = 0; i < legs; i++) {
      legXs.push(-hx + 0.25 + (i * (length - 0.5)) / (legs - 1));
    }
    mesh.material('frame');
    for (const x of legXs) {
      // 경사 구간에서는 측판 밑면이 기울어 있으므로 기둥 윗끝을 낮은 모서리에 맞춘다.
      const sloped = x > -hx + flat && x < hx - flat;
      const tilt = sloped ? angle : 0;
      const top =
        deckAt(x) - 0.02 - frameH / 2 / Math.cos(tilt) - Math.tan(tilt) * legW * 0.5;
      const legH = top - footTop;
      for (const zs of [1, -1]) {
        mesh.box(legW, legH, legW, {at: [x, footTop + legH / 2, zs * frameZ]});
      }
      const tieY = footTop + Math.min(0.25, legH * 0.35);
      mesh.box(0.045, 0.045, frameZ * 2 - legW, {at: [x, tieY, 0]});
      if (legH > 1.2) {
        const braceTop = top - 0.15;
        for (const zs of [1, -1]) {
          mesh.beam(
            [x, tieY + 0.03, zs * (frameZ - legW / 2)],
            [x, braceTop, -zs * (frameZ - legW / 2)],
            0.03
          );
        }
        mesh.box(0.045, 0.045, frameZ * 2 - legW, {at: [x, braceTop, 0]});
      }
    }
    mesh.material('rubber');
    for (const x of legXs) {
      for (const zs of [1, -1]) {
        mesh.cylinder(0.05, 0.05, 0.02, {at: [x, 0.01, zs * frameZ], segments: 6});
      }
    }
    mesh.material('chrome');
    for (const x of legXs) {
      for (const zs of [1, -1]) {
        mesh.cylinder(0.012, 0.012, footTop - 0.02, {
          at: [x, (footTop + 0.02) / 2, zs * frameZ],
          segments: 6,
          caps: false,
        });
      }
    }

    // 구동부 — 위쪽 수평 구간 아래에 매달린 감속기와 모터. 모터 축은 벨트 폭 방향이라
    // 옆으로 튀어나오지 않고, 감속기 출력은 측판 바깥의 체인 커버를 지나 머리 드럼에 이어진다.
    if (driveRoom) {
      const frameBottom = highY - 0.1;
      const x0 = hx - 0.45;
      const boxY = frameBottom - 0.097;
      const gearZ = -frameOut + 0.064;
      mesh.material('steel');
      mesh.box(0.2, 0.012, frameZ * 2 + 0.05, {at: [x0, frameBottom - 0.006, 0]});
      mesh.material('housing');
      mesh.bevelBox(0.17, 0.17, 0.13, {at: [x0, boxY, gearZ], bevel: 0.012});
      const motorLen = Math.min(0.34, Math.max(0.12, width * 0.6));
      const motorR = 0.065;
      mesh.lathe(
        [
          [0.07, 0],
          [motorR, 0.01],
          [motorR, motorLen * 0.82],
          [motorR - 0.006, motorLen * 0.84],
        ],
        {at: [x0, boxY, gearZ + 0.065], rotation: {x: Math.PI / 2}, segments: 12}
      );
      mesh.lathe(
        [
          [motorR - 0.004, motorLen * 0.84],
          [motorR - 0.004, motorLen],
          [motorR * 0.5, motorLen + 0.012],
          [0, motorLen + 0.012],
        ],
        {
          at: [x0, boxY, gearZ + 0.065],
          rotation: {x: Math.PI / 2},
          segments: 12,
          material: 'steel',
        }
      );
      // 체인 커버 — 단면은 반시계로 돈다(드럼 쪽 반원을 먼저, 감속기 쪽 반원을 이어서).
      const guard: [number, number][] = [];
      const dir = Math.atan2(headY - boxY, headX - x0);
      for (const [cx, cy, start] of [
        [headX, headY, dir - Math.PI / 2],
        [x0, boxY, dir + Math.PI / 2],
      ] as const) {
        for (let k = 0; k <= 6; k++) {
          const a = start + (Math.PI * k) / 6;
          guard.push([cx + Math.cos(a) * 0.055, cy + Math.sin(a) * 0.055]);
        }
      }
      mesh.extrude(guard, 0.024, {at: [0, 0, -(frameOut + 0.013)]});
    }

    // 경사면의 미끄럼 방지 크리트. 이 가로 돌기가 있어야 짐이 굴러 내리지
    // 않는 경사 컨베이어로 읽힌다.
    mesh.material('rubber');
    const cleats = Math.max(3, Math.round(slopeLen / 0.5));
    for (let i = 0; i < cleats; i++) {
      const t = (i + 0.5) / cleats;
      const x = -hx + flat + runX * t;
      mesh.box(0.06, 0.07, width * 0.94, {
        at: [x, lowY + rise * t + beltT / 2 + 0.03, 0],
        rotation: {z: angle},
      });
    }

    return mesh.finish();
  },
};

export default conveyorIncline;
