import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

import {
  TOOL_OPTIONS,
  appendEndEffector,
  toolParam,
  toolSpan,
} from '@/lib/twin/parametric/builders/end-effector';
import {bool, int, num, pick} from '@/lib/twin/parametric/builders/shared';

/** 아래를 향하는 도구 자세. 로컬 +Y 가 -Y 로, +X 는 제자리에 남는다. */
const DOWN_ROTATION = {x: Math.PI};
const DOWN: Vec3 = [0, -1, 0];
const LATERAL: Vec3 = [1, 0, 0];

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/**
 * 겐트리 용접 시스템(2주식 문형 + Z 마스트 캐리지).
 *
 * 주행축은 +X(빔 방향), 기둥은 그 양 끝이다. 도면의 구성 그대로 캐리지가 빔 위를
 * 달리고, 캐리지를 관통하는 Z 마스트가 오르내리며 끝에 토치가 달린다.
 *
 * 두 축을 모두 `lift`(0..1 행정)로 선언한 이유는 `overhead-crane` 과 같다 —
 * `travel` 은 **노드 전체**를 옮기는 채널이라 기둥과 빔까지 함께 끌려간다.
 *
 * 협동로봇을 얹은 구성(도면의 A0509)은 이 빌더가 그리지 않는다. 겐트리 3축과 로봇
 * 6축이 한 노드의 채널 9개가 되면 바인딩 화면에서 어느 축이 어느 설비 것인지 읽히지
 * 않는다. 겐트리에는 토치만 달고, 로봇은 씬에서 `cobot-arm` 을 겹쳐 놓는다.
 */
const weldingGantry: ParametricBuilder = {
  id: 'welding-gantry',
  nameKey: 'weldingGantry',
  category: 'robot',
  tags: ['welding', 'gantry', 'cartesian', 'robot', 'shipbuilding', 'torch'],
  anim: [
    {name: 'carriage', kind: 'lift'},
    {name: 'lift', kind: 'lift'},
  ],
  params: {
    span: {
      kind: 'number',
      labelKey: 'span',
      default: 9,
      min: 3,
      max: 24,
      step: 0.5,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 7,
      min: 3,
      max: 14,
      step: 0.5,
      unit: 'm',
    },
    stroke: {
      kind: 'number',
      labelKey: 'stroke',
      default: 4,
      min: 1,
      max: 8,
      step: 0.1,
      unit: 'm',
    },
    carriage: {
      kind: 'number',
      labelKey: 'carriage',
      default: 0.5,
      min: 0,
      max: 1,
      step: 0.01,
    },
    lift: {kind: 'number', labelKey: 'lift', default: 0.5, min: 0, max: 1, step: 0.01},
    heads: {kind: 'integer', labelKey: 'heads', default: 2, min: 1, max: 3},
    tool: toolParam('welder'),
    ladder: {kind: 'boolean', labelKey: 'ladder', default: true},
  },
  build(params: ParamValues) {
    const span = num(params.span, 9);
    const height = num(params.height, 7);
    const stroke = num(params.stroke, 4);
    const carriage = clamp01(num(params.carriage, 0.5));
    const lift = clamp01(num(params.lift, 0.5));
    const heads = Math.min(3, int(params.heads, 2));
    const tool = pick(params.tool, TOOL_OPTIONS, 'welder');
    const ladder = bool(params.ladder, true);

    const mesh = new MeshBuilder();

    // 거더 춤은 스팬을 따라 자란다 — 20 m 빔에 30 cm 보를 걸면 보는 사람이 먼저
    // 처질 것 같다고 느낀다.
    const girderH = Math.min(1.1, Math.max(0.4, span * 0.085));
    const girderW = Math.min(0.62, Math.max(0.3, girderH * 0.58));
    const flangeT = Math.min(0.09, girderH * 0.16);
    const legTop = height - girderH;
    const colW = Math.min(0.72, Math.max(0.26, height * 0.075));
    const colD = colW * 0.92;
    const baseH = Math.min(1.1, legTop * 0.22);
    const hx = span / 2;
    const beamLen = span + colW * 2.4;

    // 기둥 — 앵커 플레이트 + 벌림 주철 베이스 + 각기둥 + 바깥쪽 경사 버팀.
    for (const cx of [-hx, hx]) {
      mesh.material('metal').box(colW * 3.4, 0.05, colD * 3.4, {at: [cx, 0.025, 0]});

      // 벌림 베이스는 사각뿔대다. 4 세그먼트 원뿔대를 45° 돌리면 면이 축에 맞는다 —
      // extrude 넷을 잇는 것보다 싸고, 이음매가 없다.
      mesh.material('frame');
      mesh.cylinder(colW * 0.8 * Math.SQRT2, colW * 1.7 * Math.SQRT2, baseH, {
        at: [cx, 0.05 + baseH / 2, 0],
        rotation: {y: Math.PI / 4},
        segments: 4,
        caps: false,
      });
      mesh.box(colW, legTop, colD, {at: [cx, legTop / 2, 0]});

      // 주행 방향 경사 버팀. 도면의 기둥이 한쪽으로만 버팀을 받는 이유는 반대쪽이
      // 작업 통로이기 때문이라, 바깥(스팬 반대쪽)에만 세운다. 발을 바닥까지
      // 내려야 버팀으로 읽힌다 — 베이스 위에서 끊으면 허공에 걸린 삼각형이 된다.
      const outward = cx < 0 ? -1 : 1;
      const strutRise = Math.min(3.2, legTop * 0.5);
      const strutRun = strutRise * 0.38;
      mesh.extrude(
        [
          [0, 0],
          [0, strutRise],
          [-strutRun, 0],
        ],
        colD * 0.55,
        {
          at: [cx + (outward * colW) / 2, 0.05, 0],
          rotation: outward > 0 ? {y: Math.PI} : undefined,
        }
      );
      mesh.material('metal').box(0.5, 0.05, colD * 1.7, {
        at: [cx + outward * (colW / 2 + strutRun - 0.22), 0.025, 0],
      });
      mesh.material('frame');

      // 하부 경고 도장 — 지게차가 스치는 높이다.
      mesh.material('warning');
      mesh.box(colW + 0.02, 0.22, colD + 0.02, {
        at: [cx, 0.05 + baseH + 0.24, 0],
      });
    }

    // 크로스빔(I 형강) + 웨브 보강 리브.
    mesh.material('frame');
    mesh.box(beamLen, flangeT, girderW, {at: [0, height - flangeT / 2, 0]});
    mesh.box(beamLen, flangeT, girderW, {at: [0, legTop + flangeT / 2, 0]});
    mesh.box(beamLen, girderH - flangeT * 2, girderW * 0.34, {
      at: [0, legTop + girderH / 2, 0],
    });
    const ribs = Math.min(14, Math.max(2, Math.floor(span / 1.5)));
    for (let i = 0; i <= ribs; i++) {
      mesh.box(0.03, girderH - flangeT * 2, girderW * 0.86, {
        at: [-beamLen / 2 + (beamLen * i) / ribs, legTop + girderH / 2, 0],
      });
    }

    // 주행 레일 한 쌍.
    const railH = 0.06;
    const railGap = girderW * 0.64;
    const railTop = height + railH;
    mesh.material('metal');
    for (const rz of [railGap / 2, -railGap / 2]) {
      mesh.box(beamLen, railH, 0.08, {at: [0, height + railH / 2, rz]});
    }

    // 캐리지 배치 — 여러 대가 서로를 밀지 않도록 한 무리로 묶어 옮긴다. 무리의
    // 폭을 뺀 나머지가 실제 주행 여유다.
    const carLen = Math.min(1.5, Math.max(0.62, span * 0.11));
    // 여유를 기둥 폭이 아니라 **벌림 베이스 폭**으로 잡는다. 캐리지는 실물에서도
    // 기둥 발치까지 가지 못하고, 이 여유가 없으면 헤드가 기둥을 통과해 보인다.
    const margin = colW * 1.9 + 0.3;
    const usable = Math.max(carLen, span - margin * 2);
    const pitch = carLen * 1.75;
    const groupWidth = (heads - 1) * pitch + carLen;
    const range = Math.max(0, usable - groupWidth);
    const groupStart = -usable / 2 + carriage * range;

    // Z 마스트 행정 — 파라미터를 그대로 쓰면 토치가 바닥을 뚫는다. 도구 길이까지
    // 셈해 넣은 하한에서 접는다(파라미터 clamp 로는 막을 수 없다. 바닥까지의 거리가
    // 높이·도구 종류에 함께 달려 있기 때문이다).
    const wheelR = 0.09;
    const plateY = railTop + wheelR * 2 + 0.05;
    const guideH = 0.58;
    const guideY = plateY + 0.05 + guideH;
    const mastZ = girderW / 2 + 0.34;
    const mastW = Math.min(0.34, Math.max(0.18, carLen * 0.22));

    const scale = 1;
    const reachOfTool = toolSpan(tool, scale);
    const topRoot = legTop - 0.25;
    const effStroke = Math.min(stroke, Math.max(0, topRoot - (0.06 + reachOfTool)));
    const rootY = topRoot - lift * effStroke;
    const mastLen = effStroke + (guideY - topRoot) + 0.42;

    for (let i = 0; i < heads; i++) {
      const cx = groupStart + carLen / 2 + i * pitch;

      // 대차 — 차륜 넷이 레일 위를 구르고, 그 위에 플레이트가 얹힌다.
      mesh.material('metal');
      for (const rz of [railGap / 2, -railGap / 2]) {
        for (const dx of [carLen * 0.32, -carLen * 0.32]) {
          mesh.cylinder(wheelR, wheelR, 0.07, {
            at: [cx + dx, railTop + wheelR, rz],
            rotation: {x: Math.PI / 2},
            segments: 12,
          });
        }
      }
      mesh.material('frame');
      mesh.box(carLen, 0.1, girderW + 0.5, {at: [cx, plateY, 0]});

      // 서보 모터 — 도면에서 캐리지마다 두 대(주행·승강)가 붙는다.
      mesh.material('accent');
      mesh.box(0.26, 0.24, 0.26, {at: [cx - carLen * 0.28, plateY + 0.17, -0.1]});
      mesh.material('metal');
      mesh.cylinder(0.085, 0.085, 0.24, {
        at: [cx - carLen * 0.28, plateY + 0.17, -0.32],
        rotation: {x: Math.PI / 2},
        segments: 12,
      });

      // Z 가이드 하우징 — 마스트가 이 안을 지난다.
      mesh.material('frame');
      mesh.box(carLen * 0.66, guideH, mastW + 0.24, {
        at: [cx, plateY + 0.05 + guideH / 2, mastZ],
      });
      mesh.material('accent');
      mesh.box(0.24, 0.22, 0.24, {at: [cx, guideY + 0.11, mastZ]});

      // Z 마스트 — 하단이 도구 뿌리, 상단은 캐리지 위로 솟는다.
      mesh.material('metal');
      mesh.box(mastW, mastLen, mastW, {at: [cx, rootY + mastLen / 2, mastZ]});
      mesh.material('frame');
      mesh.box(mastW + 0.06, 0.05, mastW + 0.06, {
        at: [cx, rootY + mastLen + 0.025, mastZ],
      });

      // 와이어 송급 장치 — 도면의 FEED 10 kg. 마스트에 함께 오르내린다.
      mesh.material('accent');
      mesh.box(0.28, 0.2, 0.22, {
        at: [cx + mastW / 2 + 0.14, rootY + mastLen - 0.55, mastZ],
      });
      mesh.material('metal');
      mesh.cylinder(0.11, 0.11, 0.09, {
        at: [cx + mastW / 2 + 0.14, rootY + mastLen - 0.35, mastZ],
        rotation: {z: Math.PI / 2},
        segments: 12,
      });

      // 토치 마운트와 도구.
      mesh.material('frame');
      mesh.box(mastW * 0.9, 0.09, mastW * 0.9, {at: [cx, rootY + 0.045, mastZ]});
      appendEndEffector(mesh, tool, {
        at: [cx, rootY, mastZ],
        forward: DOWN,
        lateral: LATERAL,
        rotation: DOWN_ROTATION,
        scale,
      });
    }

    // 케이블 베어 트로프 — 빔 뒷면(-Z)에 붙어 캐리지까지 따라간다.
    const troughZ = -(girderW / 2 + 0.14);
    const troughY = legTop + girderH * 0.55;
    mesh.material('metal');
    mesh.box(beamLen, 0.02, 0.22, {at: [0, troughY, troughZ]});
    for (const dz of [0.11, -0.11]) {
      mesh.box(beamLen, 0.12, 0.02, {at: [0, troughY + 0.06, troughZ + dz]});
    }
    // 체인 마디는 트로프의 고정단에서 첫 캐리지까지만 그린다. 전 구간을 채우면
    // 정점만 먹고, 실제로도 그 뒤는 비어 있다.
    const chainEnd = groupStart + carLen / 2;
    const chainLen = Math.max(0, chainEnd + beamLen / 2 - 0.2);
    const linkPitch = Math.max(0.26, chainLen / 40);
    const links = Math.floor(chainLen / linkPitch);
    mesh.material('accent');
    for (let i = 0; i < links; i++) {
      mesh.box(linkPitch * 0.72, 0.09, 0.16, {
        at: [-beamLen / 2 + 0.1 + (i + 0.5) * linkPitch, troughY + 0.07, troughZ],
      });
    }

    if (ladder) {
      // 통로는 빔 뒤(-Z)에 매달린다. 마스트가 앞(+Z)을 쓰므로 여기 말고는 자리가
      // 없고, 실제 겐트리도 작업 면 반대쪽에 통로를 낸다.
      const walkZ = -(girderW / 2 + 0.62);
      const walkY = legTop - 0.3;
      const walkLen = span + colW;
      mesh.material('frame');
      mesh.box(walkLen, 0.04, 0.8, {at: [0, walkY, walkZ]});
      // 브래킷 — 통로가 빔에 어떻게 붙는지가 실루엣에 남아야 한다. 빔 뒷면까지
      // 닿게 잡지 않으면 통로가 허공에 떠 보인다.
      const brDepth = -girderW / 2 - (walkZ - 0.4);
      const brZ = (-girderW / 2 + walkZ - 0.4) / 2;
      const brackets = Math.min(10, Math.max(2, Math.floor(span / 2)));
      for (let i = 0; i <= brackets; i++) {
        mesh.box(0.06, 0.32, brDepth, {
          at: [-walkLen / 2 + (walkLen * i) / brackets, walkY - 0.16, brZ],
        });
      }
      // 난간 — 기둥·상부 레일·중간 레일·발끝막이.
      const posts = Math.min(14, Math.max(2, Math.floor(span / 1.6)));
      mesh.material('metal');
      for (let i = 0; i <= posts; i++) {
        mesh.box(0.045, 1, 0.045, {
          at: [-walkLen / 2 + (walkLen * i) / posts, walkY + 0.5, walkZ - 0.38],
        });
      }
      for (const dy of [1, 0.5]) {
        mesh.box(walkLen, 0.04, 0.04, {at: [0, walkY + dy, walkZ - 0.38]});
      }
      mesh.material('warning');
      mesh.box(walkLen, 0.12, 0.02, {at: [0, walkY + 0.08, walkZ - 0.39]});

      // 케이지 사다리 — -X 기둥 바깥면. 후프는 XZ 평면 링이라 회전 없이 그려지고,
      // 시작각만 y 회전으로 돌린다(y 는 링 축이라 축을 흔들지 않는 유일한 축이다).
      const lx = -hx - colW / 2 - 0.24;
      const ladderTop = walkY + 0.1;
      mesh.material('frame');
      for (const lz of [0.22, -0.22]) {
        mesh.box(0.05, ladderTop, 0.05, {at: [lx, ladderTop / 2, lz]});
      }
      const rungs = Math.min(48, Math.max(2, Math.floor(ladderTop / 0.3)));
      mesh.material('metal');
      for (let i = 1; i <= rungs; i++) {
        mesh.box(0.03, 0.03, 0.44, {at: [lx, (ladderTop * i) / (rungs + 1), 0]});
      }
      // 후프는 2.2 m 위에서만 — 그 아래는 실제 규격도 케이지를 두지 않는다.
      const hoops = Math.min(8, Math.floor((ladderTop - 2.2) / 0.9));
      for (let i = 0; i < hoops; i++) {
        mesh.arcBand(0.36, 0.4, 0.05, 180, {
          at: [lx + 0.05, 2.2 + i * 0.9, 0],
          rotation: {y: -Math.PI / 2},
          segments: 10,
        });
      }
      // 참(landing) — 사다리 끝과 통로를 잇는다.
      mesh.material('frame');
      mesh.box(0.7, 0.04, Math.abs(walkZ) + 0.4, {at: [lx + 0.35, walkY, walkZ / 2]});
    }

    return mesh.finish();
  },
};

export default weldingGantry;
