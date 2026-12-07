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

    const cornerT = 0.16;
    const skin = 0.05;
    const mesh = new MeshBuilder();

    for (let level = 0; level < stack; level++) {
      const y0 = level * height;

      // 코너 캐스팅 여덟 개. 컨테이너가 서로 물리는 자리이자, 적층했을 때
      // 단 사이가 붙어 보이지 않게 하는 유일한 단서다.
      mesh.material('metal');
      for (const sx of [1, -1]) {
        for (const sz of [1, -1]) {
          for (const sy of [0, 1]) {
            mesh.box(cornerT * 1.6, cornerT, cornerT * 1.2, {
              at: [
                sx * (hx - cornerT * 0.8),
                y0 + (sy === 0 ? cornerT / 2 : height - cornerT / 2),
                sz * (hz - cornerT * 0.6),
              ],
            });
          }
        }
      }

      // 코러게이션 측벽 — 사다리꼴 단면을 Z 로 압출해 골을 만든다. 민짜 상자로
      // 두면 어떤 크기로 놓아도 단순한 박스라 컨테이너로 읽히지 않는다.
      const corrugation = 0.32;
      const count = Math.max(6, Math.round((length - cornerT * 2) / corrugation));
      const pitch = (length - cornerT * 2) / count;
      mesh.material('accent');
      for (let i = 0; i < count; i++) {
        const x = -hx + cornerT + pitch * (i + 0.5);
        const deep = i % 2 === 0;
        const d = deep ? skin : skin * 0.35;
        for (const sz of [1, -1]) {
          mesh.box(pitch * 0.96, height - cornerT * 2, d, {
            at: [x, y0 + height / 2, sz * (hz - d / 2)],
          });
        }
      }
      // 안쪽 몸통 — 골 사이로 비쳐 보이지 않게 채운다.
      mesh.box(length - cornerT * 2, height - cornerT * 2, width - skin * 2, {
        at: [0, y0 + height / 2, 0],
      });
      // 상·하 레일과 지붕.
      mesh.material('frame');
      for (const sz of [1, -1]) {
        for (const y of [y0 + cornerT / 2, y0 + height - cornerT / 2]) {
          mesh.box(length - cornerT * 2, cornerT, 0.1, {
            at: [0, y, sz * (hz - 0.05)],
          });
        }
      }
      mesh.material('accent');
      mesh.box(length - cornerT * 1.2, 0.06, width - 0.1, {
        at: [0, y0 + height - 0.03, 0],
      });

      // 앞판(+X)과 문(−X). 문은 두 짝이 바깥으로 열린다 — 롤업이 아니라
      // 여닫이라, 열린 각도가 곧 통행 폭을 차지한다는 것이 배치 검토의 요점이다.
      mesh.box(0.06, height - cornerT * 2, width - skin * 2, {
        at: [hx - 0.03, y0 + height / 2, 0],
      });
      const leafW = (width - skin * 2) / 2;
      const swing = doorOpen * (Math.PI * 0.62);
      mesh.material('frame');
      for (const sz of [1, -1]) {
        // 힌지는 바깥 모서리에 있고 문짝은 그 축을 돌아 나온다.
        const hingeZ = sz * (hz - skin);
        const cz = hingeZ - sz * Math.cos(swing) * (leafW / 2);
        // 문짝을 코너 캐스팅 안쪽으로 들여, 앞에 붙는 잠금 바까지 합쳐도 전장이
        // ISO 규격을 넘지 않는다 — 야드 배치는 이 치수로 칸을 세는 일이다.
        const cx = -hx + 0.045 - Math.sin(swing) * (leafW / 2);
        mesh.box(0.05, height - cornerT * 2, leafW, {
          at: [cx, y0 + height / 2, cz],
          rotation: {y: sz * swing},
        });
        // 잠금 바 — 문짝을 세로로 가로지르는 봉이 컨테이너 뒷모습의 특징이다.
        mesh.material('metal');
        for (const t of [0.28, 0.72]) {
          const bz = hingeZ - sz * Math.cos(swing) * (leafW * t);
          const bx = -hx + 0.045 - Math.sin(swing) * (leafW * t) - 0.023;
          mesh.cylinder(0.022, 0.022, height - cornerT * 2.4, {
            at: [bx, y0 + height / 2, bz],
            segments: 8,
          });
        }
        mesh.material('frame');
      }
    }

    return mesh.finish();
  },
};

export default shippingContainer;
