import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 배기 굴뚝(자립 스택).
 *
 * 세장비가 큰 물건이라 다른 설비와 실루엣이 겹치지 않는다. 사다리와 정상부
 * 플랫폼을 그리는 이유는 장식이 아니라 점검 동선이 있다는 표시이고, 가이 와이어
 * 대신 삼각 지지대를 쓴 것은 와이어 앵커까지 그리면 발자국이 실제보다 훨씬
 * 커 보이기 때문이다.
 *
 * 콘크리트 기초 위 베이스 링(가셋 · 앵커 너트)에서 몸통이 아주 약간 가늘어지며 오르고, 아래쪽
 * 옆구리로 연도(브리칭)가 물린다. 위쪽 3 분의 1 에는 적백 항공 장애 띠, 꼭대기 바로 아래에는 측정구와
 * 난간 두른 점검 플랫폼이 있다.
 */
const exhaustStack: ParametricBuilder = {
  id: 'exhaust-stack',
  nameKey: 'exhaustStack',
  category: 'infrastructure',
  tags: ['stack', 'chimney', 'exhaust', 'flue', 'outdoor'],
  params: {
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 8,
      min: 3,
      max: 25,
      step: 0.5,
      unit: 'm',
    },
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 0.7,
      min: 0.3,
      max: 2,
      step: 0.05,
      unit: 'm',
    },
    ladder: {kind: 'boolean', labelKey: 'ladder', default: true},
  },
  build(params: ParamValues) {
    const height = num(params.height, 8);
    const diameter = num(params.diameter, 0.7);
    const ladder = bool(params.ladder, true);

    const r = diameter / 2;
    const baseR = Math.max(r * 1.8, diameter * 0.9);
    const baseH = 0.25;
    const shaftH = height - baseH;
    const topR = r * 0.92;
    /** 높이 y 에서 몸통 반지름 — 위로 갈수록 아주 약간 가늘어진다. 띠 · 이음이 이 곡선을 따라야 뜨지 않는다. */
    const shaftR = (y: number) =>
      r + (topR - r) * Math.min(1, Math.max(0, (y - baseH) / shaftH));
    const outletY = height - 0.03;
    const deckY = height - 0.5;

    const mesh = new MeshBuilder();

    // 기초 — 모따기한 콘크리트 받침.
    mesh.material('concrete');
    mesh.lathe(
      [
        [baseR * 1.05, 0],
        [baseR * 1.05, baseH * 0.7],
        [baseR, baseH],
        [0, baseH],
      ],
      {segments: 20, crease: 30}
    );
    // 삼각 지지대의 발 받침.
    const braceH = shaftH * 0.3;
    const braceOut = baseR * 1.5;
    const braceAngles = [0, 1, 2].map(i => (i / 3) * Math.PI * 2 + Math.PI / 6);
    for (const a of braceAngles) {
      mesh.box(0.14, 0.1, 0.14, {
        at: [Math.cos(a) * braceOut, 0.05, Math.sin(a) * braceOut],
      });
    }

    // 몸통 — 베이스 링에서 배출구 테까지 한 회전체. 배출구는 살짝 벌어진 테로 끝난다.
    mesh.material('metal');
    mesh.lathe(
      [
        [r, baseH + 0.03],
        [topR, outletY - 0.06],
        [topR * 1.06, outletY - 0.05],
        [topR * 1.06, outletY],
        [topR * 0.96, outletY],
        [topR * 0.96, outletY - 0.3],
        [0, outletY - 0.3],
      ],
      {segments: 24, crease: 30}
    );
    // 연도(브리칭) — 아래쪽 옆구리로 들어오는 배기 덕트와 끝 플랜지. 지지대 사이(210°)로 낸다.
    const ductA = (Math.PI * 7) / 6;
    const ductR = r * 0.55;
    const ductY = baseH + Math.min(1.2, shaftH * 0.12) + ductR;
    const ductEnd = Math.min(braceOut * 0.95, r + Math.max(0.3, r * 0.9));
    const dir = (t: number): [number, number, number] => [
      Math.cos(ductA) * t,
      ductY,
      Math.sin(ductA) * t,
    ];
    mesh.cylinderBetween(dir(r * 0.5), dir(ductEnd - 0.03), ductR, {
      segments: 16,
      caps: false,
    });
    // 측정구 둘 — 플랫폼 아래, 서로 90° 떨어진 짧은 노즐(배출 가스 시료 채취).
    const portY = deckY - 0.45;
    const portR = Math.max(0.03, r * 0.1);
    const ports = [Math.PI * 0.25, Math.PI * 0.75];
    for (const a of ports) {
      mesh.cylinderBetween(
        [Math.cos(a) * topR * 0.9, portY, Math.sin(a) * topR * 0.9],
        [Math.cos(a) * (topR + 0.14), portY, Math.sin(a) * (topR + 0.14)],
        portR,
        {segments: 10, caps: false}
      );
    }

    // 짙은 강재 — 베이스 링 · 가셋 · 지지대 · 칼라 · 이음 플랜지 · 덕트 플랜지 · 플랫폼 바닥.
    mesh.material('steel');
    const ringR = Math.min(baseR * 0.95, r * 1.5);
    mesh.cylinder(ringR, ringR, 0.03, {at: [0, baseH + 0.015, 0], segments: 20});
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const gh = Math.min(0.5, r * 0.9);
      mesh.extrude(
        [
          [0, 0],
          [ringR - r - 0.01, 0],
          [0, gh],
        ],
        0.016,
        {at: [Math.cos(a) * r, baseH + 0.03, Math.sin(a) * r], rotation: {y: -a}}
      );
    }
    const collarY = baseH + braceH;
    mesh.cylinder(shaftR(collarY) + 0.02, shaftR(collarY) + 0.02, 0.12, {
      at: [0, collarY, 0],
      segments: 20,
      caps: false,
    });
    for (const a of braceAngles) {
      mesh.cylinderBetween(
        [Math.cos(a) * braceOut, 0.1, Math.sin(a) * braceOut],
        [
          Math.cos(a) * (shaftR(collarY) + 0.01),
          collarY,
          Math.sin(a) * (shaftR(collarY) + 0.01),
        ],
        0.04,
        {segments: 8, caps: false}
      );
    }
    const joints = Math.max(1, Math.round(shaftH / 3));
    for (let i = 1; i <= joints; i++) {
      const y = baseH + (i * shaftH) / (joints + 1);
      const jr = shaftR(y) * 1.1;
      mesh.cylinder(jr, jr, 0.06, {at: [0, y, 0], segments: 20});
    }
    mesh.cylinderBetween(dir(ductEnd - 0.03), dir(ductEnd), ductR * 1.35, {
      segments: 16,
    });
    for (const a of ports) {
      mesh.cylinderBetween(
        [Math.cos(a) * (topR + 0.14), portY, Math.sin(a) * (topR + 0.14)],
        [Math.cos(a) * (topR + 0.16), portY, Math.sin(a) * (topR + 0.16)],
        portR * 1.8,
        {segments: 10}
      );
    }
    // 플랫폼 바닥(그레이팅) 고리.
    mesh.arcBand(shaftR(deckY) - 0.005, r * 1.75, 0.05, 360, {
      at: [0, deckY, 0],
      segments: 20,
    });

    // 앵커 너트.
    mesh.material('metal');
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      mesh.box(0.05, 0.05, 0.05, {
        at: [Math.cos(a) * (ringR - 0.05), baseH + 0.055, Math.sin(a) * (ringR - 0.05)],
        rotation: {y: -a},
      });
    }

    // 항공 장애 표시 — 위쪽 3 분의 1 에 적 · 백 · 적 · 백 · 적. 몸통보다 2 mm 띄워 같은 면에 겹치지 않는다.
    const bandLo = baseH + shaftH * 0.62;
    const bandHi = deckY - 0.7;
    const bandCount = 5;
    const bandH = (bandHi - bandLo) / bandCount;
    for (const key of ['signal', 'paint'] as const) {
      mesh.material(key);
      for (let i = key === 'signal' ? 0 : 1; i < bandCount; i += 2) {
        const y0 = bandLo + i * bandH;
        const y1 = y0 + bandH;
        mesh.cylinder(shaftR(y1) + 0.003, shaftR(y0) + 0.003, bandH, {
          at: [0, (y0 + y1) / 2, 0],
          segments: 24,
          caps: false,
        });
      }
    }

    // 정상부 난간 — 기둥 여덟, 가운데 손잡이 · 윗 손잡이 둘. 전고가 파라미터와 정확히 맞도록
    // 제일 높은 파트(윗 손잡이)의 윗면을 height 에 맞춘다.
    mesh.material('warning');
    const railR = r * 1.6;
    const tube = 0.022;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      mesh.box(0.04, height - tube - deckY, 0.04, {
        at: [Math.cos(a) * railR, (height - tube + deckY) / 2, Math.sin(a) * railR],
        rotation: {y: -a},
      });
    }
    for (const y of [height - tube, deckY + 0.25]) {
      mesh.torus(railR, tube, {at: [0, y, 0], segments: 20, tubeSegments: 4});
    }
    // 발끝막이(토 보드).
    mesh.cylinder(r * 1.75, r * 1.75, 0.1, {
      at: [0, deckY + 0.075, 0],
      segments: 20,
      caps: false,
    });

    if (ladder) {
      // 고정 사다리 — 레일 둘 · 가로대 · 몸통에 물린 이격 브래킷. 케이지는 vertical-ladder 빌더의 몫이라
      // 여기서는 레일만 둔다(굴뚝에 케이지까지 그리면 몸통이 가려진다).
      mesh.material('metal');
      const ladderZ = r + 0.12;
      const ladderTop = deckY + 0.05;
      const railLen = ladderTop - baseH;
      for (const dx of [-0.16, 0.16]) {
        mesh.box(0.035, railLen, 0.035, {at: [dx, baseH + railLen / 2, ladderZ]});
      }
      const rungs = Math.max(4, Math.round(shaftH / 0.35));
      for (let i = 0; i < rungs; i++) {
        const y = baseH + 0.2 + (i * (shaftH * 0.9)) / rungs;
        if (y > ladderTop - 0.1) {
          break;
        }
        mesh.box(0.32, 0.025, 0.025, {at: [0, y, ladderZ]});
      }
      const brackets = Math.max(2, Math.round(railLen / 2));
      for (let i = 0; i < brackets; i++) {
        const y = baseH + 0.4 + (i * (railLen - 0.8)) / Math.max(1, brackets - 1);
        const inner = shaftR(y) - 0.01;
        for (const dx of [-0.16, 0.16]) {
          mesh.box(0.03, 0.03, ladderZ - inner, {at: [dx, y, (ladderZ + inner) / 2]});
        }
      }
    }

    return mesh.finish();
  },
};

export default exhaustStack;
