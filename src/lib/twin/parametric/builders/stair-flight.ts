import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, int, num} from '@/lib/twin/parametric/builders/shared';

/** 산업용 계단의 표준 디딤 깊이. run 을 이 값으로 역산해야 경사가 30~40도에 든다. */
const TREAD_DEPTH = 0.25;

/**
 * 직선 계단 한 세트 — 옆판(스트링거) + 디딤판 + 양측 핸드레일.
 *
 * 경사각을 파라미터로 두지 않고 단 수 × 표준 디딤 깊이로 run 을 만든다. 경사와
 * 단 수를 따로 받으면 사람이 오르내릴 수 없는 조합이 만들어지는데, 그런 계단은
 * 레이아웃 검토라는 이 에셋의 유일한 용도를 못 채운다.
 */
const stairFlight: ParametricBuilder = {
  id: 'stair-flight',
  nameKey: 'stairFlight',
  category: 'infrastructure',
  tags: ['stair', 'access', 'platform', 'steps'],
  params: {
    rise: {
      kind: 'number',
      labelKey: 'rise',
      default: 2.5,
      min: 0.3,
      max: 6,
      step: 0.1,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 0.9,
      min: 0.5,
      max: 2.5,
      step: 0.05,
      unit: 'm',
    },
    steps: {kind: 'integer', labelKey: 'steps', default: 12, min: 3, max: 24},
    handrail: {kind: 'boolean', labelKey: 'handrail', default: true},
  },
  build(params: ParamValues) {
    const rise = num(params.rise, 2.5);
    const width = num(params.width, 0.9);
    const steps = Math.min(24, int(params.steps, 12));
    const handrail = bool(params.handrail, true);

    const mesh = new MeshBuilder();
    const run = steps * TREAD_DEPTH;
    const stepRise = rise / steps;
    const slope = rise / run;
    const angle = Math.atan2(rise, run);
    const x0 = -run / 2;
    const x1 = run / 2;
    const stringerZ = width / 2 + 0.03;
    const beam = Math.min(0.28, rise * 0.6);
    // 완경사(낮은 rise + 많은 단)에서는 단 높이가 판 두께보다 얇아진다. 두께를 고정하면
    // 첫 판이 바닥을 뚫고 내려가 y = 0 규약을 어긴다.
    const treadThickness = Math.min(0.04, stepRise * 0.6);

    // 옆판은 계단 모양으로 판 윤곽이 아니라 평행사변형이다 — 톱니 윤곽은 오목해서
    // extrude 가 못 다루고, 실제 강재 계단도 대개 통판 채널에 디딤판을 얹는다.
    // 밑동 컷은 완경사에서 계단 절반을 먹어 버리므로 상한을 둔다.
    const toe = Math.min(run * 0.5, beam / Math.max(slope, 0.02));
    const profile: [number, number][] = [
      [x0, 0],
      [x0 + toe, 0],
      [x1, rise - beam],
      [x1, rise],
    ];
    mesh.material('frame');
    for (const z of [stringerZ, -stringerZ]) {
      mesh.extrude(profile, 0.06, {at: [0, 0, z]});
    }

    // 디딤판. 앞코를 조금 내밀어야 옆에서 볼 때 단이 겹쳐 보인다.
    mesh.material('metal');
    for (let i = 1; i <= steps; i++) {
      const cx = x0 + (i - 0.5) * TREAD_DEPTH + 0.015;
      mesh.box(TREAD_DEPTH + 0.03, treadThickness, width, {
        at: [cx, i * stepRise - treadThickness / 2, 0],
      });
    }

    // 노란 논슬립 노징. 회색 판만 쌓아 두면 경사로와 구분이 안 되는데, 이 띠 하나로
    // 멀리서도 계단으로 읽힌다.
    mesh.material('warning');
    for (let i = 1; i <= steps; i++) {
      mesh.box(0.05, 0.012, width, {
        at: [x0 + i * TREAD_DEPTH + 0.005, i * stepRise + 0.006, 0],
      });
    }

    // 상단 지지 기둥. 실제로는 플랫폼에 물리지만, 단독 배치에서 끝이 허공에 뜨면
    // 배치 검토 중에 높이를 잘못 읽는다.
    mesh.material('frame');
    const propHeight = Math.max(0.2, rise - beam);
    for (const z of [stringerZ, -stringerZ]) {
      mesh.box(0.08, propHeight, 0.08, {at: [x1 - 0.06, propHeight / 2, z]});
    }

    // 앵커 플레이트.
    mesh.material('metal');
    for (const z of [stringerZ, -stringerZ]) {
      mesh.box(0.18, 0.02, 0.14, {at: [x0 + 0.09, 0.01, z]});
      mesh.box(0.18, 0.02, 0.14, {at: [x1 - 0.06, 0.01, z]});
    }

    if (handrail) {
      const railHeight = 1.05;
      const railLength = Math.hypot(run, rise);
      const posts = Math.max(2, Math.min(9, Math.round(run / 1.2) + 1));
      mesh.material('frame');
      for (const z of [stringerZ, -stringerZ]) {
        for (let i = 0; i < posts; i++) {
          const x = x0 + (run * i) / (posts - 1);
          mesh.box(0.05, railHeight, 0.05, {
            at: [x, (x - x0) * slope + railHeight / 2, z],
          });
        }
        // 상·중 레일은 코 선과 같은 각으로 눕힌다. 수평으로 두면 계단이 아니라
        // 난간 옆에 놓인 사다리처럼 보인다.
        for (const h of [railHeight, railHeight * 0.55]) {
          mesh.box(railLength, 0.05, 0.05, {
            at: [0, rise / 2 + h, z],
            rotation: {z: angle},
          });
        }
      }
    }

    return mesh.finish();
  },
};

export default stairFlight;
