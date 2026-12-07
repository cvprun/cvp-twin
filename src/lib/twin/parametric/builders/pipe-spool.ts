import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num, pick} from '@/lib/twin/parametric/builders/shared';

const ENDS = ['plain', 'flange'] as const;

/**
 * 대구경 관재(스풀 / 튜브).
 *
 * 도면의 Trunk 다. 터닝 롤러 위에 눕히거나 안장 위에 올려 두고 용접하는 **가공
 * 대상물**이라 설비가 아니라 소품(prop)으로 분류한다.
 *
 * 중공관이라 끝이 뚫려 보인다. 원기둥으로 그리면 같은 실루엣이라도 봉으로 읽히고,
 * 관재를 다루는 현장에서는 그 차이가 곧 무슨 공정인지의 차이다.
 *
 * 큰 관은 판을 말아 만든 캔 몇 마디를 이어 붙인 것이라, 마디마다 둘레 용접 비드와 서로
 * 엇갈린 길이 방향 심이 남는다. 윗면에는 인양 러그가, 아래에는 목재 라이너를 댄 강재 안장이
 * (또는 안장 없이 굄목과 쐐기가) 있다.
 */
const pipeSpool: ParametricBuilder = {
  id: 'pipe-spool',
  nameKey: 'pipeSpool',
  category: 'prop',
  tags: ['pipe', 'spool', 'tube', 'workpiece', 'shipbuilding', 'plant'],
  params: {
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 2.4,
      min: 0.3,
      max: 6,
      step: 0.1,
      unit: 'm',
    },
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 8,
      min: 1,
      max: 20,
      step: 0.5,
      unit: 'm',
    },
    wall: {
      kind: 'number',
      labelKey: 'wall',
      default: 0.03,
      min: 0.005,
      max: 0.2,
      step: 0.005,
      unit: 'm',
    },
    ends: {kind: 'enum', labelKey: 'ends', default: 'plain', options: ENDS},
    saddles: {kind: 'boolean', labelKey: 'saddles', default: true},
    rings: {kind: 'boolean', labelKey: 'rings', default: false},
  },
  build(params: ParamValues) {
    const diameter = num(params.diameter, 2.4);
    const length = num(params.length, 8);
    const wall = num(params.wall, 0.03);
    const ends = pick(params.ends, ENDS, 'plain');
    const saddles = bool(params.saddles, true);
    const rings = bool(params.rings, false);

    const mesh = new MeshBuilder();
    const r = diameter / 2;
    const ri = Math.max(0, r - Math.max(0.002, wall));
    const clearance = saddles ? Math.min(0.6, Math.max(0.2, r * 0.2)) : 0.02;
    // 플랜지는 관보다 크다. 바닥 직치일 때 관 반지름만 보고 높이를 잡으면 플랜지가
    // 바닥을 파고든다 — 실물도 그래서 플랜지 스풀은 굄목을 더 높이 받친다.
    const faceR = r * 1.16 + 0.03;
    const axisY =
      ends === 'flange' ? Math.max(r + clearance, faceR + 0.03) : r + clearance;
    const segments = Math.max(20, Math.min(36, Math.round(r * 12) + 18));
    const supportX = length * 0.28;
    const alongX = {z: Math.PI / 2};
    const hx = length / 2;

    // 관 — 내벽 · 외벽 · 양 끝 링이 한 번에 나오는 중공 띠.
    mesh.material('metal');
    mesh.arcBand(ri, r, length, 360, {at: [0, axisY, 0], rotation: alongX, segments});

    // 캔 마디 — 판을 만 한 마디가 대략 2.4 m 다. 마디 경계마다 둘레 비드, 마디마다 엇갈린 길이 심.
    const cans = Math.max(1, Math.min(8, Math.round(length / 2.4)));
    const canLen = length / cans;
    const bead = Math.max(0.004, Math.min(0.012, r * 0.008));
    const beadW = Math.max(0.012, Math.min(0.03, r * 0.02));
    mesh.material('steel');
    for (let i = 1; i < cans; i++) {
      mesh.cylinder(r + bead, r + bead, beadW, {
        at: [-hx + i * canLen, axisY, 0],
        rotation: alongX,
        segments,
        caps: false,
      });
    }
    for (let i = 0; i < cans; i++) {
      // 심은 위에서 ±30° 로 엇갈린다 — 이웃 마디의 심이 한 줄로 이어지면 균열이 번진다는 제작 규칙이다.
      const a = (i % 2 === 0 ? 1 : -1) * (Math.PI / 6);
      const seamLen = canLen - beadW * 2 - (i === 0 || i === cans - 1 ? 0.03 : 0);
      mesh.box(seamLen, bead * 1.6, beadW, {
        at: [
          -hx + (i + 0.5) * canLen,
          axisY + Math.cos(a) * (r + bead * 0.5),
          Math.sin(a) * (r + bead * 0.5),
        ],
        rotation: {x: a},
      });
    }

    // 인양 러그 — 대구경 관재는 크레인으로만 옮긴다. 보강 패드 위에 판이 서고, 위에서 ±45° 로 한 쌍씩
    // 기울어 선다. 꼭대기에 세우면 관재 높이가 러그만큼 늘어 쌓아 둘 때의 간격이 달라진다.
    const lugH = Math.max(0.05, Math.min(0.25, r * 0.12));
    const lugT = Math.max(0.012, Math.min(0.04, r * 0.02));
    for (const sign of [1, -1]) {
      const x = sign * Math.min(hx * 0.55, Math.max(0, hx - lugH * 2));
      for (const a of [Math.PI / 4, -Math.PI / 4]) {
        const [c, sn] = [Math.cos(a), Math.sin(a)];
        mesh.box(lugH * 1.6, 0.012, lugT * 4, {
          at: [x, axisY + c * (r + 0.006), sn * (r + 0.006)],
          rotation: {x: a},
        });
        mesh.extrude(
          [
            [-lugH * 0.7, 0],
            [lugH * 0.7, 0],
            [lugH * 0.5, lugH * 0.85],
            [0, lugH],
            [-lugH * 0.5, lugH * 0.85],
          ],
          lugT,
          {at: [x, axisY + c * (r + 0.01), sn * (r + 0.01)], rotation: {x: a}}
        );
      }
    }

    if (rings) {
      // 보강링(스티프너). 진원도를 잡는 부품이라 큰 관재에만 붙는다.
      const count = Math.max(1, Math.min(6, Math.floor(length / 2.2)));
      const ringR = r + Math.max(0.03, r * 0.05);
      for (let i = 1; i <= count; i++) {
        mesh.cylinder(ringR, ringR, 0.07, {
          at: [-hx + (length * i) / (count + 1), axisY, 0],
          rotation: alongX,
          segments,
          caps: false,
        });
      }
    }

    if (ends === 'flange') {
      // 플랜지는 보어가 남아야 관 끝이 계속 뚫려 보인다 — 원판으로 막으면 관이
      // 아니라 봉이 된다. 그래서 관 바깥면에서 시작하는 링 단면 회전체로 그리고, 면 안쪽 링은
      // 관 끝 링이 맡는다(둘을 겹치면 같은 면에서 깜빡인다).
      const thick = 0.04;
      const hub = Math.min(0.12, Math.max(0.04, r * 0.06));
      const boltR = Math.min(0.05, Math.max(0.018, r * 0.06));
      const bolts = Math.max(6, Math.min(16, Math.round(r * 8)));
      mesh.material('accent');
      for (const sign of [1, -1]) {
        mesh.lathe(
          [
            [r, -thick - hub],
            [r + (faceR - r) * 0.35, -thick],
            [faceR, -thick],
            [faceR, 0],
            [r, 0],
          ],
          {
            at: [sign * hx, axisY, 0],
            rotation: {z: -sign * (Math.PI / 2)},
            segments,
            crease: 30,
          }
        );
      }
      mesh.material('steel');
      for (const sign of [1, -1]) {
        for (let i = 0; i < bolts; i++) {
          const a = ((i + 0.5) / bolts) * Math.PI * 2;
          const rr = faceR - boltR * 1.1;
          mesh.box(boltR * 0.9, boltR, boltR, {
            at: [
              sign * (hx - thick - boltR * 0.45),
              axisY + Math.cos(a) * rr,
              Math.sin(a) * rr,
            ],
            rotation: {x: a},
          });
        }
      }
    }

    if (saddles) {
      // 강재 안장 — 바닥판 · 웨브 · 리브 둘 · 곡면 받침판, 관과 닿는 면에는 목재 라이너.
      const width = Math.max(0.2, r * 0.32);
      const liner = Math.max(0.015, Math.min(0.05, r * 0.025));
      const plate = Math.max(0.012, Math.min(0.03, r * 0.015));
      // 받침판 바깥 곡면의 높이. 관이 속이 비어 있어 웨브 · 리브가 이 곡면을 넘으면 관 안에서 보인다 —
      // 그래서 웨브를 세 토막으로 나눠 토막마다 곡면 아래에서 멈춘다.
      const outer = r + liner + plate;
      const under = (z: number) =>
        axisY - Math.sqrt(Math.max(0, outer * outer - z * z));
      const webT = Math.max(0.02, width * 0.12);
      const ribT = Math.max(0.02, width * 0.08);
      for (const sign of [1, -1]) {
        const x = sign * supportX;
        mesh.material('steel');
        for (const [z0, z1] of [
          [-r * 0.25, r * 0.25],
          [r * 0.25, r * 0.7],
          [-r * 0.7, -r * 0.25],
        ]) {
          const top = under(
            z0 < 0 && z1 > 0 ? 0 : Math.min(Math.abs(z0), Math.abs(z1))
          );
          mesh.box(webT, top - 0.04, z1 - z0, {
            at: [x, 0.04 + (top - 0.04) / 2, (z0 + z1) / 2],
          });
        }
        for (const z of [r * 0.42, -r * 0.42]) {
          const top = under(Math.abs(z) - ribT / 2);
          mesh.box(width, top - 0.04, ribT, {at: [x, 0.04 + (top - 0.04) / 2, z]});
        }
        mesh.arcBand(r + liner, r + liner + plate, width * 1.1, 120, {
          at: [x, axisY, 0],
          rotation: {x: (120 * Math.PI) / 180, z: Math.PI / 2},
          segments: 10,
        });
        mesh.material('metal');
        mesh.box(width * 1.5, 0.04, r * 1.7, {at: [x, 0.02, 0]});
        mesh.material('wood');
        mesh.arcBand(r, r + liner, width * 1.05, 110, {
          at: [x, axisY, 0],
          rotation: {x: (125 * Math.PI) / 180, z: Math.PI / 2},
          segments: 10,
        });
      }
    } else {
      // 바닥 직치면 굄목을 받치고 양옆에 쐐기를 박는다. 굄목 없는 관재는 굴러갈 물건으로 읽힌다.
      const beamW = Math.max(0.2, r * 0.3);
      const beamH = Math.max(0.06, r * 0.16);
      const beamY = Math.max(0.03, r * 0.08);
      mesh.material('wood');
      for (const sign of [1, -1]) {
        const x = sign * supportX;
        mesh.box(beamW, beamH, r * 1.5, {at: [x, beamY, 0]});
        // 쐐기 — 굄목 윗면에서 관 옆구리까지 채우는 삼각 블록. 빗변이 관 곡면의 현이 되게 두 점을
        // 곡면 위에 잡는다. {y: -π/2} 가 단면의 가로축을 +Z 로 보낸다.
        const top = beamY + beamH / 2;
        const rise = r * 0.2;
        const lateral = (y: number) => Math.sqrt(Math.max(0, r * r - (axisY - y) ** 2));
        const zA = lateral(top);
        const zB = Math.max(zA + 0.01, lateral(top + rise));
        for (const zs of [1, -1]) {
          const pts: [number, number][] = [
            [zs * zA, top],
            [zs * (zB + r * 0.1), top],
            [zs * zB, top + rise],
          ];
          mesh.extrude(zs > 0 ? pts : pts.reverse(), beamW * 0.7, {
            at: [x, 0, 0],
            rotation: {y: -Math.PI / 2},
          });
        }
      }
    }

    return mesh.finish();
  },
};

export default pipeSpool;
