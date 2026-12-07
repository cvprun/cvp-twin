import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {PATROL_PARAMS, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 문형(갠트리) 크레인.
 *
 * 스팬은 Z, 주행 방향은 +X 다 — 다른 빌더와 규약이 같아서 크레인 아래로 컨베이어나
 * AGV 통로를 그대로 지나가게 놓을 수 있다. 트롤리 위치와 훅 인양 높이를 파라미터로
 * 받는 이유는, 애니메이션 바인딩이 걸리지 않은 씬에서도 크레인의 정지 자세가
 * 현장 사진처럼 맞아야 하기 때문이다.
 *
 * 모습: 주황 A 자 다리 둘이 짙은 강철 하부 대차(차륜 · 완충 고무) 위에 서고, 그 위에
 * 웨브 보강판이 붙은 주황 I 형 거더가 걸린다. 거더 하부 플랜지에 매달린 전동
 * 호이스트에서 와이어가 노란 훅 블록으로 내려가고, 조작 펜던트가 늘어진다.
 */
const gantryCrane: ParametricBuilder = {
  id: 'gantry-crane',
  nameKey: 'gantryCrane',
  category: 'vehicle',
  tags: ['crane', 'gantry', 'lifting', 'overhead'],
  anim: [
    {name: 'trolley', kind: 'travel'},
    {name: 'hoist', kind: 'lift'},
  ],
  params: {
    span: {
      kind: 'number',
      labelKey: 'span',
      default: 6,
      min: 1,
      max: 20,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 4,
      min: 1.5,
      max: 10,
      step: 0.1,
      unit: 'm',
    },
    legWidth: {
      kind: 'number',
      labelKey: 'legWidth',
      default: 0.6,
      min: 0.2,
      max: 2,
      step: 0.05,
      unit: 'm',
    },
    trolleyPos: {
      kind: 'number',
      labelKey: 'trolleyPos',
      default: 0.5,
      min: 0,
      max: 1,
      step: 0.01,
    },
    // 이름이 `hoist` 인 이유: 애니메이션 채널은 **같은 이름의 파라미터**를 덮어야
    // 값이 반영된다. 옛 이름(`hookDrop`)일 때는 인양 채널을 걸어도 후크가 꿈쩍
    // 하지 않았고, 화면만 봐서는 그 사실을 알 수 없었다.
    hoist: {
      kind: 'number',
      labelKey: 'hookDrop',
      default: 0.3,
      min: 0,
      max: 1,
      step: 0.01,
    },
    // 바인딩이 없을 때 스스로 오간다. 값이 오면 물러난다.
    ...PATROL_PARAMS,
  },
  migrateParams: raw => {
    const out = {...raw};
    if (typeof raw.hookDrop === 'number' && typeof raw.hoist !== 'number') {
      out.hoist = raw.hookDrop;
    }
    return out;
  },
  build(params: ParamValues) {
    const span = num(params.span, 6);
    const height = num(params.height, 4);
    const legWidth = num(params.legWidth, 0.6);
    const trolleyPos = Math.min(1, Math.max(0, num(params.trolleyPos, 0.5)));
    const hookDrop = Math.min(1, Math.max(0, num(params.hoist, 0.3)));

    const mesh = new MeshBuilder();
    // 거더 춤은 스팬을 따라 자란다. 20 m 스팬에 30 cm 보를 걸면 보는 사람이 먼저
    // 처질 것 같다고 느껴서, 규모가 커질수록 보가 두꺼워져야 크레인으로 읽힌다.
    const girderHeight = Math.min(0.6, Math.max(0.18, span * 0.08));
    const girderWidth = Math.min(0.45, Math.max(0.14, legWidth * 0.5));
    const flange = Math.min(0.1, Math.max(0.03, girderHeight * 0.18));
    const legTop = height - girderHeight;

    const postSize = Math.min(0.3, Math.max(0.08, legWidth * 0.28));
    const postX = (legWidth - postSize) / 2;
    const wheelRadius = Math.min(0.14, Math.max(0.06, legWidth * 0.2));
    const bogieY = wheelRadius + 0.04;
    const footTop = bogieY + 0.07;
    const headH = Math.min(0.16, Math.max(0.06, (legTop - footTop) * 0.08));
    const postHeight = Math.max(0.1, legTop - headH - footTop);
    const postTop = footTop + postHeight;
    // A 자 다리 — 기둥이 아래에서 벌어지고 위에서 거더 폭으로 모인다. 이 벌림이
    // 크레인이 앞뒤로 넘어지지 않게 잡는 실제 구조다.
    const headX = girderWidth / 2 + 0.06;
    const topX = Math.min(postX, Math.max(0, headX - postSize / 2));
    const postXAt = (y: number) =>
      postX + ((topX - postX) * (y - footTop)) / postHeight;

    for (const fz of [span / 2, -span / 2]) {
      mesh.material('safety');
      for (const sign of [1, -1]) {
        mesh.beam([sign * postX, footTop, fz], [sign * topX, postTop, fz], postSize);
      }
      // 다리 머리 — 기둥 둘을 모아 거더를 받는 판.
      mesh.bevelBox(headX * 2, headH, postSize + 0.06, {
        at: [0, postTop + headH / 2, fz],
        bevel: Math.min(0.02, headH * 0.2),
      });

      // 하부 대차 — 레일 위를 구르는 짙은 강철 빔과 차륜, 양 끝의 완충 고무.
      mesh.material('steel');
      mesh.bevelBox(legWidth + 0.2, 0.14, postSize + 0.12, {
        at: [0, bogieY, fz],
        bevel: 0.025,
      });
      // 수평 타이와 X 브레이스. 기둥 둘만 세워두면 사다리처럼 보인다.
      const tieY = footTop + postHeight * 0.45;
      const tieX = postXAt(tieY) - postSize / 2;
      const footX = postX - postSize / 2;
      if (tieX > 0.02) {
        mesh.box(tieX * 2, 0.1, postSize * 0.6, {at: [0, tieY, fz]});
        for (const sign of [1, -1]) {
          mesh.beam(
            [sign * footX, footTop + 0.05, fz],
            [-sign * tieX, tieY - 0.05, fz],
            0.05
          );
        }
      }
      mesh.material('rubber');
      for (const sign of [1, -1]) {
        mesh.box(0.04, 0.1, postSize * 0.7, {
          at: [sign * (legWidth / 2 + 0.08), bogieY, fz],
        });
      }

      // 주행 차륜 — 플랜지가 있는 레일 바퀴. 축을 Z 로 눕혀야 +X 로 굴러간다.
      mesh.material('metal');
      for (const px of [postX, -postX]) {
        mesh.lathe(
          [
            [0, -0.045],
            [wheelRadius * 1.08, -0.045],
            [wheelRadius * 1.08, -0.03],
            [wheelRadius, -0.025],
            [wheelRadius, 0.04],
            [0, 0.04],
          ],
          {at: [px, wheelRadius, fz], rotation: {x: Math.PI / 2}, segments: 14}
        );
      }

      // 하부 경고 도장. 지게차가 스치는 높이라 현장에서 반드시 칠하는 구간이다.
      if (postHeight > 0.7) {
        mesh.material('warning');
        for (const sign of [1, -1]) {
          const y = footTop + 0.35;
          mesh.box(postSize + 0.02, 0.2, postSize + 0.02, {
            at: [sign * postXAt(y), y, fz],
            rotation: {z: sign * Math.atan2(postX - topX, postHeight)},
          });
        }
      }
    }

    // 브리지 거더. 플랜지 둘과 웨브로 나눠 I 형강 실루엣을 만들고, 웨브 양옆에
    // 1 m 남짓마다 보강판을 붙인다 — 매끈한 판 하나보다 훨씬 무거운 보로 읽힌다.
    const girderLength = span + 0.3;
    const webT = girderWidth * 0.2;
    mesh.material('safety');
    mesh.box(girderWidth, flange, girderLength, {at: [0, height - flange / 2, 0]});
    mesh.box(girderWidth, flange, girderLength, {at: [0, legTop + flange / 2, 0]});
    mesh.box(webT, girderHeight - flange * 2, girderLength, {
      at: [0, legTop + girderHeight / 2, 0],
    });
    const ribs = Math.max(2, Math.round(span / 1.2) + 1);
    const ribW = (girderWidth - webT) / 2 - 0.005;
    for (let i = 0; i < ribs; i++) {
      const z = -span / 2 + (i * span) / (ribs - 1);
      for (const sign of [1, -1]) {
        mesh.box(ribW, girderHeight - flange * 2, 0.012, {
          at: [sign * (webT / 2 + ribW / 2), legTop + girderHeight / 2, z],
        });
      }
    }

    // 트롤리 스토퍼 — 거더 끝 하부 플랜지 위의 고무 완충.
    mesh.material('rubber');
    for (const z of [girderLength / 2 - 0.05, -girderLength / 2 + 0.05]) {
      for (const sign of [1, -1]) {
        mesh.box(ribW * 0.8, 0.08, 0.06, {
          at: [sign * (webT / 2 + ribW / 2), legTop + flange + 0.04, z],
        });
      }
    }

    // 트롤리. 하부 플랜지 위를 구르는 언더슬렁이라 차륜이 거더 옆으로 드러난다.
    const trolleyLength = Math.min(0.9, Math.max(0.35, span * 0.14));
    const trolleyTravel = Math.max(0, span / 2 - trolleyLength / 2 - 0.1);
    const trolleyZ = (trolleyPos * 2 - 1) * trolleyTravel;
    const bodyHeight = 0.22;
    const bodyBottom = legTop - 0.03 - bodyHeight;
    const axleY = legTop + flange + 0.075;
    const plateTop = axleY + 0.06;
    const bodyR = bodyHeight / 2;
    const bodyY = bodyBottom + bodyR;
    // 옆판은 하부 플랜지 바로 밑에서 끝난다 — 더 내리면 호이스트 몸통을 가린다.
    const plateBottom = bodyY + bodyR * 0.6;

    mesh.material('steel');
    for (const px of [girderWidth / 2 + 0.055, -girderWidth / 2 - 0.055]) {
      mesh.box(0.04, plateTop - plateBottom, trolleyLength * 0.8, {
        at: [px, (plateTop + plateBottom) / 2, trolleyZ],
      });
    }
    // 감속기 — 호이스트 몸통 한쪽 끝.
    mesh.bevelBox(girderWidth + 0.16, bodyHeight * 0.9, 0.12, {
      at: [0, bodyY, trolleyZ - trolleyLength / 2 + 0.06],
      bevel: 0.02,
    });
    mesh.material('metal');
    for (const px of [girderWidth / 2 + 0.03, -girderWidth / 2 - 0.03]) {
      for (const dz of [trolleyLength * 0.3, -trolleyLength * 0.3]) {
        mesh.cylinder(0.075, 0.075, 0.05, {
          at: [px, axleY, trolleyZ + dz],
          rotation: {z: Math.PI / 2},
          segments: 10,
        });
      }
    }
    // 호이스트 몸통 — 거더를 따라 누운 원통(모터 + 드럼 덮개). 끝을 둥글게 깎는다.
    const bodyLen = trolleyLength - 0.12;
    mesh.material('housing');
    mesh.lathe(
      [
        [0, -bodyLen / 2],
        [bodyR * 0.8, -bodyLen / 2],
        [bodyR, -bodyLen / 2 + bodyR * 0.25],
        [bodyR, bodyLen / 2 - bodyR * 0.4],
        [bodyR * 0.7, bodyLen / 2],
        [0, bodyLen / 2],
      ],
      {at: [0, bodyY, trolleyZ + 0.06], rotation: {x: Math.PI / 2}, segments: 16}
    );

    // 훅 블록. 훅 끝이 지면을 뚫지 않도록 최저 높이를 잡아 둔다 — 파라미터를 끝까지
    // 내렸을 때 y = 0 아래로 빠지면 경계 상자와 바닥 스냅이 함께 어긋난다.
    const blockTop = Math.max(0.42, bodyBottom - hookDrop * height);

    mesh.material('metal');
    for (const px of [0.05, -0.05]) {
      mesh.cylinder(0.01, 0.01, Math.max(0.001, bodyY - blockTop), {
        at: [px, (bodyY + blockTop) / 2, trolleyZ],
        segments: 6,
        caps: false,
      });
    }
    mesh.cylinder(0.03, 0.04, 0.05, {
      at: [0, blockTop - 0.205, trolleyZ],
      segments: 10,
    });
    // 갈고리 — 토러스 270° 를 세워 위 한쪽이 열리게 둔다.
    mesh.torus(0.06, 0.022, {
      at: [0, blockTop - 0.29, trolleyZ],
      rotation: {x: Math.PI / 2},
      arc: 270,
      segments: 12,
      tubeSegments: 6,
    });
    mesh.material('warning');
    mesh.lathe(
      [
        [0, blockTop + 0.005],
        [0.08, blockTop],
        [0.12, blockTop - 0.04],
        [0.12, blockTop - 0.15],
        [0.08, blockTop - 0.18],
        [0, blockTop - 0.18],
      ],
      {at: [0, 0, trolleyZ], segments: 14}
    );

    // 조작 펜던트 — 호이스트에서 늘어진 케이블 끝의 손잡이 함. 사람이 지상에서 크레인을
    // 부린다는 것을 말해 주는 부위다. 거더가 낮아 늘어뜨릴 자리가 없으면 생략한다.
    const pendantTop = Math.min(1.5, bodyBottom - 0.4);
    if (pendantTop > 0.5) {
      const px = Math.min(bodyR + 0.06, legWidth / 2 + 0.05);
      const pz = trolleyZ + trolleyLength * 0.25;
      mesh.material('rubber');
      mesh.cylinder(0.008, 0.008, bodyY - pendantTop, {
        at: [px, (bodyY + pendantTop) / 2, pz],
        segments: 5,
        caps: false,
      });
      mesh.material('warning');
      mesh.bevelBox(0.08, 0.22, 0.07, {at: [px, pendantTop - 0.11, pz], bevel: 0.015});
      mesh.material('signal');
      mesh.cylinder(0.018, 0.018, 0.02, {
        at: [px, pendantTop - 0.04, pz + 0.04],
        rotation: {x: Math.PI / 2},
        segments: 8,
      });
    }

    return mesh.finish();
  },
};

export default gantryCrane;
