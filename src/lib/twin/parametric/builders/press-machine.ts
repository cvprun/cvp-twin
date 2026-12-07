import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {
  button,
  emergencyStop,
  face,
  plate,
  stackLight,
} from '@/lib/twin/parametric/builders/machine-parts';
import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * C 프레임 스탬핑 프레스.
 *
 * 목(throat)이 +X 로 열린다 — 소재는 항상 열린 쪽에서 들어가므로, 이 방향을
 * 다른 설비의 +X(이송 방향)와 맞춰 두면 컨베이어에 그대로 물린다.
 * C 단면은 오목해서 한 번에 압출할 수 없다. 베드·기둥·크라운 세 덩어리로
 * 나눠 쌓고, 목의 안쪽 모서리에 리브를 대 하나의 주물로 읽히게 한다.
 */
const pressMachine: ParametricBuilder = {
  id: 'press-machine',
  nameKey: 'pressMachine',
  category: 'machine',
  tags: ['press', 'stamping', 'machine'],
  anim: [{name: 'stroke', kind: 'lift'}],
  params: {
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 1.4,
      min: 0.6,
      max: 4,
      step: 0.05,
      unit: 'm',
    },
    depth: {
      kind: 'number',
      labelKey: 'depth',
      default: 1.2,
      min: 0.5,
      max: 3,
      step: 0.05,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 2.6,
      min: 1,
      max: 5,
      step: 0.05,
      unit: 'm',
    },
    // 이름이 `stroke` 인 이유: 애니메이션 채널은 **같은 이름의 파라미터**를 덮어야
    // 값이 반영된다. 옛 이름(`strokeOpen`)일 때는 램 채널을 걸어도 프레스가
    // 움직이지 않았고, 화면만 봐서는 그 사실을 알 수 없었다.
    stroke: {
      kind: 'number',
      labelKey: 'strokeOpen',
      default: 0.6,
      min: 0,
      max: 1,
      step: 0.01,
    },
  },
  migrateParams: raw => {
    const out = {...raw};
    if (typeof raw.strokeOpen === 'number' && typeof raw.stroke !== 'number') {
      out.stroke = raw.strokeOpen;
    }
    return out;
  },
  build(params: ParamValues) {
    const width = num(params.width, 1.4);
    const depth = num(params.depth, 1.2);
    const height = num(params.height, 2.6);
    // 씬 문서는 손으로도 고쳐지므로 행정비는 0..1 로 다시 조인다. 범위를 벗어나면
    // 램이 볼스터를 뚫거나 크라운 위로 솟아 프레스로 안 보인다.
    const stroke = Math.min(1, Math.max(0, num(params.stroke, 0.6)));

    const mesh = new MeshBuilder();
    const halfX = depth / 2;
    const back = -halfX;
    const colT = Math.max(0.18, depth * 0.3);
    // C 프레임 주물판은 베드보다 얇다. 같은 폭으로 두면 목이 막힌 상자가 된다.
    const frameZ = width * 0.8;
    const baseH = Math.min(0.5, height * 0.22);
    const crownH = Math.min(0.6, height * 0.24);
    const crownBottom = height - crownH;
    const bolsterT = 0.1;
    const bedTop = baseH + bolsterT;
    const openH = Math.max(0.25, crownBottom - bedTop);
    const throatX = (back + colT + halfX) / 2;
    const throatD = Math.max(0.2, halfX - back - colT);
    const crownFront = halfX - 0.06;
    const plateH = 0.02;
    const bevel = Math.min(0.04, colT * 0.12, baseH * 0.12);

    // 바닥 받침판 — 앵커 볼트로 바닥에 잡는 자리.
    mesh.box(depth + 0.1, plateH, width + 0.1, {
      at: [0, plateH / 2, 0],
      material: 'steel',
    });

    // C 프레임 — 베드 · 기둥 · 크라운 세 덩어리를 모서리 깎은 상자로 쌓고, 목의 두 안쪽 모서리에 보강 리브를 댄다.
    // 리브가 없으면 세 상자가 맞붙은 것으로 읽히지 C 자 주물로 읽히지 않는다.
    mesh.material('accent');
    mesh.bevelBox(depth, baseH - plateH, width, {
      at: [0, plateH + (baseH - plateH) / 2, 0],
      bevel,
    });
    mesh.bevelBox(colT, height - baseH + bevel, frameZ, {
      at: [back + colT / 2, (baseH - bevel + height) / 2, 0],
      bevel,
    });
    mesh.bevelBox(crownFront - back, crownH, frameZ, {
      at: [(back + crownFront) / 2, crownBottom + crownH / 2, 0],
      bevel,
    });
    const gusset = Math.min(0.16, throatD * 0.3, openH * 0.25);
    const ribT = Math.min(0.08, frameZ * 0.1);
    for (const sz of [1, -1]) {
      const z = sz * (frameZ / 2 - ribT / 2);
      mesh.extrude(
        [
          [back + colT - 0.01, bedTop - 0.01],
          [back + colT + gusset, bedTop - 0.01],
          [back + colT - 0.01, bedTop + gusset * 1.6],
        ],
        ribT,
        {at: [0, 0, z]}
      );
      mesh.extrude(
        [
          [back + colT - 0.01, crownBottom + 0.01],
          [back + colT - 0.01, crownBottom - gusset * 1.6],
          [back + colT + gusset, crownBottom + 0.01],
        ],
        ribT,
        {at: [0, 0, z]}
      );
    }

    // 볼스터 플레이트와 T 슬롯, 아래 금형. 슬롯은 파낼 수 없으니 표면 위로 띄운 검은 띠로 대신한다.
    mesh.material('steel');
    const bolsterZ = width * 0.86;
    mesh.box(throatD * 0.94, bolsterT, bolsterZ, {
      at: [throatX, baseH + bolsterT / 2, 0],
    });
    for (const z of [-bolsterZ * 0.3, 0, bolsterZ * 0.3]) {
      mesh.box(throatD * 0.9, 0.004, 0.04, {
        at: [throatX, bedTop + 0.002, z],
        material: 'rubber',
      });
    }
    const ramZ = width * 0.62;
    const dieZ = ramZ * 0.8;
    mesh.box(throatD * 0.55, 0.03, dieZ, {
      at: [throatX + 0.02, bedTop + 0.015, 0],
      material: 'metal',
    });

    // 슬라이드(램)가 타는 기브 레일. 램과 달리 프레임에 고정이라 정적 파트로 둔다.
    for (const z of [-ramZ / 2 - 0.05, ramZ / 2 + 0.05]) {
      mesh.box(0.06, openH, 0.05, {
        at: [back + colT + 0.03, bedTop + openH / 2, z],
        material: 'chrome',
      });
    }

    // 슬라이드 어셈블리 — 위 금형 · 슬라이드 · 기브 · 크라운으로 올라가는 커넥팅 스크루 둘.
    const ramH = Math.max(0.12, Math.min(0.45, openH * 0.3));
    const dieH = 0.08;
    const travel = Math.max(0.02, openH - ramH - dieH - 0.06);
    const dieBottom = bedTop + 0.03 + travel * stroke;
    const slideX = throatX + 0.02;
    const slideTop = dieBottom + dieH + ramH;
    mesh.bevelBox(throatD * 0.7, ramH, ramZ, {
      at: [slideX, dieBottom + dieH + ramH / 2, 0],
      bevel: Math.min(0.025, ramH * 0.1),
      material: 'steel',
    });
    mesh.box(throatD * 0.55, dieH, dieZ, {
      at: [slideX, dieBottom + dieH / 2, 0],
      material: 'metal',
    });
    mesh.box(throatD * 0.57, 0.012, dieZ + 0.02, {
      at: [slideX, dieBottom + dieH, 0],
      material: 'steel',
    });
    for (const z of [-ramZ / 2 - 0.05, ramZ / 2 + 0.05]) {
      mesh.box(0.09, ramH * 0.8, 0.05, {
        at: [back + colT + 0.03, dieBottom + dieH + ramH / 2, z],
        material: 'steel',
      });
    }
    // 크라운 밑면은 평평하다 — 커넥팅 스크루가 슬라이드 위에서 크라운 밑까지 닿는다.
    const rodLen = crownBottom - slideTop;
    if (rodLen > 0.005) {
      for (const z of [-ramZ * 0.25, ramZ * 0.25]) {
        mesh.cylinder(0.045, 0.045, rodLen, {
          at: [slideX, slideTop + rodLen / 2, z],
          segments: 12,
          caps: false,
          material: 'chrome',
        });
      }
    }
    // 슬라이드 앞면 명판 자리.
    const slideFace = face(
      [slideX + throatD * 0.35, dieBottom + dieH + ramH / 2, 0],
      Math.PI / 2
    );
    plate(mesh, slideFace, 0, 0, ramZ * 0.4, ramH * 0.35, 0.004, 'metal');

    // 타이 로드 — 목 앞쪽 양옆에서 베드와 크라운을 묶는 크롬 봉. 하중에 목이 벌어지지 않게 잡는 실물 부재이고,
    // 이것이 있어야 열린 목이 약해 보이지 않는다. 위아래 너트가 봉을 잡는다.
    const rodR = Math.min(0.04, width * 0.03);
    const tieX = crownFront - rodR - 0.03;
    const tieZ = frameZ / 2 - rodR - 0.025;
    for (const sz of [1, -1]) {
      mesh.cylinder(rodR, rodR, crownBottom - baseH, {
        at: [tieX, (baseH + crownBottom) / 2, sz * tieZ],
        segments: 12,
        caps: false,
        material: 'chrome',
      });
      for (const y of [baseH + 0.03, crownBottom - 0.03]) {
        mesh.cylinder(rodR * 1.8, rodR * 1.8, 0.06, {
          at: [tieX, y, sz * tieZ],
          segments: 6,
          material: 'steel',
        });
      }
    }

    // 라이트 커튼 — 목 앞 양옆의 노란 기둥. 손이 들어가면 램을 세우는 안전 장치다.
    const curtainH = Math.min(openH * 0.9, openH - 0.04);
    for (const sz of [1, -1]) {
      const z = sz * (width / 2 - 0.04);
      mesh.box(0.05, curtainH, 0.05, {
        at: [halfX - 0.05, bedTop + curtainH / 2 - bolsterT, z],
        material: 'warning',
      });
      mesh.box(0.006, curtainH * 0.92, 0.024, {
        at: [halfX - 0.05, bedTop + curtainH / 2 - bolsterT, z - sz * 0.026],
        rotation: {y: Math.PI / 2},
        material: 'rubber',
      });
    }

    // 플라이휠 + 구동 모터. 크라운 옆구리의 이 원반이 프레스를 다른 기계와
    // 구분해 주는 표식이다. 테 · 웨브 · 허브가 단을 이뤄야 원판이 아니라 바퀴로 읽힌다.
    const flyR = Math.max(0.16, Math.min(0.4, height * 0.15));
    const flyX = back + colT * 0.7;
    const flyY = crownBottom + crownH * 0.55;
    const flyZ = frameZ / 2 + 0.11;
    mesh.lathe(
      [
        [0.07, -0.045],
        [flyR, -0.045],
        [flyR, 0.045],
        [flyR * 0.84, 0.045],
        [flyR * 0.84, 0.015],
        [0.08, 0.015],
        [0.08, 0.06],
        [0, 0.06],
      ],
      {
        at: [flyX, flyY, flyZ],
        rotation: {x: Math.PI / 2},
        segments: 18,
        crease: 30,
        material: 'metal',
      }
    );
    mesh.cylinder(0.05, 0.05, 0.2, {
      at: [flyX, flyY, frameZ / 2 + 0.02],
      rotation: {x: Math.PI / 2},
      segments: 10,
      caps: false,
      material: 'chrome',
    });
    // 반대편 클러치 · 브레이크 — 같은 축의 작은 원통.
    mesh.lathe(
      [
        [flyR * 0.5, 0],
        [flyR * 0.5, 0.1],
        [flyR * 0.35, 0.12],
        [0, 0.12],
      ],
      {
        at: [flyX, flyY, -frameZ / 2],
        rotation: {x: -Math.PI / 2},
        segments: 14,
        material: 'steel',
      }
    );
    const motorH = Math.min(0.26, height * 0.1);
    const motorL = Math.min(0.42, width * 0.3);
    const motorX = flyX;
    mesh.lathe(
      [
        [0, -motorL / 2],
        [motorH * 0.38, -motorL / 2],
        [motorH / 2, -motorL * 0.4],
        [motorH / 2, motorL * 0.4],
        [motorH * 0.38, motorL / 2],
        [0, motorL / 2],
      ],
      {
        at: [motorX, height + motorH / 2, -frameZ * 0.2],
        rotation: {x: Math.PI / 2},
        segments: 12,
        crease: 30,
        material: 'housing',
      }
    );
    mesh.box(motorL * 0.7, 0.03, motorH * 0.7, {
      at: [motorX, height + 0.015, -frameZ * 0.2],
      rotation: {y: Math.PI / 2},
      material: 'steel',
    });

    // 조작반. 램 앞쪽을 가리지 않게 반대 면에 붙인다. 크기를 프레임에 비례시켜야
    // 작은 프레스에서 조작반이 기계보다 커 보이지 않는다.
    const panelZ = -frameZ / 2 - 0.06;
    const panelX = back + colT + 0.12;
    const panelW = Math.min(0.3, depth * 0.3);
    const panelH = Math.min(0.42, height * 0.2);
    const panelY = height * 0.55;
    mesh.bevelBox(panelW, panelH, 0.1, {
      at: [panelX, panelY, panelZ],
      bevel: Math.min(0.015, panelW * 0.05),
      material: 'housing',
    });
    const panel = face([panelX, panelY, panelZ - 0.05], Math.PI);
    plate(mesh, panel, 0, panelH * 0.2, panelW * 0.72, panelH * 0.38, 0.004, 'screen');
    emergencyStop(mesh, panel, -panelW * 0.2, -panelH * 0.26);
    button(mesh, panel, panelW * 0.12, -panelH * 0.26, 0.015, 'led');
    button(mesh, panel, panelW * 0.3, -panelH * 0.26, 0.015, 'rubber');

    // 베드 앞면 경고 띠(노랑/검정) — 손이 들어가는 높이다.
    const bedFace = face([halfX, 0, 0], Math.PI / 2);
    const stripeH = Math.min(0.1, baseH * 0.3);
    const stripes = Math.max(4, Math.round((width * 0.78) / 0.1));
    const stripeW = (width * 0.78) / stripes;
    for (let i = 0; i < stripes; i++) {
      plate(
        mesh,
        bedFace,
        -width * 0.39 + stripeW * (i + 0.5),
        baseH * 0.42,
        stripeW,
        stripeH,
        0.004,
        i % 2 === 0 ? 'warning' : 'rubber'
      );
    }
    // 크라운 앞 명판.
    const crownFace = face([crownFront, crownBottom + crownH / 2, 0], Math.PI / 2);
    plate(mesh, crownFace, 0, 0, frameZ * 0.4, crownH * 0.22, 0.004, 'metal');

    // 경광등 — 크라운 위. 크기를 모터 높이로 묶어 작은 프레스에서도 전체 높이를 넘지 않게 한다.
    stackLight(
      mesh,
      crownFront - 0.12,
      height,
      frameZ * 0.3,
      Math.min(1.1, motorH / 0.235)
    );

    return mesh.finish();
  },
};

export default pressMachine;
