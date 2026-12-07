import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {
  button,
  emergencyStop,
  face,
  louvre,
  plate,
  pullHandle,
  stackLight,
} from '@/lib/twin/parametric/builders/machine-parts';
import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 산업용 오븐 / 경화로.
 *
 * 두꺼운 단열 벽과 여닫이문, 그리고 지붕으로 빠지는 배기 덕트가 이 기계를
 * 알아보는 단서다. 문이 **바깥으로 열리는** 것이 실물이라, 열린 문짝이 앞
 * 통로를 차지한다 — 그 폭이 배치 검토에서 실제로 문제가 되는 값이다.
 */
const industrialOven: ParametricBuilder = {
  id: 'industrial-oven',
  nameKey: 'industrialOven',
  category: 'machine',
  tags: ['oven', 'furnace', 'curing', 'heat', 'batch'],
  anim: [{name: 'door', kind: 'lift'}],
  params: {
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 2,
      min: 1,
      max: 5,
      step: 0.1,
      unit: 'm',
    },
    depth: {
      kind: 'number',
      labelKey: 'depth',
      default: 1.8,
      min: 0.8,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 2.2,
      min: 1.2,
      max: 3.5,
      step: 0.1,
      unit: 'm',
    },
    door: {
      kind: 'number',
      labelKey: 'door',
      default: 0,
      min: 0,
      max: 1,
      step: 0.01,
    },
  },
  build(params: ParamValues) {
    const width = num(params.width, 2);
    const depth = num(params.depth, 1.8);
    const height = num(params.height, 2.2);
    const door = Math.min(1, Math.max(0, num(params.door, 0)));

    const hx = width / 2;
    const hz = depth / 2;
    const legH = Math.min(0.22, height * 0.1);
    const wallT = Math.min(0.12, width * 0.07);
    const bodyH = height - legH;
    const bodyY = legH + bodyH / 2;
    const bevel = Math.min(0.04, wallT * 0.4);

    const mesh = new MeshBuilder();

    // 다리와 하부 틀 — 오븐은 바닥에서 띄워 놓는다(열이 바닥으로 가지 않게). 다리를 틀로 이어야 다리 넷이 아니라
    // 받침대 위의 함체로 읽힌다.
    mesh.material('steel');
    const leg = Math.min(0.1, width * 0.06);
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) {
        mesh.box(leg, legH, leg, {at: [sx * (hx - 0.12), legH / 2, sz * (hz - 0.12)]});
        mesh.box(leg * 1.6, 0.012, leg * 1.6, {
          at: [sx * (hx - 0.12), 0.006, sz * (hz - 0.12)],
          material: 'rubber',
        });
      }
    }
    for (const sz of [1, -1]) {
      mesh.box(width - 0.24, leg * 0.6, leg * 0.6, {
        at: [0, legH - leg * 0.3, sz * (hz - 0.12)],
      });
    }
    for (const sx of [1, -1]) {
      mesh.box(leg * 0.6, leg * 0.6, depth - 0.24, {
        at: [sx * (hx - 0.12), legH - leg * 0.3, 0],
      });
    }

    // 단열 본체 — 앞면에 가열실 개구부가 파인다. 뒤 몸통 하나와 개구부를 두르는 테두리 넷으로 나눠, 문을 열면
    // 안쪽의 스테인리스 내벽과 선반이 보이게 한다. 테두리 폭이 곧 단열 벽 두께다.
    const cavity = Math.max(0.2, depth * 0.62);
    const shellFront = hz - cavity;
    const openW = width - wallT * 2;
    const openH = bodyH - wallT * 2;
    mesh.material('housing');
    mesh.bevelBox(width, bodyH, shellFront + hz, {
      at: [0, bodyY, (shellFront - hz) / 2],
      bevel,
    });
    for (const sx of [1, -1]) {
      mesh.bevelBox(wallT + bevel, bodyH, cavity + bevel, {
        at: [sx * (hx - (wallT + bevel) / 2), bodyY, hz - (cavity + bevel) / 2],
        bevel,
      });
    }
    for (const sy of [1, -1]) {
      mesh.box(openW, wallT, cavity, {
        at: [0, bodyY + sy * (bodyH / 2 - wallT / 2), hz - cavity / 2],
      });
    }
    // 내벽 · 선반 — 문을 열었을 때 보이는 가열실. 선반은 양옆 레일에 얹힌다.
    mesh.material('metal');
    const linerZ = hz - cavity / 2;
    mesh.box(openW, openH, 0.004, {
      at: [0, bodyY, shellFront + 0.002],
      material: 'steel',
    });
    for (const sx of [1, -1]) {
      mesh.box(0.004, openH, cavity, {at: [sx * (openW / 2 - 0.002), bodyY, linerZ]});
    }
    for (const sy of [1, -1]) {
      mesh.box(openW, 0.004, cavity, {
        at: [0, bodyY + sy * (openH / 2 - 0.002), linerZ],
      });
    }
    const shelves = Math.max(1, Math.min(4, Math.floor(openH / 0.45)));
    for (let i = 1; i <= shelves; i++) {
      const y = bodyY - openH / 2 + (openH * i) / (shelves + 1);
      mesh.box(openW - 0.06, 0.02, cavity * 0.85, {
        at: [0, y, linerZ],
        material: 'chrome',
      });
    }
    // 문틀 개스킷 — 문이 닫히면 가려지고, 열리면 검은 테로 드러난다.
    const front = face([0, bodyY, hz], 0);
    for (const s of [1, -1]) {
      plate(
        mesh,
        front,
        s * (openW / 2 + wallT * 0.35),
        0,
        wallT * 0.3,
        openH + wallT * 0.7,
        0.004,
        'rubber'
      );
      plate(
        mesh,
        front,
        0,
        s * (openH / 2 + wallT * 0.35),
        openW + wallT * 0.4,
        wallT * 0.3,
        0.004,
        'rubber'
      );
    }

    // 회사 띠 — 옆 · 뒷면 위쪽을 두른다(앞은 문이 덮는다). 한 상자로 두르면 가열실을 가로질러 문을 열었을 때
    // 안에서 보이므로 세 면에 따로 붙인다.
    const bandH = Math.min(0.06, bodyH * 0.03);
    const bandY = legH + bodyH * 0.86;
    for (const sx of [1, -1]) {
      mesh.box(0.004, bandH, depth - 0.02, {
        at: [sx * (hx + 0.002), bandY, -0.01],
        material: 'accent',
      });
    }
    mesh.box(width, bandH, 0.004, {at: [0, bandY, -hz - 0.002], material: 'accent'});

    // 문짝 — 힌지가 +X 모서리에 있고 바깥으로 열린다. 문짝 위 부품(빗장 · 창 · 명판)은 문의 국소 좌표로 붙여
    // 문과 함께 돈다.
    const swing = door * (Math.PI * 0.55);
    const leafW = width * 0.98;
    const leafH = bodyH * 0.94;
    const hingeX = hx;
    const hingeZ = hz + wallT / 2;
    const cx = hingeX - Math.cos(swing) * (leafW / 2);
    const cz = hingeZ + Math.sin(swing) * (leafW / 2);
    mesh.bevelBox(leafW, leafH, wallT, {
      at: [cx, bodyY, cz],
      rotation: {y: swing},
      bevel: Math.min(0.025, wallT * 0.25),
      material: 'housing',
    });
    const leaf = face(
      [cx + Math.sin(swing) * (wallT / 2), bodyY, cz + Math.cos(swing) * (wallT / 2)],
      swing
    );
    // 빗장 둘 — 문을 개스킷에 눌러 닫는 압착 레버. 자유단(−X 쪽)에 있다.
    for (const v of [leafH * 0.28, -leafH * 0.28]) {
      plate(mesh, leaf, -leafW / 2 + 0.12, v, 0.07, 0.14, 0.03, 'steel');
      mesh.box(0.03, 0.2, 0.03, {
        at: leaf.at(-leafW / 2 + 0.12, v - 0.06, 0.045),
        rotation: {y: swing, z: 0.25},
        material: 'chrome',
      });
    }
    pullHandle(mesh, leaf, -leafW / 2 + 0.24, 0, Math.min(0.5, leafH * 0.3));
    // 점검창 · 명판 · 고온 경고.
    const winW = Math.min(0.32, leafW * 0.2);
    plate(mesh, leaf, 0, leafH * 0.18, winW + 0.06, winW * 0.7 + 0.06, 0.008, 'steel');
    plate(mesh, leaf, 0, leafH * 0.18, winW, winW * 0.7, 0.004, 'glass', 0.008);
    plate(
      mesh,
      leaf,
      0,
      -leafH * 0.3,
      Math.min(0.4, leafW * 0.25),
      0.08,
      0.004,
      'metal'
    );
    plate(mesh, leaf, 0, -leafH * 0.18, 0.12, 0.1, 0.004, 'warning');
    // 경첩 — 몸통에 고정된 세 마디. 문이 돌아도 제자리에 있다.
    for (const v of [-0.38, 0, 0.38]) {
      mesh.cylinder(0.025, 0.025, Math.min(0.14, leafH * 0.08), {
        at: [hingeX + 0.012, bodyY + v * leafH, hingeZ],
        segments: 6,
        material: 'steel',
      });
    }

    // 배기 덕트 — 지붕에서 위로. 밑의 댐퍼 상자 · 플랜지 · 빗물 갓이 붙어야 굴뚝으로 읽힌다.
    const ductX = -hx * 0.45;
    const ductR = width * 0.11;
    const ductTop = height * 1.36;
    mesh.box(ductR * 2.6, Math.min(0.12, height * 0.05), ductR * 2.6, {
      at: [ductX, height + Math.min(0.06, height * 0.025), 0],
      material: 'steel',
    });
    mesh.lathe(
      [
        [ductR * 1.2, height],
        [ductR * 1.2, height + height * 0.08],
        [ductR, height + height * 0.085],
        [ductR, ductTop - 0.04],
      ],
      {at: [ductX, 0, 0], segments: 16, crease: 30, material: 'metal'}
    );
    // 빗물 갓 — 덕트 위에 떠 있는 원뿔. 받침 다리 셋이 덕트에 물린다.
    mesh.lathe(
      [
        [width * 0.13, ductTop - 0.01],
        [width * 0.13, ductTop],
        [0, ductTop + 0.03],
      ],
      {at: [ductX, 0, 0], segments: 16, material: 'metal'}
    );
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      mesh.box(0.015, 0.06, 0.015, {
        at: [
          ductX + Math.cos(a) * ductR * 0.95,
          ductTop - 0.035,
          Math.sin(a) * ductR * 0.95,
        ],
        material: 'steel',
      });
    }

    // 순환 송풍기 모터 — 지붕 뒤쪽. 오븐이 열을 돌린다는 단서다.
    const blowerR = Math.min(0.13, width * 0.07);
    const blowerX = hx * 0.4;
    const blowerZ = -hz * 0.35;
    mesh.box(blowerR * 3, 0.04, blowerR * 3, {
      at: [blowerX, height + 0.02, blowerZ],
      material: 'steel',
    });
    mesh.lathe(
      [
        [blowerR * 0.8, 0.04],
        [blowerR, 0.06],
        [blowerR, blowerR * 2.6],
        [blowerR * 0.7, blowerR * 2.8],
        [0, blowerR * 2.85],
      ],
      {at: [blowerX, height, blowerZ], segments: 12, crease: 30, material: 'accent'}
    );

    // 컨트롤 박스 — 앞면 +X 쪽 벽에 붙는다(문과 겹치지 않는 유일한 자리). 온도 조절기 화면 · 버튼 · 비상정지가
    // 있고, 위에 경광등이 선다.
    const boxH = bodyH * 0.42;
    const boxD = depth * 0.36;
    const boxY = legH + bodyH * 0.62;
    const boxZ = -hz * 0.3;
    mesh.bevelBox(0.14, boxH, boxD, {
      at: [hx + 0.07, boxY, boxZ],
      bevel: 0.015,
      material: 'housing',
    });
    const ctrl = face([hx + 0.14, boxY, boxZ], Math.PI / 2);
    plate(mesh, ctrl, 0, boxH * 0.2, boxD * 0.66, boxH * 0.38, 0.004, 'steel');
    plate(mesh, ctrl, 0, boxH * 0.2, boxD * 0.58, boxH * 0.3, 0.004, 'screen', 0.004);
    emergencyStop(mesh, ctrl, -boxD * 0.25, -boxH * 0.25);
    button(mesh, ctrl, boxD * 0.05, -boxH * 0.25, 0.016, 'led');
    button(mesh, ctrl, boxD * 0.22, -boxH * 0.25, 0.016, 'warning');
    stackLight(mesh, hx + 0.07, boxY + boxH / 2, boxZ - boxD * 0.25, 1.2);

    // 옆면 흡기 루버와 뒷면 고온 경고 띠.
    const left = face([-hx, 0, 0], -Math.PI / 2);
    louvre(
      mesh,
      left,
      0,
      legH + bodyH * 0.25,
      Math.min(0.6, depth * 0.35),
      Math.min(0.3, bodyH * 0.18)
    );
    const rear = face([0, legH + bodyH * 0.06, -hz], Math.PI);
    const stripes = Math.max(4, Math.min(10, Math.round((width * 0.9) / 0.22)));
    const stripeW = (width * 0.9) / stripes;
    for (let i = 0; i < stripes; i++) {
      plate(
        mesh,
        rear,
        -width * 0.45 + stripeW * (i + 0.5),
        0,
        stripeW,
        0.08,
        0.004,
        i % 2 ? 'rubber' : 'warning'
      );
    }

    return mesh.finish();
  },
};

export default industrialOven;
