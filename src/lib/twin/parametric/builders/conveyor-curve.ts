import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num, pick} from '@/lib/twin/parametric/builders/shared';

const ANGLES = ['45', '90', '180'] as const;

/**
 * 곡선 벨트 컨베이어. 라인의 방향을 XZ 평면에서 꺾는다.
 *
 * 호는 +X 쪽에서 출발해 +Z 로 감긴다. 그런데 호를 그린 그대로 두면 원점이
 * 회전 중심(허브)에 놓여 설비가 한쪽으로 몰린다. 직선 컨베이어와 같은 규약
 * — 바닥 중앙이 원점 — 을 지켜야 에디터가 회전만으로 라인에 이어 붙이므로,
 * 호의 경계를 재서 그 중앙을 원점으로 끌어온 뒤에 부재를 쌓는다.
 */
const conveyorCurve: ParametricBuilder = {
  id: 'conveyor-curve',
  nameKey: 'conveyorCurve',
  category: 'conveyor',
  tags: ['conveyor', 'belt', 'curve', 'transport'],
  anim: [{name: 'speed', kind: 'beltScroll'}],
  params: {
    radius: {
      kind: 'number',
      labelKey: 'radius',
      default: 1.5,
      min: 0.6,
      max: 8,
      step: 0.1,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 0.6,
      min: 0.2,
      max: 2.5,
      step: 0.05,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 0.8,
      min: 0.2,
      max: 2.5,
      step: 0.05,
      unit: 'm',
    },
    angle: {kind: 'enum', labelKey: 'angle', default: '90', options: ANGLES},
    guardRails: {kind: 'boolean', labelKey: 'guardRails', default: true},
  },
  build(params: ParamValues) {
    const radius = num(params.radius, 1.5);
    const width = num(params.width, 0.6);
    const height = num(params.height, 0.8);
    const arcDegrees = Number(pick(params.angle, ANGLES, '90'));
    const rails = bool(params.guardRails, true);

    // 폭이 반지름보다 넓으면 안쪽 반지름이 음수가 되어 띠가 뒤집힌다. 그 경우는
    // 안쪽을 허브 가까이 붙여 두고 폭을 양보한다 — 뒤집힌 면보다는 좁은 벨트가 낫다.
    const inner = Math.max(0.08, radius - width / 2);
    const outer = Math.max(inner + 0.1, radius + width / 2);
    const mid = (inner + outer) / 2;
    const sweep = (arcDegrees * Math.PI) / 180;
    // 도당 한 조각으로 나누면 180 도에서 정점이 배로 뛴다. 6 도 간격이면 이 크기의
    // 설비에서 각이 보이지 않는다.
    const segments = Math.max(6, Math.min(28, Math.round(arcDegrees / 6)));

    // 45 / 90 / 180 은 실루엣이 서로 달라 중심도 다르다. 호를 훑어 경계 상자를 재고
    // 그 중앙만큼 허브를 밀어 둔다.
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i <= 32; i++) {
      const a = (sweep * i) / 32;
      for (const r of [inner, outer]) {
        minX = Math.min(minX, Math.cos(a) * r);
        maxX = Math.max(maxX, Math.cos(a) * r);
        minZ = Math.min(minZ, Math.sin(a) * r);
        maxZ = Math.max(maxZ, Math.sin(a) * r);
      }
    }
    const cx = -(minX + maxX) / 2;
    const cz = -(minZ + maxZ) / 2;

    const mesh = new MeshBuilder();
    const beltY = height;
    const frameY = height - 0.09;

    // 벨트 면. 뷰어가 speed 를 걸 표면이라 재질을 따로 둔다.
    mesh.material('belt');
    mesh.arcBand(inner, outer, 0.04, arcDegrees, {at: [cx, beltY, cz], segments});

    // 안팎 프레임 보. 바깥쪽을 두껍게 두는 것은 곡선 구간에서 짐이 밀려 나가는 쪽이
    // 바깥이고, 실물도 그쪽에 보강재가 붙기 때문이다.
    mesh.material('frame');
    mesh.arcBand(outer, outer + 0.07, 0.14, arcDegrees, {
      at: [cx, frameY, cz],
      segments,
    });
    mesh.arcBand(Math.max(0.02, inner - 0.05), inner, 0.14, arcDegrees, {
      at: [cx, frameY, cz],
      segments,
    });

    // 다리는 호의 양 끝. 180 도는 끝만 받치면 가운데가 처져서 실물도 중간 스탠드를
    // 하나 더 세운다.
    const stations = arcDegrees >= 120 ? [0, sweep / 2, sweep] : [0, sweep];
    const legHeight = Math.max(0.1, height - 0.16);
    for (const a of stations) {
      const dirX = Math.cos(a);
      const dirZ = Math.sin(a);
      mesh.material('frame');
      for (const r of [inner + 0.05, outer - 0.05]) {
        mesh.box(0.07, legHeight, 0.07, {
          at: [cx + dirX * r, legHeight / 2, cz + dirZ * r],
          rotation: {y: -a},
        });
      }
      // 발판이 안팎 다리를 반경 방향으로 잇는다. 이게 없으면 다리 두 개가 따로 선
      // 것처럼 읽혀 스탠드로 보이지 않는다.
      mesh.material('metal');
      mesh.box(outer - inner + 0.22, 0.02, 0.16, {
        at: [cx + dirX * mid, 0.01, cz + dirZ * mid],
        rotation: {y: -a},
      });
    }

    // 양 끝 롤러는 원뿔이다 — 안쪽과 바깥쪽의 선속도가 다르므로 원통을 쓰면 벨트가
    // 곧바로 한쪽으로 몰린다.
    mesh.material('metal');
    const rollerR = 0.055;
    const outerEnd = (rollerR * outer) / mid;
    for (const a of [0, sweep]) {
      mesh.cylinder(outerEnd, (rollerR * inner) / mid, outer - inner + 0.04, {
        at: [cx + Math.cos(a) * mid, beltY - 0.03 - outerEnd, cz + Math.sin(a) * mid],
        rotation: {x: Math.PI / 2, y: Math.PI / 2 - a},
        segments: 14,
      });
    }

    if (rails) {
      mesh.material('warning');
      const railY = beltY + 0.14;
      const railInner = Math.max(0.02, inner - 0.08);
      mesh.arcBand(outer + 0.07, outer + 0.1, 0.05, arcDegrees, {
        at: [cx, railY, cz],
        segments,
      });
      mesh.arcBand(railInner, railInner + 0.03, 0.05, arcDegrees, {
        at: [cx, railY, cz],
        segments,
      });
      for (const a of stations) {
        for (const r of [outer + 0.085, railInner + 0.015]) {
          mesh.box(0.03, 0.16, 0.03, {
            at: [cx + Math.cos(a) * r, beltY + 0.07, cz + Math.sin(a) * r],
            rotation: {y: -a},
          });
        }
      }
    }

    return mesh.finish();
  },
};

export default conveyorCurve;
