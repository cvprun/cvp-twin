import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int, num} from '@/lib/twin/parametric/builders/shared';
import {ladder, nameplate} from '@/lib/twin/parametric/builders/vessel';

/**
 * 냉각탑(각형 대향류).
 *
 * 지붕이나 옥외 기계 구역을 채우는 설비다. 셀 단위로 늘어나는 것이 실물이라
 * 셀 수를 파라미터로 연다 — 용량이 커지면 탑이 커지는 것이 아니라 같은 셀이
 * 옆에 하나 더 붙는다.
 *
 * 팬은 돌지 않는다. 뷰어가 `spin` 채널을 소비하지 않아 연속 회전을 표현할 수
 * 없고, 임의로 다른 채널에 얹으면 화면이 데이터와 다른 말을 하게 된다.
 *
 * 모습: 짙은 수조 위에 셀마다 밝은 판금 외함 — 아래 절반은 양옆(±X)의 공기 흡입 루버(어두운 개구부 앞의 기운
 * 날개), 위는 이음 리브가 지나는 판. 팬 데크에는 나팔 모양 팬 스택(안팎 벽 · 테두리)과 그 안의 허브 · 날개 ·
 * 가드, 옆의 팬 모터, 데크 둘레의 노란 난간과 끝면(+Z)의 사다리. 급수 · 환수 헤더는 -X 옆면을 따라간다.
 */
const coolingTower: ParametricBuilder = {
  id: 'cooling-tower',
  nameKey: 'coolingTower',
  category: 'machine',
  tags: ['cooling', 'tower', 'hvac', 'utility', 'outdoor'],
  params: {
    cells: {kind: 'integer', labelKey: 'cells', default: 2, min: 1, max: 6},
    size: {
      kind: 'number',
      labelKey: 'size',
      default: 2.4,
      min: 1.2,
      max: 4.5,
      step: 0.1,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const cells = Math.min(6, int(params.cells, 2));
    const size = num(params.size, 2.4);

    const basinH = size * 0.22;
    const bodyH = size * 0.75;
    const fanH = size * 0.3;
    const totalZ = cells * size;
    const hz = totalZ / 2;
    const hx = size / 2;
    const deckY = basinH + bodyH;
    const casing = size * 0.94;
    const louverH = bodyH * 0.55;

    const mesh = new MeshBuilder();

    // ── 수조 ────────────────────────────────────────────────────
    // 셀 전체를 잇는 하나의 물통이다.
    mesh.material('steel');
    mesh.bevelBox(size * 1.06, basinH, totalZ + size * 0.06, {
      at: [0, basinH / 2, 0],
      bevel: Math.min(0.03, basinH * 0.1),
    });
    // 셀 경계 띠 — 수조 위 끝을 가로질러 셀이 나뉘는 자리를 보인다.
    mesh.material('metal');
    for (let i = 0; i <= cells; i++) {
      const z = -hz + i * size;
      mesh.box(size * 1.1, 0.06, 0.08, {at: [0, basinH * 0.94, z]});
    }

    for (let cell = 0; cell < cells; cell++) {
      const cz = -hz + size * (cell + 0.5);

      // 외함 — 밝은 판금. 셀마다 따로 세워야 셀 경계가 드러난다.
      mesh.material('housing');
      mesh.bevelBox(casing, bodyH, casing, {
        at: [0, basinH + bodyH / 2, cz],
        bevel: Math.min(0.04, size * 0.012),
      });
      // 위 판의 이음 리브 — 판금 몇 장을 이어 붙인 외함이라는 표시.
      mesh.material('metal');
      const ribH = bodyH - louverH - 0.08;
      for (const sx of [1, -1]) {
        mesh.box(0.02, ribH, 0.05, {
          at: [sx * (casing / 2 + 0.008), basinH + louverH + 0.04 + ribH / 2, cz],
        });
      }

      // 공기 흡입 루버 — 어두운 개구부 앞에 기운 날개 여러 장. 냉각탑을 알아보는 첫 단서다. 날개는 윗변이
      // 안쪽으로 눕는다(빗물 · 튀는 물이 밖으로 새지 않게).
      const blades = Math.max(3, Math.min(5, Math.round(louverH / 0.24)));
      for (const sx of [1, -1]) {
        mesh.material('rubber');
        mesh.box(0.01, louverH - 0.06, casing - 0.12, {
          at: [sx * (casing / 2 + 0.004), basinH + 0.04 + (louverH - 0.06) / 2, cz],
        });
        mesh.material('steel');
        for (let i = 0; i < blades; i++) {
          const y = basinH + 0.08 + ((louverH - 0.16) * (i + 0.5)) / blades;
          mesh.box(0.03, Math.min(0.16, (louverH / blades) * 1.15), casing - 0.14, {
            at: [sx * (casing / 2 + 0.04), y, cz],
            rotation: {z: sx * 0.6},
          });
        }
        // 루버 틀 — 위 가로대. 외함 판과 루버의 경계가 한 줄로 읽힌다.
        mesh.material('metal');
        mesh.box(0.05, 0.04, casing - 0.08, {
          at: [sx * (casing / 2 + 0.02), basinH + louverH - 0.02, cz],
        });
      }

      // 팬 스택 — 아래가 나팔처럼 벌어지고 위가 다시 벌어지는 속도 회수형. 바깥벽 · 테두리 · 안벽을 한 단면으로
      // 돌려야 위에서 들여다볼 때 안벽이 보인다(바깥벽 하나로는 먼 쪽 벽이 뒷면이라 비어 보인다).
      mesh.material('accent');
      mesh.lathe(
        [
          [size * 0.46, 0],
          [size * 0.415, fanH * 0.4],
          [size * 0.44, fanH],
          [size * 0.415, fanH],
          [size * 0.395, fanH * 0.4],
          [size * 0.4, fanH * 0.05],
        ],
        {at: [0, deckY, cz], segments: 16, crease: 50}
      );
      // 안쪽 바닥 — 스택 속의 어둠. 날개가 그 위에 비친다. 윗면만 있으면 되므로 원판 하나다.
      mesh.material('rubber');
      mesh.lathe(
        [
          [size * 0.4, 0],
          [0, 0],
        ],
        {at: [0, deckY + fanH * 0.05, cz], segments: 16}
      );
      // 허브와 날개 다섯(정지 상태). 날개는 비틀어 단다 — 평판으로 두면 프로펠러가 아니라 바람개비로 보인다.
      const fanY = deckY + fanH * 0.5;
      mesh.material('steel');
      mesh.cylinder(size * 0.07, size * 0.08, fanH * 0.22, {
        at: [0, fanY, cz],
        segments: 10,
      });
      mesh.material('frame');
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        mesh.box(size * 0.3, 0.02, size * 0.085, {
          at: [Math.cos(a) * size * 0.22, fanY + 0.02, cz + Math.sin(a) * size * 0.22],
          rotation: {y: -a, x: 0.3},
        });
      }
      // 팬 가드 — 스택 테두리에 걸친 십자 봉.
      mesh.material('metal');
      const guardY = deckY + fanH - 0.02;
      for (const rot of [Math.PI / 4, -Math.PI / 4]) {
        mesh.box(size * 0.84, 0.025, 0.025, {at: [0, guardY, cz], rotation: {y: rot}});
      }

      // 팬 모터 — 스택 옆 데크 위. 벨트 구동형 셀의 모터가 바깥에 나와 있다.
      const motorR = Math.max(0.08, size * 0.05);
      const mx = hx * 0.78;
      const mz = cz - size * 0.34;
      mesh.material('steel');
      mesh.box(motorR * 2.4, 0.04, motorR * 3.2, {at: [mx, deckY + 0.02, mz]});
      mesh.material('housing');
      mesh.cylinder(motorR, motorR, motorR * 2.6, {
        at: [mx, deckY + 0.04 + motorR, mz],
        rotation: {x: Math.PI / 2},
        segments: 10,
      });
    }

    // ── 데크 난간 ───────────────────────────────────────────────
    // 데크 둘레 — 팬 스택 높이 안에서만 세운다(난간 때문에 키가 바뀌면 씬 간격이 어긋난다).
    const railH = Math.min(1.0, fanH * 0.95);
    const rx = casing / 2 - 0.04;
    const rz = hz - size * 0.03 - 0.04;
    mesh.material('warning');
    for (const y of [deckY + railH, deckY + railH * 0.5]) {
      for (const s of [1, -1]) {
        mesh.box(0.04, 0.04, rz * 2, {at: [s * rx, y, 0]});
        mesh.box(rx * 2, 0.04, 0.04, {at: [0, y, s * rz]});
      }
    }
    const postsZ = Math.max(2, Math.min(cells + 2, Math.round((rz * 2) / 1.8) + 1));
    for (const s of [1, -1]) {
      for (let i = 0; i < postsZ; i++) {
        const z = -rz + (rz * 2 * i) / (postsZ - 1);
        mesh.box(0.04, railH, 0.04, {at: [s * rx, deckY + railH / 2, z]});
      }
    }

    // ── 사다리 · 명판 ───────────────────────────────────────────
    // 끝면(+Z)의 고정 사다리 — 수조 위 턱에서 데크 난간 높이까지. 수조 테두리 안에 들어가야 발자국이 그대로다.
    const ladderZ = hz - size * 0.03 + Math.min(0.08, size * 0.04);
    ladder(mesh, {
      at: [hx * 0.45, basinH, ladderZ],
      facing: Math.PI / 2,
      height: bodyH + railH,
      width: Math.min(0.44, size * 0.18),
    });
    nameplate(mesh, {
      at: [-hx * 0.45, basinH + louverH * 0.6, hz - size * 0.03],
      facing: Math.PI / 2,
      width: Math.min(0.3, size * 0.12),
      height: Math.min(0.2, size * 0.08),
    });

    // ── 배관 ────────────────────────────────────────────────────
    // 급수(위) · 환수(아래) 헤더 — 한쪽 옆면을 따라 지나간다. 끝은 플랜지로 막힌다.
    const headerX = -hx - size * 0.12;
    const headerR = size * 0.07;
    const ys = [basinH + bodyH * 0.2, basinH + bodyH * 0.75];
    for (const y of ys) {
      mesh.material('metal');
      mesh.cylinder(headerR, headerR, totalZ * 0.94, {
        at: [headerX, y, 0],
        rotation: {x: Math.PI / 2},
        segments: 14,
        caps: false,
      });
      mesh.material('steel');
      for (const s of [1, -1]) {
        mesh.cylinder(headerR * 1.5, headerR * 1.5, 0.04, {
          at: [headerX, y, s * (totalZ * 0.47 + 0.02)],
          rotation: {x: Math.PI / 2},
          segments: 10,
        });
      }
    }
    // 헤더 받침 — 아래 헤더를 바닥에서 받치는 짧은 기둥.
    mesh.material('steel');
    const stands = Math.max(2, cells + 1);
    for (let i = 0; i < stands; i++) {
      const z = -totalZ * 0.42 + (totalZ * 0.84 * i) / (stands - 1);
      const top = ys[0] - headerR;
      mesh.box(0.06, top, 0.06, {at: [headerX, top / 2, z]});
      mesh.box(0.14, 0.02, 0.14, {at: [headerX, 0.01, z]});
    }
    // 셀마다 가지 — 위 헤더에서 외함으로, 아래 헤더에서 수조로. 가지가 외함에 물리는 자리는 짧은 보강 슬리브다.
    for (let cell = 0; cell < cells; cell++) {
      const cz = -hz + size * (cell + 0.5);
      for (const [y, into] of [
        [ys[1], -casing / 2],
        [ys[0], -size * 0.53],
      ] as const) {
        mesh.material('metal');
        mesh.cylinderBetween([headerX, y, cz], [into, y, cz], size * 0.045, {
          segments: 8,
          caps: false,
        });
        mesh.material('steel');
        mesh.cylinder(size * 0.06, size * 0.06, 0.05, {
          at: [into - 0.025, y, cz],
          rotation: {z: Math.PI / 2},
          segments: 8,
          caps: false,
        });
      }
    }

    return mesh.finish();
  },
};

export default coolingTower;
