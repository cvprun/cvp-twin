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
    const postHeight = Math.max(0.1, legTop - footTop);
    const gusset = Math.min(0.4, postHeight * 0.25, legWidth * 0.8);

    // 다리 프레임 둘. 한 프레임은 주행 방향으로 벌린 기둥 한 쌍이고, 이 벌림이
    // 크레인이 앞뒤로 넘어지지 않게 잡는 실제 구조다.
    for (const fz of [span / 2, -span / 2]) {
      mesh.material('frame');
      for (const px of [postX, -postX]) {
        mesh.box(postSize, postHeight, postSize, {
          at: [px, footTop + postHeight / 2, fz],
        });
      }
      mesh.box(legWidth + 0.2, 0.14, postSize + 0.12, {at: [0, bogieY, fz]});

      // 주행 차륜. 축을 Z 로 눕혀야 레일을 따라 +X 로 굴러간다.
      mesh.material('metal');
      for (const px of [postX, -postX]) {
        mesh.cylinder(wheelRadius, wheelRadius, 0.08, {
          at: [px, wheelRadius, fz],
          rotation: {x: Math.PI / 2},
          segments: 16,
        });
      }

      // 수평 타이와 X 브레이스. 기둥 둘만 세워두면 사다리처럼 보인다.
      const tieY = footTop + postHeight * 0.45;
      const braceRun = legWidth - postSize;
      const braceRise = tieY - footTop;
      mesh.box(braceRun, 0.1, postSize * 0.7, {at: [0, tieY, fz]});
      for (const sign of [1, -1]) {
        mesh.box(Math.hypot(braceRun, braceRise), 0.055, 0.055, {
          at: [0, footTop + braceRise / 2, fz],
          rotation: {z: Math.atan2(braceRise, braceRun) * sign},
        });
      }

      // 거더와 기둥이 만나는 어깨의 거싯. 상자로는 낼 수 없는 사선이라 삼각 단면을
      // 압출한다. 반대쪽은 좌표를 뒤집는 대신 Y 축 180° 로 돌린다 — 거울로 만들면
      // 단면 감김이 뒤집혀 법선이 안쪽을 향한다.
      mesh.material('frame');
      for (const sign of [1, -1]) {
        mesh.extrude(
          [
            [0, 0],
            [-gusset, 0],
            [0, -gusset],
          ],
          postSize,
          {
            at: [postX * sign, legTop, fz],
            rotation: sign > 0 ? undefined : {y: Math.PI},
          }
        );
      }

      // 하부 경고 도장. 지게차가 스치는 높이라 현장에서 반드시 칠하는 구간이다.
      if (postHeight > 0.7) {
        mesh.material('warning');
        for (const px of [postX, -postX]) {
          mesh.box(postSize + 0.02, 0.2, postSize + 0.02, {
            at: [px, footTop + 0.35, fz],
          });
        }
      }
    }

    // 브리지 거더. 플랜지 둘과 웨브로 나눠 I 형강 실루엣을 만든다.
    const girderLength = span + 0.3;
    mesh.material('frame');
    mesh.box(girderWidth, flange, girderLength, {at: [0, height - flange / 2, 0]});
    mesh.box(girderWidth, flange, girderLength, {at: [0, legTop + flange / 2, 0]});
    mesh.box(girderWidth * 0.35, girderHeight - flange * 2, girderLength, {
      at: [0, legTop + girderHeight / 2, 0],
    });

    // 트롤리 스토퍼.
    mesh.material('accent');
    for (const z of [girderLength / 2 - 0.05, -girderLength / 2 + 0.05]) {
      mesh.box(girderWidth * 0.6, 0.14, 0.06, {at: [0, legTop + flange + 0.07, z]});
    }

    // 트롤리. 하부 플랜지 위를 구르는 언더슬렁이라 차륜이 거더 옆으로 드러난다.
    const trolleyLength = Math.min(0.9, Math.max(0.35, span * 0.14));
    const trolleyTravel = Math.max(0, span / 2 - trolleyLength / 2 - 0.1);
    const trolleyZ = (trolleyPos * 2 - 1) * trolleyTravel;
    const bodyHeight = 0.22;
    const bodyBottom = legTop - 0.03 - bodyHeight;
    const axleY = legTop + flange + 0.075;
    const plateTop = axleY + 0.06;

    mesh.material('metal');
    mesh.box(girderWidth + 0.24, bodyHeight, trolleyLength, {
      at: [0, bodyBottom + bodyHeight / 2, trolleyZ],
    });
    for (const px of [girderWidth / 2 + 0.055, -girderWidth / 2 - 0.055]) {
      mesh.box(0.04, plateTop - bodyBottom, trolleyLength, {
        at: [px, (plateTop + bodyBottom) / 2, trolleyZ],
      });
    }
    for (const px of [girderWidth / 2 + 0.03, -girderWidth / 2 - 0.03]) {
      for (const dz of [trolleyLength * 0.3, -trolleyLength * 0.3]) {
        mesh.cylinder(0.075, 0.075, 0.05, {
          at: [px, axleY, trolleyZ + dz],
          rotation: {z: Math.PI / 2},
          segments: 10,
        });
      }
    }

    // 훅 블록. 훅 끝이 지면을 뚫지 않도록 최저 높이를 잡아 둔다 — 파라미터를 끝까지
    // 내렸을 때 y = 0 아래로 빠지면 경계 상자와 바닥 스냅이 함께 어긋난다.
    const blockTop = Math.max(0.42, bodyBottom - hookDrop * height);
    const shankBottom = blockTop - 0.28;

    for (const px of [0.07, -0.07]) {
      mesh.cylinder(0.012, 0.012, Math.max(0.001, bodyBottom - blockTop), {
        at: [px, (bodyBottom + blockTop) / 2, trolleyZ],
        segments: 6,
        caps: false,
      });
    }
    mesh.box(0.26, 0.18, 0.2, {at: [0, blockTop - 0.09, trolleyZ]});
    mesh.cylinder(0.07, 0.07, 0.28, {
      at: [0, blockTop - 0.09, trolleyZ],
      rotation: {z: Math.PI / 2},
      segments: 12,
    });
    mesh.material('accent');
    mesh.cylinder(0.03, 0.03, 0.1, {
      at: [0, shankBottom + 0.05, trolleyZ],
      segments: 10,
    });
    // 갈고리. XZ 띠를 X 축으로 세우면 훅의 C 자 단면이 그대로 나온다.
    mesh.arcBand(0.05, 0.1, 0.055, 210, {
      at: [-0.075, shankBottom, trolleyZ],
      rotation: {x: Math.PI / 2},
      segments: 14,
    });

    return mesh.finish();
  },
};

export default gantryCrane;
