import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';
import {
  boltCircle,
  dishedHead,
  girthSeam,
  ladder as fixedLadder,
  nameplate,
  nozzle,
  ringSegments,
} from '@/lib/twin/parametric/builders/vessel';

/** 사다리 발판 최대 개수. 40 m 탑을 0.3 m 간격으로 채우면 정점 예산이 무너진다. */
const MAX_RUNGS = 42;

/** 세계 XZ 의 방위(라디안)에서 반지름 `radius`, 높이 `y` 인 점. 0 이 +X, π/2 가 +Z 다. */
function polar(angle: number, radius: number, y: number): Vec3 {
  return [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
}

/** 방위 `angle` 에서 바깥(반지름 방향)으로 자라는 노즐의 회전. 로컬 +Y 를 (cos a, 0, sin a) 로 보낸다. */
function outward(angle: number) {
  return {x: Math.PI / 2, y: Math.PI / 2 - angle};
}

const DEG = Math.PI / 180;

/**
 * 증류탑(공정 컬럼).
 *
 * 스커트 위에 선 키 큰 압력 용기다. 플랜트에서 가장 높은 구조물이라 부지 배치의
 * 기준점이 되고, 화면에서도 이것이 서면 축척이 잡힌다.
 *
 * 모습: 콘크리트 기초 위의 내화 피복 스커트(출입구 · 앵커 볼트), 원주 용접선이 지나는 동체와 2:1 타원 머리,
 * 정수리에서 엘보로 꺾여 옆면을 타고 내려가는 오버헤드 증기 배관, 공급 · 환류 노즐, 하부 액면 게이지, 플랫폼
 * 높이의 맨홀, 노란 난간을 두른 플랫폼, 케이지 사다리.
 *
 * 플랫폼 링을 270° 로 끊은 이유: 나머지 90° 가 사다리가 지나는 자리다. 실물도 링을
 * 한 바퀴 두르지 않고 사다리 통로를 비워 둔다.
 *
 * 플랫폼이 넷 이상이면 맨홀을 하나로, 다섯 이상이면 발끝막이를 뺀다. 탑이 24 m 를 넘으면 용접선 · 앵커 ·
 * 배관 가이드 · 케이지 후프 · 가운데 난간까지 덜어 낸다 — 가장 큰 탑(40 m · 플랫폼 여섯)도 정점 예산 안에
 * 들어야 하고, 그만한 탑은 멀리서 보므로 그 차이가 보이지 않는다. 덜어 내는 단계마다 플랫폼 한 벌이 더하는
 * 정점이 덜어 낸 것보다 많아, 플랫폼을 늘리면 정점은 늘 는다.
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
    // 키 큰 탑(24 m 초과)은 멀리서 보므로 용접선 · 맨홀 · 앵커 · 가이드를 덜어 정점 예산을 지킨다.
    const tall = height > 24;

    // ── 기초 · 스커트 ───────────────────────────────────────────
    // 팔각 콘크리트 기초. 스커트 높이의 일부를 차지한다(탑의 전체 키는 그대로).
    const plinth = Math.min(0.25, skirtTop * 0.3);
    mesh.material('concrete');
    mesh.cylinder(r * 1.24, r * 1.24, plinth, {at: [0, plinth / 2, 0], segments: 8});
    // 베이스 링과 앵커 볼트 — 탑이 볼트 몇 개로 기초에 묶여 있다는 것이 보인다.
    const ringT = Math.min(0.04, skirtTop * 0.1);
    mesh.material('steel');
    mesh.cylinder(r * 1.12, r * 1.12, ringT, {
      at: [0, plinth + ringT / 2, 0],
      segments,
    });
    const anchor = Math.max(0.03, Math.min(0.08, r * 0.05));
    boltCircle(mesh, {
      at: [0, plinth + ringT + anchor * 0.6, 0],
      radius: r * 1.07,
      count: r < 1 || tall ? 8 : 12,
      size: anchor,
      height: anchor * 1.2,
      phase: Math.PI / 8,
    });
    // 스커트 — 동체 아래 끝(머리와 동체가 만나는 선)까지 올라가 바닥 머리를 감싼다. 내화 피복이라 콘크리트 색이다.
    const skirtBase = plinth + ringT;
    const skirtH = shellBottom - skirtBase;
    mesh.material('concrete');
    mesh.cylinder(r * 1.0, r * 1.03, skirtH, {
      at: [0, skirtBase + skirtH / 2, 0],
      segments,
      caps: false,
    });
    // 스커트 출입구 — 정면. 둥근 개구부 테두리와 안쪽의 어둠.
    const doorR = Math.min(0.3, r * 0.32, skirtH * 0.4);
    if (doorR > 0.08) {
      const doorY = skirtBase + Math.max(doorR + 0.08, Math.min(skirtH * 0.45, 0.7));
      mesh.material('rubber');
      mesh.cylinder(doorR * 0.92, doorR * 0.92, 0.02, {
        at: [0, doorY, r * 1.015],
        rotation: {x: Math.PI / 2},
        segments: 14,
      });
      mesh.material('steel');
      mesh.cylinder(doorR, doorR, 0.08, {
        at: [0, doorY, r * 1.02],
        rotation: {x: Math.PI / 2},
        segments: 14,
        caps: false,
      });
    }

    // ── 동체 ────────────────────────────────────────────────────
    mesh.material('metal');
    mesh.cylinder(r, r, shellTop - shellBottom, {
      at: [0, (shellTop + shellBottom) / 2, 0],
      segments,
      caps: false,
    });
    // 바닥 머리는 스커트 안에 숨으므로 그리지 않는다. 위 머리만.
    dishedHead(mesh, {at: [0, shellTop, 0], radius: r, rise, material: 'metal'});
    // 원주 용접선 — 동체가 몇 단으로 이어졌는지 보인다. 머리와 동체의 이음도 한 줄.
    const seams = Math.max(
      1,
      Math.min(tall ? 2 : 3, Math.floor((shellTop - shellBottom) / 4))
    );
    for (let i = 1; i <= seams; i++) {
      const y = shellBottom + ((shellTop - shellBottom) * i) / (seams + 1);
      girthSeam(mesh, {at: [0, y, 0], radius: r, segments});
    }
    girthSeam(mesh, {at: [0, shellTop, 0], radius: r, segments});

    // ── 노즐 · 배관 ─────────────────────────────────────────────
    // 정수리 증기 노즐과 오버헤드 배관 — 엘보로 꺾여 +X 옆면을 타고 내려간다. 탑을 탑답게 만드는 선이다.
    const pr = Math.max(0.05, Math.min(0.22, r * 0.12));
    const crownNeck = Math.max(0.12, rise * 0.25);
    const vaporR = pr * 1.15;
    nozzle(mesh, {
      at: [0, shellTop + rise * 0.97, 0],
      radius: vaporR,
      length: crownNeck,
    });
    const yF = shellTop + rise * 0.97 + crownNeck + vaporR * 0.15;
    const bend = pr * 2.5;
    const runX = r * 1.12;
    const lineEnd = shellBottom + Math.min(1.2, (shellTop - shellBottom) * 0.1);
    mesh.material('metal');
    // 첫 엘보: 위로 오르던 관이 +X 로 눕는다. 토러스를 {x: −π/2} 로 세우면 0°→90° 가 +X→+Y 이고, {y: π} 가
    // 그것을 −X→+Y 사분면으로 뒤집는다.
    mesh.torus(bend, pr, {
      at: [bend, yF, 0],
      rotation: {x: -Math.PI / 2, y: Math.PI},
      arc: 90,
      segments: 5,
      tubeSegments: 10,
    });
    if (runX - bend * 2 > 0.01) {
      mesh.cylinderBetween([bend, yF + bend, 0], [runX - bend, yF + bend, 0], pr, {
        segments: 10,
        caps: false,
      });
    }
    mesh.torus(bend, pr, {
      at: [runX - bend, yF, 0],
      rotation: {x: -Math.PI / 2},
      arc: 90,
      segments: 5,
      tubeSegments: 10,
    });
    mesh.cylinderBetween([runX, yF, 0], [runX, lineEnd, 0], pr, {
      segments: 10,
      caps: false,
    });
    // 배관 끝 플랜지 — 파이프랙으로 이어지는 자리.
    mesh.material('steel');
    mesh.cylinder(pr * 1.6, pr * 1.6, pr * 0.3, {at: [runX, lineEnd, 0], segments: 10});
    // 배관 가이드 — 동체에 붙인 받침. 키 큰 배관은 몇 m 마다 동체에 묶인다.
    const guides = Math.max(1, Math.min(tall ? 4 : 6, Math.round((yF - lineEnd) / 4)));
    for (let i = 0; i < guides; i++) {
      const y = lineEnd + ((yF - lineEnd) * (i + 0.5)) / guides;
      mesh.box(runX - pr - r + 0.02, 0.06, pr * 1.2, {at: [(r + runX - pr) / 2, y, 0]});
    }

    // 공급(뒤 −X) · 환류(앞 오른쪽, 머리 바로 아래) 노즐. 지름은 탑을 따라 키우지 않는다 — 배관 호칭이 정한다.
    const sideR = Math.max(0.05, Math.min(0.2, r * 0.15));
    nozzle(mesh, {
      at: polar(Math.PI, r * 0.98, shellBottom + (shellTop - shellBottom) * 0.55),
      rotation: outward(Math.PI),
      radius: sideR,
      length: r * 0.45,
    });
    const refluxA = 60 * DEG;
    nozzle(mesh, {
      at: polar(
        refluxA,
        r * 0.98,
        shellTop - Math.min(0.8, (shellTop - shellBottom) * 0.08)
      ),
      rotation: outward(refluxA),
      radius: sideR * 0.8,
      length: Math.min(0.35, r * 0.3),
    });
    // 탑저 인출 — 스커트를 뚫고 왼쪽 앞으로 나온다(바닥 머리는 스커트 안에 있다).
    const bottomsA = 135 * DEG;
    const bottomsY =
      skirtBase + Math.min(skirtH * 0.7, Math.max(skirtH * 0.5, skirtH - 0.3));
    nozzle(mesh, {
      at: polar(bottomsA, r * 0.99, bottomsY),
      rotation: outward(bottomsA),
      radius: Math.min(sideR, skirtH * 0.18),
      length: Math.min(0.3, r * 0.22),
    });

    // 하부 액면 게이지 — 앞(+Z) 조금 오른쪽. 아래는 액면(빨강), 위는 빈 칸(흰색) 플랩.
    const gaugeSpan = Math.min(2.2, (shellTop - shellBottom) * 0.18);
    if (gaugeSpan > 0.5) {
      const a = 80 * DEG;
      const off = Math.min(0.1, r * 0.12);
      const gr = Math.max(0.018, Math.min(0.035, r * 0.03));
      const lo = shellBottom + 0.25;
      mesh.material('steel');
      for (const y of [lo, lo + gaugeSpan]) {
        mesh.cylinderBetween(polar(a, r * 0.99, y), polar(a, r + off, y), gr * 0.6, {
          segments: 6,
        });
      }
      mesh.material('metal');
      mesh.cylinder(gr, gr, gaugeSpan + gr * 2, {
        at: polar(a, r + off, lo + gaugeSpan / 2),
        segments: 8,
      });
      const face = r + off + gr * 0.9;
      const level = 0.45;
      mesh.material('signal');
      mesh.box(gr * 0.9, gaugeSpan * level, 0.01, {
        at: polar(a, face, lo + (gaugeSpan * level) / 2),
        rotation: {y: Math.PI / 2 - a},
      });
      mesh.material('housing');
      mesh.box(gr * 0.9, gaugeSpan * (1 - level), 0.01, {
        at: polar(a, face, lo + gaugeSpan * level + (gaugeSpan * (1 - level)) / 2),
        rotation: {y: Math.PI / 2 - a},
      });
    }

    // 명판 — 스커트 정면 출입구 옆, 눈높이.
    if (skirtH > 0.6) {
      const a = 112 * DEG;
      const w = Math.min(0.3, r * 0.3);
      nameplate(mesh, {
        at: polar(a, r * 1.012, skirtBase + Math.min(1.5, skirtH * 0.6)),
        facing: a,
        width: w,
        height: w * 0.65,
      });
    }

    // ── 플랫폼 ──────────────────────────────────────────────────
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
    // 플랫폼 한 벌의 정점은 플랫폼 수와 상관없이 같게 둔다 — 그래야 플랫폼을 늘릴 때 정점이 늘 늘고, 여섯 벌을
    // 두른 탑도 예산 안에 든다. 링은 270° 를 열 토막(데크) · 여덟 토막(난간)으로 나눠도 매끈하게 읽힌다.
    const railR = deckOut - 0.03;
    const posts = 5;
    for (const y of platformYs) {
      // 데크(그레이팅) — 슬레이트 회색 판.
      mesh.material('frame');
      mesh.arcBand(r + 0.04, deckOut, 0.05, SWEEP, {
        at: [0, y, 0],
        rotation: {y: GAP},
        segments: 10,
      });
      // 발끝막이 — 데크 바깥 테두리에 선 낮은 판. 공구가 굴러 떨어지지 않게 하는 것이다.
      mesh.material('warning');
      if (!tall && platforms < 5) {
        mesh.arcBand(deckOut - 0.012, deckOut, 0.12, SWEEP, {
          at: [0, y + 0.085, 0],
          rotation: {y: GAP},
          segments: 8,
        });
      }
      // 난간 — 위 · 가운데 두 줄과 기둥. 노랑이 플랫폼을 멀리서도 읽히게 한다.
      for (const railY of tall ? [y + 1.05] : [y + 0.55, y + 1.05]) {
        mesh.arcBand(railR - 0.025, railR + 0.025, 0.04, SWEEP, {
          at: [0, railY, 0],
          rotation: {y: GAP},
          segments: 8,
        });
      }
      for (let i = 0; i < posts; i++) {
        const wa = (i / (posts - 1)) * SWEEP * DEG - GAP;
        mesh.box(0.045, 1.05, 0.045, {at: polar(wa, railR, y + 0.525)});
      }
      // 무릎 가새 — 데크 바깥 끝을 동체 아래쪽으로 받치는 사선. 데크가 동체에 어떻게 매달리는지 보인다.
      mesh.material('steel');
      for (let i = 0; i < 3; i++) {
        const wa = ((i + 0.5) / 3) * SWEEP * DEG - GAP;
        const drop = Math.min(0.9, (deckOut - r) * 1.1);
        mesh.beam(
          polar(wa, r + 0.02, y - drop),
          polar(wa, deckOut - 0.08, y - 0.04),
          0.05
        );
      }
    }

    // 맨홀 — 맨 아래와 맨 위 플랫폼 높이(없으면 동체 아래쪽). 사람이 드나드는 자리라 지름은 규격(약 500 mm)이다.
    const manR = Math.max(0.08, Math.min(0.26, r * 0.28));
    const manA = 30 * DEG;
    const manYs =
      platformYs.length === 0
        ? [shellBottom + Math.min(1.2, (shellTop - shellBottom) * 0.3)]
        : platformYs.length === 1 || platformYs.length >= 4 || tall
          ? [platformYs[0] + 0.7]
          : [platformYs[0] + 0.7, platformYs[platformYs.length - 1] + 0.7];
    for (const y of manYs) {
      const reach = Math.min(0.3, Math.max(0.12, r * 0.25));
      nozzle(mesh, {
        at: polar(manA, r * 0.97, y),
        rotation: outward(manA),
        radius: manR,
        length: reach,
      });
      // 경첩 — 뚜껑이 열리는 물건임이 보이게.
      mesh.material('steel');
      mesh.box(0.06, 0.1, 0.08, {
        at: polar(manA + (manR * 1.75) / (r + reach), r * 0.97 + reach, y),
        rotation: {y: -manA},
      });
    }

    // ── 사다리 ──────────────────────────────────────────────────
    if (ladder) {
      // 케이지 사다리 — 플랫폼이 비워 둔 자리(-Z 쪽)를 타고 오른다. 꼭대기에서는 난간 높이만큼 더 올라 손잡이가 된다.
      const lz = -(r + 0.3);
      const climb =
        platformYs.length > 0 ? platformYs[platformYs.length - 1] : shellTop;
      const top = platformYs.length > 0 ? climb + 1.05 : climb;
      fixedLadder(mesh, {
        at: [0, 0, lz],
        facing: -Math.PI / 2,
        height: top,
        // 케이지는 오를 높이가 3.7 m(2.2 m 부터 1.5 m 이상) 넘을 때만 — 낮은 탑에 두르면 발자국만 넓어진다.
        cage: climb >= 3.7,
        maxHoops: tall ? 6 : 10,
        maxRungs: MAX_RUNGS,
      });
      // 동체에 붙이는 브래킷 — 몇 m 마다 하나.
      mesh.material('steel');
      const brackets = Math.max(1, Math.min(tall ? 4 : 8, Math.round(top / 4)));
      for (let i = 0; i < brackets; i++) {
        const y = shellBottom + ((top - shellBottom - 1) * (i + 0.5)) / brackets;
        for (const x of [0.22, -0.22]) {
          const inner = -Math.sqrt(Math.max(0, r * r - x * x));
          mesh.box(0.04, 0.04, inner - lz, {at: [x, y, (inner + lz) / 2]});
        }
      }
    }

    return mesh.finish();
  },
};

export default distillationColumn;
