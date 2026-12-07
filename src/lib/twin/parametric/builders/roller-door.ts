import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 롤러 셔터 / 고속 도어.
 *
 * 개구부 문틀(가이드 레일 · 고무 씰)과 슬랫 커튼, 경고 띠를 두른 보텀 바, 그리고 상부 배럴과 후드, 문틀
 * 옆 조작 버튼 박스와 무릎 높이 광센서로 선다. 커튼이 감기면 배럴이
 * 굵어지는 것이 이 문의 유일한 상태 표시라, 개도를 배럴 반지름에 반영한다 —
 * 커튼만 짧아지고 배럴이 그대로면 천이 어디로 사라졌는지 알 수 없다.
 *
 * 벽에 붙이는 물건이라 두께 방향(Z)이 얇다. wall-panel 과 같은 축 규약을 써서
 * 벽을 세운 뒤 그 자리에 그대로 끼울 수 있게 한다.
 */
const rollerDoor: ParametricBuilder = {
  id: 'roller-door',
  nameKey: 'rollerDoor',
  category: 'infrastructure',
  tags: ['door', 'shutter', 'roller', 'opening', 'dock'],
  anim: [{name: 'open', kind: 'lift'}],
  params: {
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 3,
      min: 1.2,
      max: 8,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 3.5,
      min: 2,
      max: 7,
      step: 0.1,
      unit: 'm',
    },
    open: {
      kind: 'number',
      labelKey: 'open',
      default: 0,
      min: 0,
      max: 1,
      step: 0.01,
    },
  },
  build(params: ParamValues) {
    const width = num(params.width, 3);
    const height = num(params.height, 3.5);
    const open = Math.min(1, Math.max(0, num(params.open, 0)));

    const jambW = Math.min(0.18, width * 0.08);
    const hx = width / 2 + jambW;
    const barrelR = Math.min(0.16 + 0.14 * open, height * 0.09);
    const headerY = height + barrelR * 1.2;
    const curtainH = height * (1 - open);

    const mesh = new MeshBuilder();

    // 문틀 기둥 — 벽에 붙는 짙은 각관. 그 안쪽에 커튼이 타고 오르내리는 가이드 레일(채널)과 고무 씰이 선다.
    // 레일은 바닥과 개구부 꼭대기에만 정점이 있다(커튼 아랫단 판별이 개구부 안 정점을 본다).
    for (const sx of [1, -1]) {
      mesh.material('steel');
      mesh.box(jambW, headerY, 0.16, {
        at: [sx * (width / 2 + jambW / 2), headerY / 2, 0],
      });
      mesh.material('metal');
      mesh.box(jambW * 0.5, height, 0.08, {
        at: [sx * (width / 2 - 0.01), height / 2, 0.05],
      });
      mesh.material('rubber');
      mesh.box(jambW * 0.18, height, 0.02, {
        at: [sx * (width / 2 - 0.01 - jambW * 0.22), height / 2, 0.1],
      });
    }

    // 상부 후드 — 배럴을 덮는 함체. 실물에서 배럴은 대개 후드 안에 있고, 여기서는 감긴 양이 보이도록 앞을
    // 열어 둔다. 양 끝 브래킷판이 배럴 축을 받친다.
    mesh.material('accent');
    mesh.box(width + jambW * 2, barrelR * 2.4, 0.1, {
      at: [0, headerY, -0.12],
    });
    mesh.box(width + jambW * 2, 0.08, 0.34, {
      at: [0, headerY + barrelR * 1.2, -0.02],
    });
    mesh.material('steel');
    for (const sx of [1, -1]) {
      mesh.box(0.02, barrelR * 2.4, 0.3, {
        at: [sx * (width / 2 + jambW - 0.01), headerY, -0.01],
      });
    }

    // 배럴 — 감긴 커튼. 개도가 커질수록 굵어진다. 끝판과 축이 있어야 감긴 롤로 읽힌다.
    mesh.material('accent');
    mesh.cylinder(barrelR, barrelR, width - 0.02, {
      at: [0, headerY, 0],
      rotation: {z: Math.PI / 2},
      segments: 20,
    });
    mesh.material('metal');
    for (const sx of [1, -1]) {
      mesh.cylinder(barrelR + 0.006, barrelR + 0.006, 0.012, {
        at: [sx * (width / 2 - 0.004), headerY, 0],
        rotation: {z: Math.PI / 2},
        segments: 20,
      });
      mesh.cylinder(0.025, 0.025, jambW, {
        at: [sx * (width / 2 + jambW / 2), headerY, 0],
        rotation: {z: Math.PI / 2},
        segments: 8,
        material: 'chrome',
      });
    }

    // 커튼 — 슬랫 여러 장. 남은 높이만큼만 그린다. 슬랫을 살짝 띄어 쌓아 이음 줄이 남게 한다.
    if (curtainH > 0.05) {
      const slatH = 0.14;
      const slats = Math.max(1, Math.floor(curtainH / slatH));
      mesh.material('accent');
      for (let i = 0; i < slats; i++) {
        const y = height - slatH / 2 - i * slatH;
        mesh.box(width, slatH * 0.94, 0.05, {at: [0, y, 0]});
      }
      // 보텀 바 — 커튼 아랫단의 굵은 바와 그 밑의 고무 씰. 개도에 상관없이 아랫단이 눈에 띄도록 노랑 · 검정
      // 경고 띠를 두른다.
      const barY = height - curtainH;
      mesh.material('steel');
      mesh.box(width + 0.04, 0.1, 0.08, {at: [0, barY + 0.06, 0]});
      mesh.material('rubber');
      mesh.box(width, 0.02, 0.06, {at: [0, barY + 0.01, 0]});
      mesh.material('warning');
      mesh.box(width * 0.96, 0.06, 0.1, {at: [0, barY + 0.06, 0.005]});
      mesh.material('rubber');
      const blocks = Math.max(2, Math.round((width * 0.96) / 0.3));
      for (let i = 0; i < blocks; i++) {
        const x = -width * 0.48 + (width * 0.96 * (i + 0.25)) / blocks;
        mesh.box((width * 0.96) / blocks / 2, 0.062, 0.102, {
          at: [x, barY + 0.06, 0.005],
        });
      }
    }

    // 바닥 문턱 — 문이 닫히는 자리를 표시한다.
    mesh.material('metal');
    mesh.box(width + jambW * 2, 0.03, 0.2, {at: [0, 0.015, 0]});

    // 안전 광센서 — 문틀 앞면 무릎 높이의 송수광기 한 쌍. 개구부 밖(문틀 위)에 둔다.
    mesh.material('steel');
    for (const sx of [1, -1]) {
      mesh.box(jambW * 0.6, 0.08, 0.04, {
        at: [sx * (width / 2 + jambW / 2), 0.35, 0.1],
      });
    }
    mesh.material('led');
    mesh.box(jambW * 0.3, 0.025, 0.006, {at: [width / 2 + jambW / 2, 0.35, 0.123]});

    // 조작 버튼 박스 — 올림 · 정지(적색) · 내림.
    const boxX = hx + 0.07;
    mesh.material('housing');
    mesh.bevelBox(0.14, 0.24, 0.1, {at: [boxX, 1.2, 0.05], bevel: 0.01});
    for (const [dy, material] of [
      [0.06, 'metal'],
      [0, 'signal'],
      [-0.06, 'metal'],
    ] as const) {
      mesh.cylinder(0.018, 0.018, 0.016, {
        at: [boxX, 1.2 + dy, 0.105],
        rotation: {x: Math.PI / 2},
        segments: 10,
        material,
      });
    }

    return mesh.finish();
  },
};

export default rollerDoor;
