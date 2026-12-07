import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 천장 주행 크레인(EOT).
 *
 * gantry-crane 과 달리 **런웨이(주행 레일과 그것을 받치는 기둥)를 포함**한다 —
 * 갠트리는 다리로 바닥에 서지만 천장 크레인은 건물에 매달리는 설비라, 런웨이가
 * 없으면 씬에 놓는 순간 허공에 뜬다.
 *
 * 세 축을 전부 `lift`(0..1 행정)로 선언한 이유: `travel` 은 **노드 전체**를 옮기는
 * 채널이라 런웨이까지 함께 끌려간다. 파라미터를 덮는 방식이면 크레인만 움직인다.
 * 축의 물리적 방향이 아니라 "0..1 행정을 데이터가 정한다"가 이 채널 종류의 뜻이다.
 *
 * 모습: 짙은 강철 H 형강 기둥과 런웨이 보, 그 위를 달리는 주황 복거더와 엔드 트럭,
 * 거더 위 트롤리의 호이스트 드럼 · 모터 · 감속기, 드럼에서 내려오는 와이어 네 가닥과
 * 노란 훅 블록. 움직이는 부위는 전부 런웨이 발자국 안에 머문다.
 */
const overheadCrane: ParametricBuilder = {
  id: 'overhead-crane',
  nameKey: 'overheadCrane',
  category: 'vehicle',
  tags: ['crane', 'overhead', 'eot', 'bridge', 'lifting'],
  anim: [
    {name: 'bridge', kind: 'lift'},
    {name: 'trolley', kind: 'lift'},
    {name: 'hoist', kind: 'lift'},
  ],
  params: {
    span: {
      kind: 'number',
      labelKey: 'span',
      default: 12,
      min: 4,
      max: 30,
      step: 0.5,
      unit: 'm',
    },
    runway: {
      kind: 'number',
      labelKey: 'runway',
      default: 16,
      min: 6,
      max: 60,
      step: 0.5,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 7,
      min: 3.5,
      max: 14,
      step: 0.5,
      unit: 'm',
    },
    bridge: {
      kind: 'number',
      labelKey: 'bridge',
      default: 0.5,
      min: 0,
      max: 1,
      step: 0.01,
    },
    trolley: {
      kind: 'number',
      labelKey: 'trolleyPos',
      default: 0.5,
      min: 0,
      max: 1,
      step: 0.01,
    },
    hoist: {
      kind: 'number',
      labelKey: 'hoist',
      default: 0.3,
      min: 0,
      max: 1,
      step: 0.01,
    },
  },
  build(params: ParamValues) {
    const span = num(params.span, 12);
    const runway = num(params.runway, 16);
    const railY = num(params.height, 7);
    const bridge = Math.min(1, Math.max(0, num(params.bridge, 0.5)));
    const trolley = Math.min(1, Math.max(0, num(params.trolley, 0.5)));
    const hoist = Math.min(1, Math.max(0, num(params.hoist, 0.3)));

    const hx = runway / 2;
    const hz = span / 2;
    const colW = Math.min(0.45, railY * 0.07);
    const railH = 0.45;
    const girderH = Math.max(0.5, span * 0.06);
    const girderY = railY + railH + girderH / 2;
    const girderTop = girderY + girderH / 2;

    const mesh = new MeshBuilder();

    // ── 런웨이 ────────────────────────────────────────────
    // 기둥 — 양쪽 열의 H 형강. 플랜지 둘과 웨브로 나눠야 무거운 구조강으로 읽힌다.
    // 건물 기둥에 붙는 브래킷 대신 독립 기둥으로 두면 벽이 없는 씬에도 그대로 놓인다.
    const cols = Math.max(2, Math.round(runway / 6) + 1);
    const colX = (i: number) => -hx + (i * runway) / (cols - 1);
    const flangeT = colW * 0.12;
    mesh.material('steel');
    for (let i = 0; i < cols; i++) {
      const x = colX(i);
      for (const z of [hz, -hz]) {
        for (const dz of [colW * 0.45 - flangeT / 2, -(colW * 0.45 - flangeT / 2)]) {
          mesh.box(colW, railY, flangeT, {at: [x, railY / 2, z + dz]});
        }
        mesh.box(flangeT, railY, colW * 0.9 - flangeT * 2, {at: [x, railY / 2, z]});
        // 베이스 플레이트와 기둥 머리의 캡 플레이트.
        mesh.box(colW * 2, 0.06, colW * 2, {at: [x, 0.03, z]});
        mesh.box(colW * 1.6, 0.06, colW * 1.4, {at: [x, railY - 0.03, z]});
      }
    }
    // 가새 — 첫 베이에 X 자 한 쌍. 기둥 줄이 주행 방향으로 흔들리지 않게 잡는 부재다.
    const braceTop = railY - 0.5;
    for (const z of [hz, -hz]) {
      const [x0, x1] = [colX(0) + colW / 2, colX(1) - colW / 2];
      mesh.beam([x0, 0.4, z], [x1, braceTop, z], 0.06);
      mesh.beam([x1, 0.4, z], [x0, braceTop, z], 0.06);
    }

    // 런웨이 보(I 형강)와 그 위의 레일, 양 끝 정지 블록.
    for (const z of [hz, -hz]) {
      const beamW = colW * 0.8;
      mesh.box(runway, 0.05, beamW, {at: [0, railY + 0.025, z]});
      mesh.box(runway, 0.05, beamW, {at: [0, railY + railH - 0.025, z]});
      mesh.box(runway, railH - 0.1, beamW * 0.18, {at: [0, railY + railH / 2, z]});
      for (const x of [hx - 0.1, -hx + 0.1]) {
        mesh.box(0.2, 0.22, beamW, {at: [x, railY + railH + 0.11, z]});
      }
    }
    mesh.material('metal');
    for (const z of [hz, -hz]) {
      mesh.box(runway - 0.4, 0.08, 0.1, {at: [0, railY + railH + 0.04, z]});
    }

    // ── 브리지 ────────────────────────────────────────────
    // 런웨이를 따라 bridge 행정만큼 이동한다. 두 줄(복거더)이 실물이고, 그 사이를
    // 트롤리가 탄다.
    const bridgeX = -hx + 0.9 + bridge * (runway - 1.8);
    const girderGap = Math.max(0.5, span * 0.05);
    const girderLen = span + colW;
    mesh.material('safety');
    for (const dx of [girderGap / 2, -girderGap / 2]) {
      mesh.bevelBox(0.3, girderH, girderLen, {
        at: [bridgeX + dx, girderY, 0],
        bevel: 0.03,
      });
    }
    // 엔드 트럭 — 거더 양 끝에서 레일을 무는 부분.
    for (const z of [hz, -hz]) {
      mesh.bevelBox(1.4, 0.34, 0.34, {
        at: [bridgeX, railY + railH + 0.25, z],
        bevel: 0.04,
      });
    }
    // 거더 위 트롤리 레일과 거더 끝의 경고 띠.
    mesh.material('metal');
    for (const dx of [girderGap / 2, -girderGap / 2]) {
      mesh.box(0.06, 0.05, span - 0.2, {at: [bridgeX + dx, girderTop + 0.025, 0]});
    }
    mesh.material('warning');
    for (const z of [hz - 0.3, -(hz - 0.3)]) {
      for (const dx of [girderGap / 2 + 0.152, -(girderGap / 2 + 0.152)]) {
        mesh.box(0.004, girderH * 0.7, 0.24, {at: [bridgeX + dx, girderY, z]});
      }
    }
    // 엔드 트럭 차륜 · 완충 고무 · 주행 모터.
    mesh.material('metal');
    for (const z of [hz, -hz]) {
      for (const dx of [-0.5, 0.5]) {
        mesh.cylinder(0.13, 0.13, 0.1, {
          at: [bridgeX + dx, railY + railH + 0.13, z],
          rotation: {x: Math.PI / 2},
          segments: 10,
        });
      }
    }
    mesh.material('rubber');
    for (const z of [hz, -hz]) {
      for (const sign of [1, -1]) {
        mesh.cylinder(0.08, 0.08, 0.1, {
          at: [bridgeX + sign * 0.75, railY + railH + 0.25, z],
          rotation: {z: Math.PI / 2},
          segments: 8,
        });
      }
    }
    mesh.material('housing');
    for (const z of [hz - 0.32, -(hz - 0.32)]) {
      mesh.cylinder(0.11, 0.11, 0.34, {
        at: [bridgeX + 0.3, railY + railH + 0.3, z],
        rotation: {x: Math.PI / 2},
        segments: 10,
      });
    }

    // ── 트롤리 ────────────────────────────────────────────
    // 거더 위를 Z 방향으로 탄다. 프레임 위에 드럼 · 모터 · 감속기가 한 줄로 선다.
    const trolleyZ = -hz * 0.86 + trolley * (span * 0.86);
    const frameW = girderGap + 0.7;
    mesh.material('safety');
    mesh.bevelBox(frameW, 0.16, 1.2, {
      at: [bridgeX, girderTop + 0.14, trolleyZ],
      bevel: 0.03,
    });
    // 드럼 받침 — 드럼 양 끝 베어링 판.
    for (const dx of [0.42, -0.42]) {
      mesh.box(0.06, 0.24, 0.44, {at: [bridgeX + dx, girderTop + 0.32, trolleyZ]});
    }
    mesh.material('metal');
    for (const dx of [girderGap / 2, -girderGap / 2]) {
      for (const dz of [0.4, -0.4]) {
        mesh.cylinder(0.07, 0.07, 0.06, {
          at: [bridgeX + dx, girderTop + 0.1, trolleyZ + dz],
          rotation: {z: Math.PI / 2},
          segments: 8,
        });
      }
    }
    // 호이스트 드럼 — 플랜지가 있는 회전체. 홈 감긴 와이어 대신 가는 띠 둘로 결을 낸다.
    const drumY = girderTop + 0.42;
    const drumR = 0.22;
    mesh.lathe(
      [
        [0, -0.4],
        [drumR + 0.05, -0.4],
        [drumR + 0.05, -0.36],
        [drumR, -0.36],
        [drumR, 0.36],
        [drumR + 0.05, 0.36],
        [drumR + 0.05, 0.4],
        [0, 0.4],
      ],
      {
        at: [bridgeX, drumY, trolleyZ],
        rotation: {z: Math.PI / 2},
        segments: 14,
        crease: 30,
      }
    );
    mesh.material('steel');
    for (const dx of [-0.12, 0.12]) {
      mesh.cylinder(drumR + 0.006, drumR + 0.006, 0.02, {
        at: [bridgeX + dx, drumY, trolleyZ],
        rotation: {z: Math.PI / 2},
        segments: 14,
        caps: false,
      });
    }
    // 감속기(드럼 한쪽)와 모터(반대쪽, 프레임 옆으로).
    mesh.bevelBox(0.26, 0.38, 0.42, {
      at: [bridgeX - 0.58, girderTop + 0.41, trolleyZ],
      bevel: 0.03,
    });
    mesh.material('housing');
    mesh.lathe(
      [
        [0, -0.24],
        [0.13, -0.24],
        [0.16, -0.2],
        [0.16, 0.18],
        [0.12, 0.24],
        [0, 0.24],
      ],
      {
        at: [bridgeX - 0.1, girderTop + 0.4, trolleyZ - 0.42],
        rotation: {z: Math.PI / 2},
        segments: 14,
      }
    );
    // 제어반 — 트롤리 뒷변의 작은 함.
    mesh.bevelBox(0.5, 0.3, 0.16, {
      at: [bridgeX + 0.1, girderTop + 0.37, trolleyZ + 0.45],
      bevel: 0.02,
    });

    // ── 와이어와 훅 블록 ─────────────────────────────────
    // 인양 높이는 거더 아래에서 바닥 여유까지. 와이어 네 가닥(4 폴)이 드럼 밑에서
    // 거더 틈을 지나 훅 블록으로 내려간다.
    const hookTop = girderY - girderH / 2;
    const hookLow = 0.6;
    const hookY = hookTop - hoist * (hookTop - hookLow);
    const wireX = Math.min(0.12, (girderGap - 0.3) / 2 - 0.03);
    const wireTop = drumY - drumR;
    mesh.material('metal');
    for (const dx of [wireX, -wireX]) {
      for (const dz of [0.1, -0.1]) {
        mesh.cylinder(0.012, 0.012, wireTop - hookY, {
          at: [bridgeX + dx, (wireTop + hookY) / 2, trolleyZ + dz],
          segments: 6,
          caps: false,
        });
      }
    }
    // 훅 블록 — 둥근 노란 몸통(회전체). 거더 밑에서 가장 먼저 눈에 띄는 부위다.
    mesh.material('warning');
    mesh.lathe(
      [
        [0, hookY + 0.01],
        [0.16, hookY],
        [0.22, hookY - 0.06],
        [0.22, hookY - 0.26],
        [0.16, hookY - 0.32],
        [0, hookY - 0.32],
      ],
      {at: [bridgeX, 0, trolleyZ], segments: 14}
    );
    mesh.material('rubber');
    mesh.cylinder(0.225, 0.225, 0.05, {
      at: [bridgeX, hookY - 0.16, trolleyZ],
      segments: 14,
      caps: false,
    });
    // 훅 — 생크 · 너트 · 갈고리. 갈고리는 토러스 270° 를 세워 오른쪽 위가 열리게 둔다.
    mesh.material('metal');
    mesh.cylinder(0.045, 0.055, 0.06, {
      at: [bridgeX, hookY - 0.35, trolleyZ],
      segments: 10,
    });
    mesh.torus(0.1, 0.035, {
      at: [bridgeX, hookY - 0.44, trolleyZ],
      rotation: {x: Math.PI / 2},
      arc: 270,
      segments: 12,
      tubeSegments: 6,
    });

    return mesh.finish();
  },
};

export default overheadCrane;
