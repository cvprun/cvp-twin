import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

import {bool, num, pick} from '@/lib/twin/parametric/builders/shared';
import {
  ALONG_MINUS_Y,
  dishedHead,
  girthSeam,
  ladder as fixedLadder,
  nameplate,
  nozzle,
} from '@/lib/twin/parametric/builders/vessel';

const TOPS = ['flat', 'dome', 'cone'] as const;

/** 동체 분할 수. 탱크는 화면을 크게 차지하므로 원주가 각져 보이지 않게 넉넉히 둔다. */
const SEGMENTS = 32;

/** 세계 XZ 의 방위(라디안)에서 반지름 `radius`, 높이 `y` 인 점. 0 이 +X, π/2 가 +Z 다. */
function polar(angle: number, radius: number, y: number): Vec3 {
  return [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
}

/** 방위 `angle` 에서 바깥(반지름 방향)으로 자라는 노즐의 회전. 로컬 +Y 를 (cos a, 0, sin a) 로 보낸다. */
function outward(angle: number) {
  return {x: Math.PI / 2, y: Math.PI / 2 - angle};
}

/**
 * 저장 탱크 / 사일로.
 *
 * 뚜껑 모양이 파라미터인 이유: 액체 탱크는 돔, 분체 사일로는 원뿔, 공정 버퍼는
 * 평면이 표준이다. 셋을 따로 만들면 지름·높이 파라미터가 세 벌로 갈린다.
 *
 * 모습: 판을 말아 이은 동체(원주 용접선) 위에 지붕 테두리 앵글, 지붕 맨홀과 통기구, 사다리가 닿는 자리의
 * 지붕 난간, 앞면의 레벨 게이지 · 명판, 옆면 맨홀. 다리가 있으면 아래에 접시형 바닥 머리와 배출 노즐이 달리고
 * 다리 넷은 콘크리트 받침 위에 서서 X 가새로 묶인다.
 *
 * 부속은 전부 다리 사이의 대각 방위(45° 계열)나 사다리 쪽(+X)에 둔다. 정면(±Z) · 뒷면(-X)으로 튀어나오면
 * 탱크의 발자국이 바뀌어, 이미 늘어놓은 씬의 간격이 어긋난다.
 */
const storageTank: ParametricBuilder = {
  id: 'storage-tank',
  nameKey: 'storageTank',
  category: 'storage',
  tags: ['tank', 'silo', 'vessel', 'process'],
  params: {
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 2.4,
      min: 0.5,
      max: 12,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 3.5,
      min: 0.5,
      max: 20,
      step: 0.1,
      unit: 'm',
    },
    top: {kind: 'enum', labelKey: 'top', default: 'dome', options: TOPS},
    legHeight: {
      kind: 'number',
      labelKey: 'legHeight',
      default: 0.8,
      min: 0,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    ladder: {kind: 'boolean', labelKey: 'ladder', default: true},
  },
  build(params: ParamValues) {
    const diameter = num(params.diameter, 2.4);
    const height = num(params.height, 3.5);
    const top = pick(params.top, TOPS, 'dome');
    const legHeight = num(params.legHeight, 0.8);
    const ladder = bool(params.ladder, true);

    const mesh = new MeshBuilder();
    const radius = diameter / 2;
    const shellBottom = legHeight;
    const shellTop = legHeight + height;
    const rise = top === 'dome' ? radius * 0.45 : top === 'cone' ? radius * 0.7 : 0;
    // 지붕 위로 가장 높이 나가는 것의 높이 — 통기구 · 난간이 이 위로 크게 솟지 않게 묶는다.
    const crown = shellTop + Math.max(rise, 0.18);
    const legged = legHeight > 0.01;

    // ── 다리 · 바닥 ──────────────────────────────────────────────
    if (legged) {
      const legW = Math.max(0.06, Math.min(0.24, radius * 0.08));
      const legR = radius + legW * 0.3;
      // 다리는 동체 옆판에 용접된다 — 동체 아래 끝에서 조금 올라간 데까지 붙어 있다.
      const attach = Math.min(0.5, height * 0.2);
      const padH = Math.min(0.06, legHeight * 0.2);
      // 대각 다리의 받침은 한 변 p 일 때 발자국 끝이 √½ · (legR + p) 다. 작은 탱크에서 그것이 r 을 넘지 않게 묶는다.
      const pad = Math.max(legW * 1.2, Math.min(legW * 2.6, radius * 0.4 - legW * 0.3));
      const feet: Vec3[] = [];
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const [x, , z] = polar(a, legR, 0);
        feet.push([x, padH, z]);
        mesh.material('concrete');
        mesh.box(pad, padH, pad, {at: [x, padH / 2, z], rotation: {y: -a}});
        mesh.material('steel');
        mesh.box(pad * 0.7, 0.02, pad * 0.7, {
          at: [x, padH + 0.01, z],
          rotation: {y: -a},
        });
        mesh.box(legW, shellBottom + attach - padH, legW, {
          at: [x, (shellBottom + attach + padH) / 2, z],
          rotation: {y: -a},
        });
      }
      // X 가새 — 다리 사이 네 칸. 낮은 다리에는 가새가 들어갈 자리가 없다.
      if (legHeight > 0.5) {
        const lo = padH + 0.12;
        const hi = shellBottom - Math.min(radius * 0.25, legHeight * 0.5) - 0.05;
        if (hi - lo > 0.25) {
          for (let i = 0; i < 4; i++) {
            const [a, b] = [feet[i], feet[(i + 1) % 4]];
            const w = Math.max(0.025, legW * 0.35);
            mesh.beam([a[0], lo, a[2]], [b[0], hi, b[2]], w);
            mesh.beam([a[0], hi, a[2]], [b[0], lo, b[2]], w);
          }
        }
      }
      // 접시형 바닥 머리와 배출 노즐.
      const bottomRise = Math.min(radius * 0.25, legHeight * 0.5);
      dishedHead(mesh, {
        at: [0, shellBottom, 0],
        radius,
        rise: bottomRise,
        rotation: ALONG_MINUS_Y,
        material: 'metal',
      });
      // 배출 노즐은 바닥 머리 아래 공간이 넉넉할 때만 — 낮은 다리 사이에서는 보이지도 않으면서 정점만 든다.
      const drop = shellBottom - bottomRise - 0.08;
      if (drop > 0.6) {
        nozzle(mesh, {
          at: [0, shellBottom - bottomRise + 0.01, 0],
          rotation: ALONG_MINUS_Y,
          radius: Math.max(0.04, Math.min(0.1, radius * 0.07)),
          length: Math.min(0.3, drop),
        });
      }
    } else {
      // 바닥 직치 — 바닥판 테두리가 동체 밖으로 조금 나온다.
      mesh.material('steel');
      mesh.cylinder(radius * 1.015, radius * 1.015, 0.02, {
        at: [0, 0.01, 0],
        segments: SEGMENTS,
      });
    }

    // ── 동체 ────────────────────────────────────────────────────
    mesh.material('metal');
    mesh.cylinder(radius, radius, height, {
      at: [0, shellBottom + height / 2, 0],
      segments: SEGMENTS,
      caps: top === 'flat',
    });
    // 원주 용접선 — 판 한 단은 대략 1.8 m 다.
    const courses = Math.max(1, Math.min(8, Math.round(height / 1.8)));
    for (let i = 1; i < courses; i++) {
      girthSeam(mesh, {
        at: [0, shellBottom + (height * i) / courses, 0],
        radius,
        segments: SEGMENTS,
      });
    }
    // 지붕 테두리 앵글 — 동체 위 끝을 감싸는 보강 링.
    const curb = Math.max(0.004, Math.min(0.03, radius * 0.012));
    mesh.material('steel');
    mesh.cylinder(radius + curb, radius + curb, Math.min(0.06, height * 0.04), {
      at: [0, shellTop - Math.min(0.03, height * 0.02), 0],
      segments: SEGMENTS,
      caps: false,
    });

    // ── 지붕 ────────────────────────────────────────────────────
    if (top === 'dome') {
      dishedHead(mesh, {at: [0, shellTop, 0], radius, rise, material: 'metal'});
    } else if (top === 'cone') {
      mesh.material('metal');
      mesh.lathe(
        [
          [radius, 0],
          [radius * 0.08, rise * 0.92],
          [0, rise],
        ],
        {at: [0, shellTop, 0], segments: SEGMENTS}
      );
    }
    const roofY = (rho: number) =>
      top === 'dome'
        ? shellTop + rise * Math.sqrt(Math.max(0, 1 - (rho / radius) ** 2))
        : top === 'cone'
          ? shellTop + rise * (1 - rho / radius)
          : shellTop;

    // 정수리 통기구 — 지붕 꼭대기에서 짧게 솟는다. 평지붕이면 예전 맨홀 노즐 높이(0.18 m)까지다.
    const ventR = Math.max(0.035, Math.min(0.12, radius * 0.1));
    const ventLen = Math.max(0.05, crown - shellTop - rise) - ventR * 0.15 + 0.02;
    nozzle(mesh, {at: [0, roofY(0) - 0.02, 0], radius: ventR, length: ventLen});

    // 지붕 맨홀 — 사다리 쪽으로 치우친 자리. 뚜껑은 볼트 원으로 막고 경첩 하나를 단다.
    const manR = Math.max(0.06, Math.min(0.28, radius * 0.18));
    if (radius > 0.45) {
      const rho = radius * 0.55;
      const a = -Math.PI / 6;
      const neck = Math.min(0.12, radius * 0.08);
      const at = polar(a, rho, roofY(rho + manR) - 0.02);
      nozzle(mesh, {at, radius: manR * 0.82, length: neck});
      mesh.material('steel');
      const lid = at[1] + neck + manR * 0.82 * 0.15;
      mesh.box(0.08, 0.06, 0.1, {
        at: polar(a, rho - manR * 1.45, lid - 0.02),
        rotation: {y: -a},
      });
    }

    // 사다리가 닿는 지붕 가장자리의 난간 — 지붕 높이 안에서만 세운다. 평지붕처럼 난간이 들어갈 높이가 없으면
    // 세우지 않는다(난간 때문에 탱크 키가 바뀌면 씬의 간격이 어긋난다).
    const railH = Math.min(1.0, crown * 1.015 - shellTop);
    const railed = ladder && railH > 0.45 && radius > 0.6;
    if (railed) {
      const sweep = Math.min(100, (2.4 / radius) * (180 / Math.PI));
      const rr = radius - 0.06;
      // 사다리 앞(+X)은 드나드는 입구라 비운다. 입구 양옆으로 한 토막씩 두른다.
      const gap = (0.3 / rr) * (180 / Math.PI);
      const piece = sweep / 2 - gap;
      mesh.material('warning');
      for (const start of [gap, -sweep / 2]) {
        // 로컬 각 b 가 세계 각 b − θ 로 간다. 세계 각 start 에서 시작하려면 θ = −start.
        const rotation = {y: (-start * Math.PI) / 180};
        for (const y of [railH, railH * 0.5]) {
          mesh.arcBand(rr - 0.025, rr + 0.025, 0.04, piece, {
            at: [0, shellTop + y, 0],
            rotation,
            segments: 3,
          });
        }
      }
      mesh.material('steel');
      const posts = [-sweep / 2, -gap, gap, sweep / 2];
      for (const deg of posts) {
        const a = (deg * Math.PI) / 180;
        // 기둥 발은 지붕 곡면에 앉는다 — 테두리 바로 안쪽이라 지붕 높이는 거의 동체 위 끝이다.
        const foot = roofY(rr) - 0.01;
        const h = shellTop + railH - foot;
        mesh.box(0.045, h, 0.045, {at: polar(a, rr, foot + h / 2)});
      }
    }

    // ── 앞면 부속 ───────────────────────────────────────────────
    // 옆면 맨홀 — 다리 위, 왼쪽 앞 대각(135°). 대각에서는 돌출(목 + 플랜지 반지름)이 0.41 r 안이면
    // 발자국이 넓어지지 않는다(√2 · r − r).
    const sideMan = Math.min(0.24, radius * 0.15);
    const sideY =
      shellBottom + (legged ? Math.min(0.5, height * 0.2) : 0) + sideMan * 1.7 + 0.2;
    if (radius > 0.55 && sideY + sideMan * 1.7 + 0.15 < shellTop) {
      const a = (3 * Math.PI) / 4;
      const reach = Math.min(0.24, radius * 0.14);
      nozzle(mesh, {
        at: polar(a, radius * 0.97, sideY),
        rotation: outward(a),
        radius: sideMan,
        length: reach - sideMan * 0.15,
      });
      // 뚜껑 손잡이 — 맨홀 뚜껑을 여는 자리.
      mesh.material('chrome');
      mesh.box(sideMan * 0.9, 0.025, 0.025, {
        at: polar(a, radius * 0.97 + reach + 0.012, sideY),
        rotation: {y: -a + Math.PI / 2},
      });
    }

    // 레벨 게이지 — 앞쪽(64°)에 바싹 붙은 자석식 게이지. 아래는 액면(빨강), 위는 빈 칸(흰색) 플랩이다.
    const gaugeLo = shellBottom + Math.min(0.3, height * 0.12);
    const gaugeHi = shellTop - Math.min(0.3, height * 0.12);
    if (gaugeHi - gaugeLo > 0.4 && radius > 0.4) {
      const a = (64 * Math.PI) / 180;
      const off = Math.min(0.08, radius * 0.05);
      const gr = Math.max(0.018, Math.min(0.04, radius * 0.03));
      const span = gaugeHi - gaugeLo;
      mesh.material('steel');
      for (const y of [gaugeLo, gaugeHi]) {
        mesh.cylinderBetween(
          polar(a, radius * 0.99, y),
          polar(a, radius + off, y),
          gr * 0.6,
          {
            segments: 6,
          }
        );
      }
      mesh.material('metal');
      mesh.cylinder(gr, gr, span + gr * 2, {
        at: polar(a, radius + off, gaugeLo + span / 2),
        segments: 10,
      });
      // 플랩 띠는 게이지 앞(바깥쪽)에 붙는다.
      const level = 0.62;
      const face = radius + off + gr * 0.9;
      mesh.material('signal');
      mesh.box(gr * 0.9, span * level, 0.01, {
        at: polar(a, face, gaugeLo + (span * level) / 2),
        rotation: {y: Math.PI / 2 - a},
      });
      mesh.material('housing');
      mesh.box(gr * 0.9, span * (1 - level), 0.01, {
        at: polar(a, face, gaugeLo + span * level + (span * (1 - level)) / 2),
        rotation: {y: Math.PI / 2 - a},
      });
    }

    // 명판 — 정면 조금 왼쪽, 사람 눈높이.
    const plateW = Math.min(0.32, radius * 0.3);
    const plateY = Math.min(
      shellTop - plateW,
      shellBottom + Math.max(0.4, Math.min(1.5, height * 0.4))
    );
    if (plateY - plateW > shellBottom) {
      const a = (100 * Math.PI) / 180;
      nameplate(mesh, {
        at: polar(a, radius, plateY),
        facing: a,
        width: plateW,
        height: plateW * 0.65,
      });
    }

    // ── 사다리 ──────────────────────────────────────────────────
    if (ladder) {
      const lx = radius + 0.12;
      const ladderTop = shellTop + (railed ? railH : 0);
      fixedLadder(mesh, {at: [lx, 0, 0], facing: 0, height: ladderTop, width: 0.36});
      // 동체에 붙이는 브래킷 — 사다리가 허공에 선 것이 아니라 동체에 매달려 있다.
      mesh.material('steel');
      const brackets = Math.max(1, Math.round(shellTop / 2.5));
      for (let i = 0; i < brackets; i++) {
        const y = shellBottom + 0.3 + ((height - 0.6) * (i + 0.5)) / brackets;
        if (y <= shellBottom || y >= shellTop) {
          continue;
        }
        for (const z of [0.18, -0.18]) {
          const inner = Math.sqrt(Math.max(0, radius * radius - z * z));
          mesh.box(lx - inner, 0.03, 0.03, {at: [(lx + inner) / 2, y, z]});
        }
      }
    }

    return mesh.finish();
  },
};

export default storageTank;
