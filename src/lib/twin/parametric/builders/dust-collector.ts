import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';
import {girthSeam, nameplate} from '@/lib/twin/parametric/builders/vessel';

/** 세계 XZ 의 방위(라디안)에서 반지름 `radius`, 높이 `y` 인 점. 0 이 +X, π/2 가 +Z 다. */
function polar(angle: number, radius: number, y: number): Vec3 {
  return [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
}

/**
 * 집진기(백하우스 + 사이클론).
 *
 * 위가 각진 여과실, 아래가 원뿔 호퍼, 옆으로 흡입 덕트가 붙는 형상이다.
 * 팬은 돌지 않는다 — 뷰어가 `spin` 채널을 소비하지 않아 회전 연출이 불가능하고,
 * 임의로 다른 채널에 얹으면 화면이 데이터와 다른 말을 하게 된다.
 *
 * 모습: 여과실 몸통(보강 띠 · 앞면 점검 도어와 레버 · 차압계 · 옆면 폭발 방산구), 위의 청정 공기 플레넘과 펄스
 * 젯 헤더(다이어프램 밸브 줄), 배기 스택. 아래는 원뿔 호퍼 → 로터리 밸브(모터) → 호스 → 수거 드럼. 몸통 아래
 * 끝까지 올라가 원뿔을 받치는 다리 넷(가새 · 바닥판). 흡입 덕트는 몸통에 **접선으로** 들어간다 — 사이클론의
 * 원리 그 자체다 — 그리고 엘보로 꺾여 아래로 내려간다.
 */
const dustCollector: ParametricBuilder = {
  id: 'dust-collector',
  nameKey: 'dustCollector',
  category: 'machine',
  tags: ['dust', 'collector', 'baghouse', 'cyclone', 'ventilation'],
  params: {
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 3.6,
      min: 2,
      max: 8,
      step: 0.1,
      unit: 'm',
    },
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 1.2,
      min: 0.6,
      max: 3,
      step: 0.1,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const height = num(params.height, 3.6);
    const diameter = num(params.diameter, 1.2);

    const r = diameter / 2;
    const legH = height * 0.22;
    const coneH = height * 0.2;
    const bodyH = height * 0.44;
    const capH = height * 0.14;
    const bodyBottom = legH + coneH;
    const bodyTop = bodyBottom + bodyH;
    const bodyY = bodyBottom + bodyH / 2;
    const segments = 24;

    const mesh = new MeshBuilder();

    // ── 다리 ────────────────────────────────────────────────────
    // 다리 넷 — 대각(45°)에서 몸통 옆에 붙어 몸통 아래 끝까지 오른다. 원뿔 아래에 드럼이 들어가야 하므로
    // 안쪽이 비어 있다.
    const legW = Math.max(0.06, Math.min(0.14, r * 0.12));
    const legR = r + legW * 0.4;
    const feet: Vec3[] = [];
    mesh.material('steel');
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const [x, , z] = polar(a, legR, 0);
      feet.push([x, 0, z]);
      const top = bodyBottom + Math.min(0.25, bodyH * 0.15);
      mesh.box(legW, top, legW, {at: [x, top / 2, z], rotation: {y: -a}});
      mesh.box(legW * 2, 0.02, legW * 2, {at: [x, 0.01, z], rotation: {y: -a}});
    }
    // 가새 — 다리 사이의 가로대와 그 위의 사선. 사선은 원뿔이 좁은 높이까지만 올라가 원뿔을 뚫지 않는다.
    const girtY = legH * 0.45;
    const braceTop = legH + coneH * 0.5;
    for (let i = 0; i < 4; i++) {
      const [a, b] = [feet[i], feet[(i + 1) % 4]];
      const w = Math.max(0.03, legW * 0.45);
      mesh.beam([a[0], girtY, a[2]], [b[0], girtY, b[2]], w);
      mesh.beam([a[0], girtY, a[2]], [b[0], braceTop, b[2]], w * 0.8);
    }

    // ── 원뿔 호퍼 · 배출 ────────────────────────────────────────
    mesh.material('accent');
    mesh.lathe(
      [
        [r * 0.2, legH],
        [r, bodyBottom],
      ],
      {segments}
    );
    // 원뿔과 몸통을 잇는 플랜지 띠.
    mesh.material('steel');
    mesh.cylinder(r * 1.03, r * 1.03, 0.05, {
      at: [0, bodyBottom, 0],
      segments,
      caps: false,
    });
    // 로터리 밸브 — 원뿔 아래의 네모난 몸통과 옆에 붙은 기어드 모터. 분진을 공기와 떼어 조금씩 떨어뜨린다.
    const valve = r * 0.42;
    const valveH = legH * 0.2;
    const valveY = legH - valveH / 2 - 0.01;
    mesh.material('steel');
    mesh.cylinder(r * 0.26, r * 0.26, 0.03, {at: [0, legH - 0.005, 0], segments: 12});
    mesh.bevelBox(valve, valveH, valve, {at: [0, valveY, 0], bevel: valve * 0.08});
    mesh.material('housing');
    mesh.cylinder(valveH * 0.36, valveH * 0.36, valve * 0.9, {
      at: [valve * 0.95, valveY, 0],
      rotation: {z: Math.PI / 2},
      segments: 12,
    });
    // 호스와 수거 드럼 — 아래에 놓이는 것이 이 설비의 운전 상태다.
    const drumH = legH * 0.62;
    const drumR = r * 0.42;
    mesh.material('rubber');
    mesh.cylinder(r * 0.12, r * 0.12, valveY - valveH / 2 - drumH, {
      at: [0, (valveY - valveH / 2 + drumH) / 2, 0],
      segments: 10,
      caps: false,
    });
    mesh.material('steel');
    mesh.lathe(
      [
        [drumR * 0.97, 0],
        [drumR, 0.02],
        [drumR, drumH - 0.03],
        [drumR * 1.04, drumH - 0.03],
        [drumR * 1.04, drumH],
        [0, drumH],
      ],
      {segments: 16, crease: 30}
    );
    // 드럼의 굴림 띠 둘.
    mesh.material('metal');
    for (const t of [0.33, 0.66]) {
      mesh.cylinder(drumR + 0.008, drumR + 0.008, 0.025, {
        at: [0, drumH * t, 0],
        segments: 16,
        caps: false,
      });
    }

    // ── 여과실 몸통 ─────────────────────────────────────────────
    mesh.material('accent');
    mesh.cylinder(r, r, bodyH, {at: [0, bodyY, 0], segments, caps: false});
    // 보강 띠.
    mesh.material('steel');
    for (const y of [bodyY - bodyH * 0.35, bodyY + bodyH * 0.35]) {
      mesh.arcBand(r, r * 1.05, 0.05, 360, {at: [0, y, 0], segments});
    }
    girthSeam(mesh, {at: [0, bodyY, 0], radius: r, segments});
    // 점검 도어 — 앞면(+Z). 둥근 몸통에서 솟은 사각 틀 위의 평판 도어, 경첩 둘, 잠금 레버 둘. 틀은 현(弦)
    // 안쪽에서 시작해 몸통 곡면과 판 사이의 틈을 메운다.
    const doorW = r * 0.8;
    const doorH = bodyH * 0.5;
    const frameIn = Math.sqrt(r * r - (doorW / 2 + 0.03) ** 2) - 0.005;
    const frameOut = r + 0.004;
    mesh.material('accent');
    mesh.box(doorW + 0.06, doorH + 0.06, frameOut - frameIn, {
      at: [0, bodyY, (frameIn + frameOut) / 2],
    });
    const doorZ = frameOut + 0.011;
    mesh.material('housing');
    mesh.bevelBox(doorW, doorH, 0.022, {at: [0, bodyY, doorZ], bevel: 0.008});
    mesh.material('steel');
    for (const dy of [-doorH * 0.32, doorH * 0.32]) {
      mesh.box(0.04, 0.09, 0.04, {at: [-doorW / 2 - 0.015, bodyY + dy, doorZ]});
    }
    mesh.material('chrome');
    for (const dy of [-doorH * 0.25, doorH * 0.25]) {
      mesh.box(doorW * 0.3, 0.022, 0.02, {
        at: [doorW * 0.2, bodyY + dy, doorZ + 0.021],
      });
    }
    // 차압계 — 도어 옆의 둥근 계기. 필터 백이 막혔는지를 여기서 읽는다.
    const gaugeA = Math.PI / 2 - Math.min(0.9, (doorW / 2 + 0.16) / r);
    const gauge = polar(gaugeA, r + 0.02, bodyY + doorH * 0.3);
    mesh.material('steel');
    mesh.cylinder(0.075, 0.075, 0.04, {
      at: gauge,
      rotation: {x: Math.PI / 2, y: Math.PI / 2 - gaugeA},
      segments: 14,
    });
    mesh.material('housing');
    mesh.cylinder(0.064, 0.064, 0.004, {
      at: polar(gaugeA, r + 0.042, bodyY + doorH * 0.3),
      rotation: {x: Math.PI / 2, y: Math.PI / 2 - gaugeA},
      segments: 14,
    });
    nameplate(mesh, {
      at: polar(gaugeA, r, bodyY - doorH * 0.25),
      facing: gaugeA,
      width: Math.min(0.22, r * 0.3),
      height: Math.min(0.15, r * 0.2),
    });
    // 폭발 방산구 — 옆면(+X)의 사각 패널. 노란 테가 "여기로 압력이 빠진다" 는 표시다.
    const ventW = Math.min(r * 0.7, 0.6);
    const ventH = Math.min(bodyH * 0.4, 0.8);
    const ventIn = Math.sqrt(r * r - (ventW / 2 + 0.03) ** 2) - 0.005;
    const ventOut = r + 0.012;
    mesh.material('warning');
    mesh.box(ventOut - ventIn, ventH + 0.06, ventW + 0.06, {
      at: [(ventIn + ventOut) / 2, bodyY, 0],
    });
    mesh.material('metal');
    mesh.box(0.012, ventH, ventW, {at: [ventOut + 0.006, bodyY, 0]});

    // ── 위: 플레넘 · 펄스 젯 · 배기 ─────────────────────────────
    mesh.material('housing');
    mesh.lathe(
      [
        [r * 1.0, bodyTop],
        [r * 1.0, bodyTop + capH * 0.35],
        [r * 0.86, bodyTop + capH],
        [0, bodyTop + capH],
      ],
      {segments, crease: 30}
    );
    // 펄스 젯 헤더 — 압축 공기 관 하나에 다이어프램 밸브가 줄지어 있다. 몇 초마다 백을 털어 내는 장치다.
    const capTop = bodyTop + capH;
    const headerY = capTop + Math.max(0.08, r * 0.14);
    const headerR = Math.max(0.035, r * 0.07);
    const headerZ = -r * 0.5;
    mesh.material('metal');
    mesh.cylinderBetween(
      [-r * 0.7, headerY, headerZ],
      [r * 0.7, headerY, headerZ],
      headerR,
      {segments: 12}
    );
    for (const x of [-r * 0.5, r * 0.5]) {
      mesh.cylinderBetween(
        [x, capTop - 0.02, headerZ],
        [x, headerY, headerZ],
        headerR * 0.5,
        {
          segments: 8,
          caps: false,
        }
      );
    }
    const valves = 4;
    for (let i = 0; i < valves; i++) {
      const x = -r * 0.45 + (r * 0.9 * i) / (valves - 1);
      mesh.material('housing');
      mesh.cylinder(headerR * 1.1, headerR * 1.1, headerR * 1.2, {
        at: [x, headerY + headerR * 1.4, headerZ],
        segments: 10,
      });
      mesh.material('steel');
      mesh.box(headerR * 1.2, headerR * 1.2, headerR * 1.2, {
        at: [x, headerY + headerR * 2.6, headerZ],
      });
    }
    // 배기 스택 — 플레넘 위로 솟아 끝이 조금 벌어진다. 위 끝 높이는 예전 그대로(키 + 0.16 키 − 0.2 캡).
    const stackR = r * 0.34;
    const stackTop = height + height * 0.16 - capH * 0.2;
    const stackFrom = capTop - 0.02;
    mesh.material('metal');
    mesh.lathe(
      [
        [stackR, stackFrom],
        [stackR, stackTop - 0.08],
        [stackR * 1.12, stackTop],
        [stackR * 0.94, stackTop],
        [stackR * 0.94, stackTop - 0.3],
      ],
      {segments: 16, crease: 30}
    );
    mesh.material('steel');
    mesh.cylinder(stackR * 1.25, stackR * 1.25, 0.05, {
      at: [0, stackFrom + (stackTop - stackFrom) * 0.3, 0],
      segments: 16,
    });

    // ── 흡입 덕트 ───────────────────────────────────────────────
    // 몸통 안벽에 접하는 높이 · 위치(z = r − 덕트 반지름)로 들어간다. -X 로 나가 엘보로 꺾여 아래로 내려간다.
    const ductR = r * 0.28;
    const ductY = bodyY + bodyH * 0.28;
    const ductZ = r - ductR;
    const riserX = -r - diameter * 0.6;
    const bend = ductR * 1.6;
    const riserBottom = ductY - height * 0.3;
    mesh.material('metal');
    mesh.cylinderBetween(
      [-Math.sqrt(r * r - ductZ * ductZ) + 0.02, ductY, ductZ],
      [riserX + bend, ductY, ductZ],
      ductR,
      {
        segments: 14,
        caps: false,
      }
    );
    // 엘보 — 토러스를 {x: −π/2} 로 세우면 0°→90° 가 +X→+Y 이고, {y: π} 가 그것을 −X→+Y 사분면으로 뒤집는다.
    mesh.torus(bend, ductR, {
      at: [riserX + bend, ductY - bend, ductZ],
      rotation: {x: -Math.PI / 2, y: Math.PI},
      arc: 90,
      segments: 6,
      tubeSegments: 14,
    });
    mesh.cylinderBetween(
      [riserX, ductY - bend, ductZ],
      [riserX, riserBottom, ductZ],
      ductR,
      {
        segments: 14,
        caps: false,
      }
    );
    // 덕트 이음 플랜지 — 몸통 입구와 아래 끝.
    mesh.material('steel');
    mesh.cylinder(ductR * 1.22, ductR * 1.22, 0.04, {
      at: [riserX, riserBottom + 0.02, ductZ],
      segments: 14,
    });
    mesh.cylinder(ductR * 1.22, ductR * 1.22, 0.04, {
      at: [-Math.sqrt(r * r - ductZ * ductZ) - 0.06, ductY, ductZ],
      rotation: {z: Math.PI / 2},
      segments: 14,
    });

    return mesh.finish();
  },
};

export default dustCollector;
