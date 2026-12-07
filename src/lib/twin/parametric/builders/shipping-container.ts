import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int, num, pick} from '@/lib/twin/parametric/builders/shared';

const SIZES = ['20ft', '40ft'] as const;

/**
 * ISO 해상 컨테이너.
 *
 * 규격이 정해진 물건이라 길이·높이를 자유 수치로 열지 않고 20 ft / 40 ft 만
 * 고른다 — 야드 배치 검토에서 중요한 것은 "몇 개가 들어가는가"이고, 그 답은
 * 규격 치수에서만 나온다. 문은 −X 끝이고, 적재는 위로 쌓는다.
 */
const shippingContainer: ParametricBuilder = {
  id: 'shipping-container',
  nameKey: 'shippingContainer',
  category: 'storage',
  tags: ['container', 'iso', 'shipping', 'yard', 'intermodal'],
  params: {
    size: {kind: 'enum', labelKey: 'size', default: '20ft', options: SIZES},
    doorOpen: {
      kind: 'number',
      labelKey: 'doorOpen',
      default: 0,
      min: 0,
      max: 1,
      step: 0.01,
    },
    stack: {kind: 'integer', labelKey: 'stack', default: 1, min: 1, max: 4},
  },
  build(params: ParamValues) {
    const size = pick(params.size, SIZES, '20ft');
    const doorOpen = Math.min(1, Math.max(0, num(params.doorOpen, 0)));
    const stack = Math.min(4, int(params.stack, 1));

    // ISO 668 실치수(외경). 폭·높이는 규격이 같고 길이만 다르다.
    const length = size === '40ft' ? 12.192 : 6.058;
    const width = 2.438;
    const height = 2.591;
    const hx = length / 2;
    const hz = width / 2;

    // 코너 캐스팅(ISO 1161) 178 × 118 × 162 mm.
    const castX = 0.178;
    const castY = 0.118;
    const castZ = 0.162;
    // 캐스팅 바깥면을 외경에서 이만큼 들이고, 그 자리를 구멍 표시가 채운다 — 구멍이 면에서 떠 보이면서도 경계
    // 상자는 정확히 ISO 외경이 된다(야드 배치는 이 치수로 칸을 센다).
    const inset = 0.0015;
    const post = 0.15;
    const bottomRail = 0.16;
    const topRail = 0.1;
    const wallZ = hz - 0.04;
    const ribDepth = 0.036;
    // 문짝은 뒤 모서리 기둥 바깥에 걸려 폭을 거의 다 덮는다. 힌지가 측면 가까이 있어야 열린 문이 실물만큼
    // 옆으로 뻗는다.
    const hinge = hz - 0.05;
    const leafW = hinge;
    const swing = doorOpen * (Math.PI * 0.62);
    const mesh = new MeshBuilder();

    /** 문짝에 붙은 점. u 는 힌지에서 문 가운데로, v 는 문짝 중심면에서 바깥(−X)으로 잰다. */
    const leafX = -hx + 0.06;
    const onLeaf = (
      sz: number,
      u: number,
      v: number,
      y: number
    ): [number, number, number] => [
      leafX - Math.sin(swing) * u - Math.cos(swing) * v,
      y,
      sz * hinge - sz * Math.cos(swing) * u + sz * Math.sin(swing) * v,
    ];

    for (let level = 0; level < stack; level++) {
      const y0 = level * height;
      const midY = y0 + height / 2;

      // 코너 캐스팅 여덟 개. 컨테이너가 서로 물리는 자리이자, 적층했을 때 단 사이가 붙어 보이지 않게 하는 유일한
      // 단서다. 옆 · 끝면의 타원 구멍이 트위스트 록이 들어가는 자리로 읽힌다.
      for (const sx of [1, -1]) {
        for (const sz of [1, -1]) {
          for (const y of [y0 + castY / 2, y0 + height - castY / 2]) {
            mesh.material('steel');
            mesh.box(castX - inset, castY, castZ - inset, {
              at: [
                sx * (hx - castX / 2 - inset / 2),
                y,
                sz * (hz - castZ / 2 - inset / 2),
              ],
            });
            mesh.material('rubber');
            mesh.box(0.1, 0.05, inset * 2, {
              at: [sx * (hx - castX / 2), y, sz * (hz - inset)],
            });
            mesh.box(inset * 2, 0.05, 0.075, {
              at: [sx * (hx - inset), y, sz * (hz - castZ / 2)],
            });
          }
        }
      }

      mesh.material('accent');
      // 모서리 기둥 — 캐스팅보다 조금 들여 캐스팅이 도드라지게 한다. 문 쪽 기둥은 문짝 뒤로 물러선다.
      for (const sx of [1, -1]) {
        const x = sx > 0 ? hx - post / 2 - 0.004 : -hx + 0.09 + post / 2;
        for (const sz of [1, -1]) {
          mesh.box(post, height - castY * 2, post, {
            at: [x, midY, sz * (hz - post / 2 - 0.004)],
          });
        }
      }
      // 아래 · 위 측면 레일.
      const railL = length - castX * 2;
      for (const sz of [1, -1]) {
        mesh.box(railL, bottomRail, 0.06, {
          at: [0, y0 + bottomRail / 2, sz * (hz - 0.033)],
        });
        mesh.box(railL, topRail, 0.06, {
          at: [0, y0 + height - topRail / 2, sz * (hz - 0.033)],
        });
      }
      // 몸통 — 측벽 골판 사이로 속이 비쳐 보이지 않게 채운다. 바깥면이 측벽 평면이다.
      const coreX0 = -hx + 0.1;
      const coreX1 = hx - 0.05;
      mesh.box(coreX1 - coreX0, height - bottomRail - 0.03, wallZ * 2, {
        at: [
          (coreX0 + coreX1) / 2,
          y0 + bottomRail + (height - bottomRail - 0.03) / 2,
          0,
        ],
      });
      // 지붕판과 가로 보강 주름. 위에서 내려다보는 야드 뷰에서 지붕이 민판으로 보이지 않게 한다.
      mesh.box(railL + 0.02, 0.02, width - 0.12, {at: [0, y0 + height - 0.02, 0]});
      const bows = Math.max(3, Math.round(length / 1.2));
      for (let i = 0; i < bows; i++) {
        const x = -hx + castX + ((length - castX * 2) * (i + 0.5)) / bows;
        mesh.box(0.06, 0.012, width - 0.16, {at: [x, y0 + height - 0.006 - 0.004, 0]});
      }

      // 골판 측벽 — 사다리꼴 리브를 압출해 붙인다. 민짜 상자로 두면 어떤 크기로 놓아도 단순한 박스라 컨테이너로
      // 읽히지 않는다. 리브 하나가 상자 하나와 정점 수가 같다.
      const ribH = height - bottomRail - topRail;
      const ribY = y0 + bottomRail + ribH / 2;
      const ribs = Math.max(6, Math.round(railL / 0.28));
      const pitch = railL / ribs;
      const ribProfile: [number, number][] = [
        [-pitch * 0.32, 0],
        [pitch * 0.32, 0],
        [pitch * 0.2, ribDepth],
        [-pitch * 0.2, ribDepth],
      ];
      for (let i = 0; i < ribs; i++) {
        const x = -hx + castX + pitch * (i + 0.5);
        for (const sz of [1, -1]) {
          mesh.extrude(ribProfile, ribH, {
            at: [x, ribY, sz * wallZ],
            rotation: {x: (sz * Math.PI) / 2},
          });
        }
      }
      // 앞벽(+X)도 세로 골판이다. 위아래는 헤더 · 실이 막는다.
      const endSpan = width - post * 2;
      const endRibs = Math.max(4, Math.round(endSpan / 0.28));
      const endPitch = endSpan / endRibs;
      for (let i = 0; i < endRibs; i++) {
        const z = -endSpan / 2 + endPitch * (i + 0.5);
        mesh.extrude(
          [
            [-endPitch * 0.32, 0],
            [endPitch * 0.32, 0],
            [endPitch * 0.2, ribDepth],
            [-endPitch * 0.2, ribDepth],
          ],
          ribH,
          {at: [coreX1, ribY, z], rotation: {y: Math.PI / 2, x: Math.PI / 2}}
        );
      }
      // 앞 · 뒤 헤더와 실.
      for (const [x, d] of [
        [hx - 0.05, 0.09],
        [-hx + 0.055, 0.1],
      ] as const) {
        mesh.box(d, bottomRail, endSpan, {at: [x, y0 + bottomRail / 2, 0]});
        mesh.box(d, 0.2, endSpan, {at: [x, y0 + height - 0.1, 0]});
      }

      // 문(−X). 두 짝이 바깥으로 열린다 — 롤업이 아니라 여닫이라, 열린 각도가 곧 통행 폭을 차지한다는 것이 배치
      // 검토의 요점이다. 문짝 · 가로 주름 · 잠금봉 · 손잡이는 함께 돈다.
      const leafH = height - bottomRail - 0.2;
      const leafY = y0 + bottomRail + leafH / 2;
      for (const sz of [1, -1]) {
        const rotation = {y: sz * swing};
        mesh.material('accent');
        mesh.box(0.05, leafH, leafW, {at: onLeaf(sz, leafW / 2, 0, leafY), rotation});
        for (const t of [0.22, 0.5, 0.78]) {
          mesh.box(0.012, 0.09, leafW - 0.12, {
            at: onLeaf(sz, leafW / 2, 0.031, y0 + bottomRail + leafH * t),
            rotation,
          });
        }
        // 잠금봉 — 문짝을 세로로 가로지르는 봉 네 줄이 컨테이너 뒷모습의 특징이다. 위아래 끝은 헤더 · 실의 캠
        // 키퍼에 물린다.
        for (const t of [0.3, 0.72]) {
          const u = leafW * t;
          const [bx, , bz] = onLeaf(sz, u, 0.04, 0);
          mesh.cylinder(0.018, 0.018, leafH + 0.12, {
            at: [bx, leafY, bz],
            segments: 8,
            caps: false,
            material: 'metal',
          });
          mesh.box(0.02, 0.04, 0.26, {
            at: onLeaf(sz, u + 0.13, 0.048, y0 + 1.05),
            rotation,
            material: 'metal',
          });
          mesh.material('steel');
          for (const y of [y0 + bottomRail - 0.02, y0 + height - 0.2 + 0.02]) {
            mesh.box(0.05, 0.06, 0.07, {at: [-hx + 0.03, y, sz * (hinge - u)]});
          }
        }
        // 힌지 — 문짝 바깥 모서리에 넷.
        mesh.material('steel');
        for (const t of [0.1, 0.37, 0.63, 0.9]) {
          mesh.box(0.05, 0.07, 0.05, {
            at: [leafX - 0.02, y0 + bottomRail + leafH * t, sz * (hinge + 0.02)],
          });
        }
      }
    }

    return mesh.finish();
  },
};

export default shippingContainer;
