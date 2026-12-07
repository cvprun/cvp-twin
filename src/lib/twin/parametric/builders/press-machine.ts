import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * C 프레임 스탬핑 프레스.
 *
 * 목(throat)이 +X 로 열린다 — 소재는 항상 열린 쪽에서 들어가므로, 이 방향을
 * 다른 설비의 +X(이송 방향)와 맞춰 두면 컨베이어에 그대로 물린다.
 * C 단면은 오목해서 한 번에 압출할 수 없다. 베드·기둥·크라운 세 볼록 조각으로
 * 나눠 겹쳐 쌓는다.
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

    mesh.material('metal').box(depth + 0.1, 0.02, width + 0.1, {at: [0, 0.01, 0]});

    // 베드. 앞 모서리를 깎아 둔 것은 주물 프레스의 전형적인 실루엣이다.
    mesh.material('frame');
    mesh.extrude(
      [
        [back, 0],
        [halfX, 0],
        [halfX, baseH - 0.07],
        [halfX - 0.07, baseH],
        [back, baseH],
      ],
      width
    );

    // 기둥(등판)과 크라운. 위로 갈수록 얇아지는 사다리꼴이라 하중 흐름이 보인다.
    mesh.extrude(
      [
        [back, 0],
        [back + colT, 0],
        [back + colT * 0.82, height],
        [back, height],
      ],
      frameZ
    );
    mesh.extrude(
      [
        [back, crownBottom],
        [halfX - 0.06, crownBottom + 0.14],
        [halfX - 0.06, height],
        [back, height],
      ],
      frameZ
    );

    // 볼스터 플레이트와 T 슬롯. 슬롯은 파낼 수 없으니 표면 위로 2mm 띄운 띠로
    // 대신한다 — 위에서 내려다볼 때 금형이 앉는 면이라는 표시만 되면 된다.
    mesh.material('metal');
    const bolsterZ = width * 0.86;
    mesh.box(throatD * 0.94, bolsterT, bolsterZ, {
      at: [throatX, baseH + bolsterT / 2, 0],
    });
    mesh.material('frame');
    for (const z of [-bolsterZ * 0.3, 0, bolsterZ * 0.3]) {
      mesh.box(throatD * 0.9, 0.012, 0.05, {at: [throatX, bedTop - 0.004, z]});
    }

    // 램이 타는 기브 레일. 램과 달리 프레임에 고정이라 정적 파트로 둔다.
    const ramZ = width * 0.62;
    mesh.material('metal');
    for (const z of [-ramZ / 2 - 0.05, ramZ / 2 + 0.05]) {
      mesh.box(0.06, openH, 0.05, {at: [back + colT + 0.03, bedTop + openH / 2, z]});
    }

    // 램 어셈블리. 움직이는 파트를 전부 accent 한 재질로 묶어 두면 뷰어가
    // stroke 값으로 그룹째 들어 올릴 수 있다.
    const ramH = Math.max(0.12, Math.min(0.45, openH * 0.3));
    const dieH = 0.08;
    const travel = Math.max(0.02, openH - ramH - dieH - 0.06);
    const dieBottom = bedTop + 0.03 + travel * stroke;
    mesh.material('accent');
    mesh.box(throatD * 0.7, ramH, ramZ, {
      at: [throatX + 0.02, dieBottom + dieH + ramH / 2, 0],
    });
    mesh.box(throatD * 0.55, dieH, ramZ * 0.8, {
      at: [throatX + 0.02, dieBottom + dieH / 2, 0],
    });
    for (const z of [-ramZ / 2 - 0.05, ramZ / 2 + 0.05]) {
      mesh.box(0.09, ramH * 0.8, 0.05, {
        at: [back + colT + 0.03, dieBottom + dieH + ramH / 2, z],
      });
    }

    // 플라이휠 + 구동 모터. 크라운 옆구리의 이 원반이 프레스를 다른 기계와
    // 구분해 주는 표식이다.
    const flyR = Math.max(0.16, Math.min(0.4, height * 0.15));
    const flyX = back + colT * 0.7;
    const flyY = crownBottom + crownH * 0.55;
    mesh.material('metal');
    mesh.cylinder(flyR, flyR, 0.09, {
      at: [flyX, flyY, frameZ / 2 + 0.11],
      rotation: {x: Math.PI / 2},
      segments: 16,
    });
    mesh.cylinder(0.06, 0.06, 0.26, {
      at: [flyX, flyY, frameZ / 2 + 0.03],
      rotation: {x: Math.PI / 2},
      segments: 12,
    });
    const motorH = Math.min(0.26, height * 0.1);
    mesh.material('frame');
    mesh.box(Math.min(0.34, depth * 0.28), motorH, Math.min(0.3, width * 0.22), {
      at: [flyX, height + motorH / 2, -frameZ * 0.2],
    });

    // 조작반. 램 앞쪽을 가리지 않게 반대 면에 붙인다. 크기를 프레임에 비례시켜야
    // 작은 프레스에서 조작반이 기계보다 커 보이지 않는다.
    const panelZ = -frameZ / 2 - 0.06;
    const panelX = back + colT + 0.12;
    const panelW = Math.min(0.3, depth * 0.3);
    const panelH = Math.min(0.42, height * 0.2);
    mesh.box(panelW, panelH, 0.1, {at: [panelX, height * 0.55, panelZ]});
    mesh.material('accent');
    mesh.box(panelW * 0.72, panelH * 0.38, 0.02, {
      at: [panelX, height * 0.55 + panelH * 0.2, panelZ - 0.06],
    });
    mesh.material('warning');
    mesh.cylinder(0.04, 0.04, 0.03, {
      at: [panelX, height * 0.55 - panelH * 0.28, panelZ - 0.06],
      rotation: {x: Math.PI / 2},
      segments: 12,
    });

    // 베드 앞면 경고 띠 — 손이 들어가는 높이다.
    mesh.box(0.02, baseH * 0.35, width * 0.78, {at: [halfX - 0.01, baseH * 0.4, 0]});

    return mesh.finish();
  },
};

export default pressMachine;
