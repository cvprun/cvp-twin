import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';
import {nameplate} from '@/lib/twin/parametric/builders/vessel';

/**
 * 호퍼 / 피더.
 *
 * 위가 넓고 아래가 좁은 깔때기 — 벌크 자재가 컨베이어·믹서로 떨어지는 자리다.
 *
 * 깔때기를 **쐐기형**(두 면만 기울고 배출구가 슬롯)으로 만든다. 사각뿔은
 * 네 면이 전부 기울어 MeshBuilder 의 평면 파트로는 모서리가 벌어지고, 4 분할
 * 원뿔로 흉내 내면 법선이 방사형이라 평면이 둥글게 셰이딩된다. 쐐기형은 실제
 * 공장 호퍼의 표준형 중 하나이며 압출 한 번으로 정확히 떨어진다. 원형이
 * 필요하면 탱크 빌더(storage-tank)가 이미 있다.
 *
 * 모습: 위가 열린 직선부(벽 네 장 · 위 테두리 앵글 · 세로 보강재)와 그 안의 그리즐리 격자, 기운 면에 보강 리브와
 * 진동기가 붙은 쐐기 깔때기, 직선부 아래 끝까지 올라가 깔때기를 받치는 다리 넷(바닥판 · 가새), 배출 슈트의
 * 슬라이드 게이트와 그것을 미는 공압 실린더, 앞면의 점검구와 명판.
 */
const hopper: ParametricBuilder = {
  id: 'hopper',
  nameKey: 'hopper',
  category: 'storage',
  tags: ['hopper', 'feeder', 'bulk', 'funnel', 'silo'],
  params: {
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 1.4,
      min: 0.6,
      max: 3,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 1.8,
      min: 0.8,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    outlet: {
      kind: 'number',
      labelKey: 'outlet',
      default: 0.3,
      min: 0.1,
      max: 1,
      step: 0.05,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const width = num(params.width, 1.4);
    const height = num(params.height, 1.8);
    // 배출구가 입구보다 넓으면 깔때기가 뒤집힌다. 상한을 입구의 절반으로 자른다.
    const outlet = Math.min(num(params.outlet, 0.3), width * 0.5);

    const legH = height * 0.3;
    const coneH = height * 0.42;
    const bodyH = height - legH - coneH;
    const hw = width / 2;
    const ho = outlet / 2;
    const bodyY = legH + coneH;
    const legX = hw - 0.06;

    const mesh = new MeshBuilder();

    // ── 다리 ────────────────────────────────────────────────────
    // 다리 넷 — 배출구 아래로 컨베이어가 지나가야 하므로 안쪽이 비어야 한다. 직선부 아래 끝까지 올라가
    // 깔때기 무게를 테두리에서 받는다(깔때기 아래 끝에 다리를 대면 떠 보인다).
    mesh.material('steel');
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) {
        mesh.box(0.08, bodyY, 0.08, {at: [sx * legX, bodyY / 2, sz * legX]});
        mesh.box(0.16, 0.02, 0.16, {at: [sx * legX, 0.01, sz * legX]});
      }
    }
    // 다리를 묶는 가새 — 아래 띠 넷과 옆면(±Z)의 V 사선. 사선은 깔때기 끝판(z = ±hw) 바로 바깥에 둔다 — 다리
    // 중심선에 두면 깔때기를 뚫고 지나간다.
    for (const sz of [1, -1]) {
      mesh.box(width - 0.12, 0.05, 0.05, {at: [0, legH * 0.45, sz * legX]});
    }
    for (const sx of [1, -1]) {
      mesh.box(0.05, 0.05, width - 0.22, {at: [sx * legX, legH * 0.45, 0]});
    }
    for (const sz of [1, -1]) {
      for (const sx of [1, -1]) {
        mesh.beam(
          [sx * legX, legH * 0.45, sz * (hw + 0.01)],
          [0, bodyY - 0.04, sz * (hw + 0.01)],
          0.04
        );
      }
    }

    // ── 깔때기 ──────────────────────────────────────────────────
    // 사다리꼴 단면을 Z 로 통째 압출한 쐐기. 배출구는 Z 방향 슬롯이다.
    mesh.material('accent');
    mesh.extrude(
      [
        [-ho, -coneH / 2],
        [ho, -coneH / 2],
        [hw, coneH / 2],
        [-hw, coneH / 2],
      ],
      width,
      {at: [0, legH + coneH / 2, 0]}
    );
    // 기운 면의 보강 리브 — 면을 따라 오르는 띠. 면에서 조금 띄워 같은 평면에 겹치지 않게 한다.
    const slope = Math.atan2(hw - ho, coneH);
    const lift = 0.012;
    const [nx, ny] = [Math.cos(slope), -Math.sin(slope)];
    mesh.material('metal');
    for (const sx of [1, -1]) {
      for (const z of [-hw * 0.5, hw * 0.5]) {
        mesh.beam(
          [sx * (ho + nx * lift), legH + ny * lift, z],
          [sx * (hw + nx * lift), bodyY + ny * lift, z],
          0.03
        );
      }
    }
    // 진동기 — +X 기운 면 가운데의 작은 모터. 분체가 벽에 붙어 막히는 것을 털어 낸다.
    const vib = Math.min(0.09, width * 0.06);
    const vt = 0.45;
    const vx = ho + (hw - ho) * vt;
    const vy = legH + coneH * vt;
    mesh.material('steel');
    mesh.box(vib * 2.2, vib * 0.3, vib * 2.2, {
      at: [vx + nx * (lift + vib * 0.15), vy + ny * (lift + vib * 0.15), 0],
      // Rz(θ) 는 로컬 +Y 를 (−sin θ, cos θ) 로 보낸다. 면의 법선 (cos s, −sin s) 로 보내려면 θ = −(π/2 + s).
      rotation: {z: -(Math.PI / 2 + slope)},
    });
    mesh.material('housing');
    mesh.cylinder(vib, vib, vib * 2.4, {
      at: [vx + nx * (lift + vib * 1.3), vy + ny * (lift + vib * 1.3), 0],
      rotation: {x: Math.PI / 2},
      segments: 12,
    });

    // ── 직선부 ──────────────────────────────────────────────────
    // 벽 네 장 — 위가 열려 있다. 닫힌 상자로 그리면 뚜껑 덮인 통으로 읽힌다.
    const wall = 0.03;
    mesh.material('accent');
    for (const s of [1, -1]) {
      mesh.box(width, bodyH, wall, {at: [0, bodyY + bodyH / 2, s * (hw - wall / 2)]});
      mesh.box(wall, bodyH, width - wall * 2, {
        at: [s * (hw - wall / 2), bodyY + bodyH / 2, 0],
      });
    }
    // 속 — 담긴 자재의 어두운 면. 벽 위 끝보다 낮게 두어 깊이가 보인다.
    mesh.material('rubber');
    mesh.box(width - wall * 2, 0.02, width - wall * 2, {
      at: [0, height - Math.min(0.18, bodyH * 0.4), 0],
    });
    // 그리즐리 격자 — 덩어리를 걸러 내는 위 창살. X 방향 봉을 Z 로 늘어놓는다.
    mesh.material('metal');
    const bars = Math.max(3, Math.round((width - wall * 2) / 0.16));
    for (let i = 1; i < bars; i++) {
      const z = -hw + wall + ((width - wall * 2) * i) / bars;
      mesh.box(width - wall * 2, 0.04, 0.02, {at: [0, height - 0.03, z]});
    }
    mesh.box(0.04, 0.03, width - wall * 2, {at: [0, height - 0.05, 0]});
    // 위 · 아래 테두리 앵글.
    for (const y of [bodyY + 0.06, height - 0.06]) {
      for (const sz of [1, -1]) {
        mesh.box(width + 0.03, 0.06, 0.03, {at: [0, y, sz * (hw + 0.015)]});
      }
      for (const sx of [1, -1]) {
        mesh.box(0.03, 0.06, width + 0.03, {at: [sx * (hw + 0.015), y, 0]});
      }
    }
    // 세로 보강재 — 벽마다 가운데 하나. 넓은 판이 불룩해지지 않게 하는 것이다.
    const stiffH = bodyH - 0.24;
    if (stiffH > 0.05) {
      for (const s of [1, -1]) {
        mesh.box(0.05, stiffH, 0.024, {at: [0, bodyY + bodyH / 2, s * (hw + 0.012)]});
        mesh.box(0.024, stiffH, 0.05, {at: [s * (hw + 0.012), bodyY + bodyH / 2, 0]});
      }
    }
    // 점검구 — 앞면(+Z) 왼쪽의 볼트 조임 덮개와 손잡이.
    const hatch = Math.min(0.32, width * 0.22, bodyH * 0.55);
    if (hatch > 0.12) {
      const hx = -hw * 0.5;
      mesh.material('accent');
      mesh.bevelBox(hatch, hatch * 0.8, 0.02, {
        at: [hx, bodyY + bodyH / 2, hw + 0.01],
        bevel: 0.006,
      });
      mesh.material('chrome');
      mesh.box(hatch * 0.45, 0.02, 0.02, {at: [hx, bodyY + bodyH / 2, hw + 0.025]});
    }
    nameplate(mesh, {
      at: [hw * 0.45, bodyY + bodyH / 2, hw],
      facing: Math.PI / 2,
      width: Math.min(0.2, width * 0.14),
      height: Math.min(0.13, width * 0.09),
    });

    // ── 배출 ────────────────────────────────────────────────────
    // 배출 슈트와 슬라이드 게이트 — 호퍼가 "닫을 수 있는" 물건임을 보여 준다.
    // 게이트가 슬롯을 가로질러 빠져나오는 방향이 +X 다.
    mesh.material('metal');
    mesh.box(outlet, legH * 0.35, width * 0.92, {
      at: [0, legH - (legH * 0.35) / 2, 0],
    });
    // 게이트 틀 — 슈트 아래를 감싸는 짙은 테.
    const gateY = legH * 0.72;
    mesh.material('steel');
    mesh.box(outlet + 0.08, 0.07, width * 0.56, {at: [0, gateY, 0]});
    mesh.material('warning');
    mesh.box(outlet + 0.22, 0.04, width * 0.5, {
      at: [outlet * 0.5, gateY - 0.005, 0],
    });
    // 공압 실린더 — 게이트 날 끝에서 +X 로 뻗는다. 자리가 모자라면(좁은 호퍼) 두지 않는다.
    const rodFrom = outlet + 0.11;
    const room = legX - 0.06 - rodFrom;
    if (room > 0.2) {
      const barrel = room * 0.6;
      mesh.material('chrome');
      mesh.cylinderBetween(
        [rodFrom, gateY, 0],
        [rodFrom + room - barrel, gateY, 0],
        0.012,
        {
          segments: 8,
        }
      );
      mesh.material('housing');
      mesh.cylinderBetween(
        [rodFrom + room - barrel, gateY, 0],
        [rodFrom + room, gateY, 0],
        0.035,
        {
          segments: 12,
        }
      );
      // 실린더 뒤끝 브래킷 — 다리 가새에 걸린다.
      mesh.material('steel');
      mesh.box(0.05, 0.06, 0.08, {at: [rodFrom + room + 0.025, gateY, 0]});
      mesh.box(0.04, 0.04, width - 0.2, {at: [rodFrom + room + 0.05, gateY, 0]});
    }

    return mesh.finish();
  },
};

export default hopper;
