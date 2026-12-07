import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 애자(부싱)의 회전 단면. 심재에서 갓이 여러 겹 비스듬히 뻗어 나간다 — 갓이 없으면 단순한 막대라,
 * 이 톱니 단면이 변압기를 알아보게 하는 가장 강한 단서다.
 *
 * `[반지름, 높이]` 점열을 돌려준다(아래 막힌 끝 → 위 막힌 끝). 갓은 아래쪽이 처마처럼 수평에 가깝고
 * 위쪽이 비스듬하다(빗물이 흘러내리는 실물 꼴).
 */
function insulatorProfile(
  core: number,
  shed: number,
  y0: number,
  y1: number,
  sheds: number
): [number, number][] {
  const pitch = (y1 - y0) / (sheds + 0.4);
  const profile: [number, number][] = [
    [0, y0],
    [core * 1.15, y0],
  ];
  for (let k = 0; k < sheds; k++) {
    const a = y0 + pitch * (k + 0.4);
    profile.push([core, a - pitch * 0.12], [shed, a], [core, a + pitch * 0.42]);
  }
  profile.push([core * 0.9, y1], [0, y1]);
  return profile;
}

/**
 * 유입식 변압기.
 *
 * 본체 탱크 · 방열기 · 부싱 · 방유제(오일 팬)가 이 설비의 네 부분이고, 넷 다
 * 배치에서 의미가 있다 — 방열기는 이격 거리를, 부싱은 상부 여유를, 방유제는
 * 바닥 면적을 차지한다. 그래서 장식이 아니라 치수의 일부로 그린다.
 *
 * 탱크는 볼트로 조인 커버 · 세로 보강 리브 · 인양 러그를 가진 회색 도장 철판이고, 양옆의 패널형
 * 방열기는 위아래 헤더로 탱크에 물린다. 고압 부싱은 커버 앞줄, 저압 부싱은 뒷줄에 선다. 앞면에는
 * 명판 · 고압 경고판 · 배유 밸브가, 아래 모서리에는 접지 단자가 붙는다.
 */
const transformer: ParametricBuilder = {
  id: 'transformer',
  nameKey: 'transformer',
  category: 'machine',
  tags: ['transformer', 'electrical', 'substation', 'power', 'utility'],
  params: {
    size: {
      kind: 'number',
      labelKey: 'size',
      default: 1.8,
      min: 0.8,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    bushings: {kind: 'integer', labelKey: 'bushings', default: 3, min: 2, max: 6},
  },
  build(params: ParamValues) {
    const size = num(params.size, 1.8);
    const bushings = Math.min(6, int(params.bushings, 3));

    const tankW = size;
    const tankD = size * 0.62;
    const tankH = size * 0.78;
    const padH = 0.12;
    const slabH = 0.06;
    const finD = size * 0.16;
    const hx = tankW / 2;
    const hz = tankD / 2;
    const top = padH + tankH;
    const coverT = 0.05;
    const coverTop = top + coverT;

    const mesh = new MeshBuilder();

    // 방유제 — 콘크리트 바닥판과 낮은 둑. 기름이 새면 여기 고인다. 탱크보다 넓은 것이 이 설비의
    // 실제 점유 면적이다.
    const padW = tankW + finD * 2 + 0.5;
    const padD = tankD + 0.6;
    mesh.material('concrete');
    mesh.box(padW, slabH, padD, {at: [0, slabH / 2, 0]});
    for (const sz of [1, -1]) {
      mesh.box(padW, padH, 0.1, {at: [0, padH / 2, sz * (padD / 2 - 0.05)]});
    }
    for (const sx of [1, -1]) {
      mesh.box(0.1, padH, padD - 0.2, {at: [sx * (padW / 2 - 0.05), padH / 2, 0]});
    }

    // 받침 형강 — 탱크를 바닥판에서 띄우는 두 줄. 이것이 없으면 탱크가 판에 떠 보인다.
    mesh.material('steel');
    for (const sz of [1, -1]) {
      mesh.box(tankW * 0.94, padH - slabH, 0.12, {
        at: [0, (padH + slabH) / 2, sz * hz * 0.62],
      });
    }

    // 본체 탱크 · 커버 플랜지 · 보강 리브. 짙은 회색 도장이라 흰 애자가 그 위에서 도드라진다.
    mesh.material('frame');
    mesh.bevelBox(tankW, tankH, tankD, {
      at: [0, padH + tankH / 2, 0],
      bevel: Math.min(0.04, size * 0.02),
    });
    mesh.bevelBox(tankW + 0.07, coverT, tankD + 0.07, {
      at: [0, top + coverT / 2, 0],
      bevel: 0.012,
    });
    // 아래 플랜지 띠 — 탱크 밑판의 테두리.
    mesh.box(tankW + 0.04, 0.04, tankD + 0.04, {at: [0, padH + 0.02, 0]});
    const ribH = tankH * 0.8;
    for (const sz of [1, -1]) {
      for (const fx of [-0.36, 0.36]) {
        mesh.box(0.05, ribH, 0.035, {
          at: [fx * tankW, padH + tankH * 0.47, sz * (hz + 0.0175)],
        });
      }
    }

    // 커버 볼트 — 플랜지 둘레에 한 줄. 씬에 여러 대 놓여도 부담이 없게 굵게 듬성듬성 둔다.
    mesh.material('steel');
    const bolts = Math.max(4, Math.round(tankW / 0.22));
    for (let i = 0; i < bolts; i++) {
      const x = -hx + ((i + 0.5) * tankW) / bolts;
      for (const sz of [1, -1]) {
        mesh.box(0.03, 0.022, 0.03, {at: [x, coverTop + 0.011, sz * (hz + 0.012)]});
      }
    }

    // 인양 러그 — 커버 네 귀퉁이에서 바깥으로 나온 귀.
    mesh.material('frame');
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) {
        mesh.box(0.1, 0.09, 0.025, {
          at: [sx * (hx - 0.08), top - 0.03, sz * (hz + 0.045)],
        });
      }
    }

    // 방열기 — 양쪽에 여러 장. 패널마다 위아래 헤더가 꿰어 탱크에 물린다. 이 지느러미가 변압기의
    // 실루엣을 만든다.
    const fins = Math.max(4, Math.round(tankD / 0.16));
    const finH = tankH * 0.66;
    const finY = padH + tankH * 0.5;
    const headerR = Math.min(0.06, size * 0.025);
    for (const sx of [1, -1]) {
      mesh.material('frame');
      for (let i = 0; i < fins; i++) {
        const z = -hz + 0.08 + (i * (tankD - 0.16)) / (fins - 1);
        mesh.box(finD * 0.9, finH, 0.03, {at: [sx * (hx + finD * 0.55), finY, z]});
      }
      for (const y of [finY - finH * 0.42, finY + finH * 0.42]) {
        // 헤더(Z 방향)와 탱크에 물리는 짧은 관(X 방향).
        mesh.cylinder(headerR, headerR, tankD - 0.08, {
          at: [sx * (hx + finD * 0.55), y, 0],
          rotation: {x: Math.PI / 2},
          segments: 10,
        });
        mesh.cylinder(headerR * 1.2, headerR * 1.2, finD * 0.3, {
          at: [sx * (hx + finD * 0.12), y, 0],
          rotation: {z: Math.PI / 2},
          segments: 10,
        });
      }
    }

    // 고압 부싱 — 커버 앞줄에 늘어선 애자. 상부 이격 거리를 정하는 부분이다. 꼭대기 단자 높이는
    // 예전 그대로 둔다(배치 간격이 이 높이에 기대고 있다).
    const bushingH = size * 0.42;
    const terminalTop = top + 0.14 + bushingH * 1.14;
    const hvZ = tankD * 0.18;
    for (let i = 0; i < bushings; i++) {
      const x = -tankW * 0.34 + (i * tankW * 0.68) / Math.max(1, bushings - 1);
      mesh.material('steel');
      mesh.cylinder(size * 0.055, size * 0.06, 0.04, {
        at: [x, coverTop + 0.02, hvZ],
        segments: 12,
      });
      const porcelainTop = coverTop + 0.04 + bushingH * 0.96;
      mesh.material('paint');
      mesh.lathe(
        insulatorProfile(size * 0.03, size * 0.07, coverTop + 0.04, porcelainTop, 4),
        {at: [x, 0, hvZ], segments: 12, crease: 50}
      );
      mesh.material('chrome');
      mesh.cylinder(size * 0.035, size * 0.035, 0.03, {
        at: [x, porcelainTop + 0.015, hvZ],
        segments: 10,
      });
      mesh.cylinder(size * 0.016, size * 0.016, terminalTop - porcelainTop - 0.03, {
        at: [x, (terminalTop + porcelainTop + 0.03) / 2, hvZ],
        segments: 8,
      });
    }

    // 저압 부싱(뒷줄) — 짧은 애자와 넓적한 단자판.
    const lvZ = -tankD * 0.28;
    const lvH = size * 0.13;
    for (let i = 0; i < 3; i++) {
      const x = -tankW * 0.24 + i * tankW * 0.24;
      mesh.material('paint');
      mesh.lathe(
        insulatorProfile(size * 0.03, size * 0.05, coverTop, coverTop + lvH, 2),
        {
          at: [x, 0, lvZ],
          segments: 10,
          crease: 50,
        }
      );
      mesh.material('chrome');
      mesh.box(size * 0.05, size * 0.06, 0.012, {
        at: [x, coverTop + lvH + size * 0.03, lvZ],
      });
    }

    // 커버 위 부속 — 온도계 · 방압 장치.
    mesh.material('steel');
    mesh.cylinder(size * 0.03, size * 0.03, size * 0.06, {
      at: [tankW * 0.4, coverTop + size * 0.03, -tankD * 0.05],
      segments: 10,
    });
    mesh.cylinder(size * 0.05, size * 0.04, size * 0.04, {
      at: [-tankW * 0.42, coverTop + size * 0.02, -tankD * 0.05],
      segments: 10,
    });

    // 앞면 — 명판(글자 줄) · 고압 경고판 · 배유 밸브.
    const faceZ = hz + 0.035;
    mesh.material('chrome');
    mesh.box(size * 0.2, size * 0.13, 0.008, {
      at: [tankW * 0.2, padH + tankH * 0.72, faceZ - 0.031],
    });
    mesh.material('steel');
    for (let k = 0; k < 3; k++) {
      mesh.box(size * 0.15, size * 0.008, 0.004, {
        at: [
          tankW * 0.2,
          padH + tankH * 0.72 + size * (0.035 - k * 0.03),
          faceZ - 0.025,
        ],
      });
    }
    mesh.material('warning');
    mesh.box(size * 0.12, size * 0.12, 0.006, {
      at: [-tankW * 0.2, padH + tankH * 0.72, faceZ - 0.032],
    });
    mesh.material('rubber');
    mesh.box(size * 0.012, size * 0.06, 0.004, {
      at: [-tankW * 0.2, padH + tankH * 0.73, faceZ - 0.028],
      rotation: {z: 0.35},
    });
    mesh.material('chrome');
    mesh.cylinder(size * 0.018, size * 0.018, 0.07, {
      at: [tankW * 0.2, padH + 0.12, hz + 0.035],
      rotation: {x: Math.PI / 2},
      segments: 8,
    });
    mesh.material('steel');
    mesh.torus(size * 0.03, size * 0.006, {
      at: [tankW * 0.2, padH + 0.12, hz + 0.07],
      rotation: {x: Math.PI / 2},
      segments: 12,
      tubeSegments: 4,
    });

    // 접지 단자 — 탱크 아래 앞쪽 두 귀퉁이에서 받침으로 내려가는 접지선.
    for (const sx of [1, -1]) {
      const x = sx * (hx - 0.12);
      mesh.material('chrome');
      mesh.box(0.08, 0.06, 0.02, {at: [x, padH + 0.12, hz + 0.01]});
      mesh.material('steel');
      mesh.box(0.02, 0.02, 0.03, {at: [x, padH + 0.12, hz + 0.03]});
      mesh.material('chrome');
      mesh.box(0.03, 0.1, 0.006, {at: [x, padH + 0.04, hz + 0.023]});
    }

    return mesh.finish();
  },
};

export default transformer;
