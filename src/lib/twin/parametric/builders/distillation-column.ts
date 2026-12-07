import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';
import {
  ALONG_MINUS_Y,
  dishedHead,
  nozzle,
  ringSegments,
} from '@/lib/twin/parametric/builders/vessel';

/** 사다리 발판 최대 개수. 40 m 탑을 0.3 m 간격으로 채우면 정점 예산이 무너진다. */
const MAX_RUNGS = 42;

/**
 * 증류탑(공정 컬럼).
 *
 * 스커트 위에 선 키 큰 압력 용기다. 플랜트에서 가장 높은 구조물이라 부지 배치의
 * 기준점이 되고, 화면에서도 이것이 서면 축척이 잡힌다.
 *
 * 플랫폼 링을 270° 로 끊은 이유: 나머지 90° 가 사다리가 지나는 자리다. 실물도 링을
 * 한 바퀴 두르지 않고 사다리 통로를 비워 둔다.
 */
const distillationColumn: ParametricBuilder = {
  id: 'distillation-column',
  nameKey: 'distillationColumn',
  category: 'storage',
  tags: ['column', 'tower', 'vessel', 'process', 'plant', 'distillation'],
  params: {
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 1.6,
      min: 0.6,
      max: 5,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 14,
      min: 4,
      max: 40,
      step: 0.5,
      unit: 'm',
    },
    platforms: {kind: 'integer', labelKey: 'platforms', default: 3, min: 0, max: 6},
    skirtHeight: {
      kind: 'number',
      labelKey: 'skirtHeight',
      default: 1.2,
      min: 0.3,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    ladder: {kind: 'boolean', labelKey: 'ladder', default: true},
  },
  build(params: ParamValues) {
    const diameter = num(params.diameter, 1.6);
    const height = num(params.height, 14);
    // `int()` 는 하한이 1 이라 여기서는 못 쓴다 — 플랫폼 0 개가 유효한 값이다.
    const platforms = Math.max(0, Math.min(6, Math.round(num(params.platforms, 3))));
    const skirtHeight = num(params.skirtHeight, 1.2);
    const ladder = bool(params.ladder, true);

    const mesh = new MeshBuilder();
    const r = diameter / 2;
    const segments = ringSegments(r);
    const rise = r * 0.5;
    const skirtTop = Math.min(skirtHeight, height * 0.35);
    const shellBottom = skirtTop + rise;
    const shellTop = Math.max(shellBottom + 0.5, height - rise);

    // 스커트 — 탑을 기초에 앉히는 원통. 다리 넷으로 세우지 않는 것이 탑의 특징이다.
    mesh.material('frame');
    mesh.cylinder(r * 0.98, r * 1.02, skirtTop, {
      at: [0, skirtTop / 2, 0],
      segments,
      caps: false,
    });
    mesh.material('metal');
    mesh.cylinder(r * 1.24, r * 1.24, 0.06, {at: [0, 0.03, 0], segments});
    // 스커트 통기구 — 밀폐된 원통이 아님을 보이는 구멍 자리.
    mesh.material('frame');
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      // 면을 원통에 붙이려면 로컬 +Z(얇은 축)가 반지름 방향이어야 한다.
      // `{y: θ}` 는 로컬 각 b 를 세계 각 b − θ 로 보내므로 θ = π/2 − a 다.
      mesh.box(0.16, Math.min(0.3, skirtTop * 0.4), 0.05, {
        at: [Math.cos(a) * r, skirtTop * 0.45, Math.sin(a) * r],
        rotation: {y: Math.PI / 2 - a},
      });
    }

    // 동체와 위아래 접시형 헤드.
    mesh.material('metal');
    mesh.cylinder(r, r, shellTop - shellBottom, {
      at: [0, (shellTop + shellBottom) / 2, 0],
      segments,
      caps: false,
    });
    dishedHead(mesh, {at: [0, shellTop, 0], radius: r, rise, material: 'metal'});
    dishedHead(mesh, {
      at: [0, shellBottom, 0],
      radius: r,
      rise,
      rotation: ALONG_MINUS_Y,
      material: 'metal',
    });

    // 원주 용접선 — 동체가 몇 단으로 이어졌는지 보인다.
    mesh.material('frame');
    const seams = Math.max(1, Math.min(5, Math.floor((shellTop - shellBottom) / 3.2)));
    for (let i = 1; i <= seams; i++) {
      const y = shellBottom + ((shellTop - shellBottom) * i) / (seams + 1);
      mesh.cylinder(r + 0.01, r + 0.01, 0.03, {at: [0, y, 0], segments, caps: false});
    }

    // 노즐 — 상부 증기 라인, 중단 공급, 하부 인출.
    nozzle(mesh, {
      at: [0, shellTop + rise * 0.9, 0],
      radius: Math.max(0.07, r * 0.22),
      length: r * 0.5,
    });
    for (const [t, side] of [
      [0.62, 1],
      [0.3, -1],
    ] as const) {
      const y = shellBottom + (shellTop - shellBottom) * t;
      nozzle(mesh, {
        at: [side * r * 0.98, y, 0],
        rotation: {z: side > 0 ? -Math.PI / 2 : Math.PI / 2},
        radius: Math.max(0.05, r * 0.15),
        length: r * 0.45,
      });
    }
    nozzle(mesh, {
      at: [0, shellBottom - rise * 0.85, 0],
      rotation: ALONG_MINUS_Y,
      radius: Math.max(0.05, r * 0.16),
      length: Math.max(0.15, skirtTop * 0.4),
    });

    // 플랫폼 — 링 데크 + 난간. 사다리가 지나갈 90° 를 비운다.
    const platformYs: number[] = [];
    for (let i = 0; i < platforms; i++) {
      const t = (i + 1) / (platforms + 1);
      platformYs.push(shellBottom + (shellTop - shellBottom) * t);
    }
    const deckOut = r + Math.max(0.7, r * 0.6);
    // 링을 45° 돌려 비는 90° 가 사다리(-Z) 앞에 오게 한다. 돌리지 않으면 틈이
    // 엉뚱한 방향으로 열려 사다리가 데크를 뚫고 올라간다.
    const GAP = Math.PI / 4;
    const SWEEP = 270;
    for (const y of platformYs) {
      mesh.material('frame');
      mesh.arcBand(r + 0.04, deckOut, 0.05, SWEEP, {
        at: [0, y, 0],
        rotation: {y: GAP},
        segments: 14,
      });
      mesh.material('metal');
      for (const railY of [y + 0.5, y + 1]) {
        mesh.arcBand(deckOut - 0.05, deckOut, 0.035, SWEEP, {
          at: [0, railY, 0],
          rotation: {y: GAP},
          segments: 14,
        });
      }
      for (let i = 0; i <= 5; i++) {
        const wa = (i / 5) * SWEEP * (Math.PI / 180) - GAP;
        mesh.box(0.05, 1, 0.05, {
          at: [
            Math.cos(wa) * (deckOut - 0.04),
            y + 0.5,
            Math.sin(wa) * (deckOut - 0.04),
          ],
        });
      }
      // 브래킷 — 데크가 동체에 어떻게 붙는지. 긴 축(로컬 +X)이 반지름 방향이라
      // 회전은 −(세계 각)이다.
      mesh.material('frame');
      for (let i = 0; i < 3; i++) {
        const wa = ((i + 0.5) / 3) * SWEEP * (Math.PI / 180) - GAP;
        mesh.box(deckOut - r, 0.05, 0.06, {
          at: [
            Math.cos(wa) * ((r + deckOut) / 2),
            y - 0.12,
            Math.sin(wa) * ((r + deckOut) / 2),
          ],
          rotation: {y: -wa},
        });
      }
    }

    if (ladder) {
      // 케이지 사다리 — 플랫폼이 비워 둔 자리(-Z 쪽)를 타고 오른다.
      const lz = -(r + 0.3);
      const top = platformYs.length > 0 ? platformYs[platformYs.length - 1] : shellTop;
      mesh.material('frame');
      for (const dx of [0.22, -0.22]) {
        mesh.box(0.05, top, 0.05, {at: [dx, top / 2, lz]});
      }
      const pitch = Math.max(0.3, top / MAX_RUNGS);
      const rungs = Math.max(2, Math.floor(top / pitch) - 1);
      mesh.material('metal');
      for (let i = 1; i <= rungs; i++) {
        mesh.box(0.44, 0.03, 0.03, {at: [0, (top * i) / (rungs + 1), lz]});
      }
      // 후프 — 2.2 m 위부터. 규격도 그 아래에는 두지 않는다.
      const hoops = Math.min(6, Math.floor((top - 2.2) / 1.5));
      for (let i = 0; i < hoops; i++) {
        // 후프는 -Z 쪽 반원이다. 세계 각이 a − θ 이므로 [180°, 360°] 을 덮으려면
        // θ = −180° 다(사다리가 지나는 +Z 쪽이 열린 채로 남는다).
        mesh.arcBand(0.36, 0.4, 0.05, 180, {
          at: [0, 2.2 + i * ((top - 2.4) / Math.max(1, hoops)), lz - 0.05],
          rotation: {y: -Math.PI},
          segments: 8,
        });
      }
    }

    return mesh.finish();
  },
};

export default distillationColumn;
