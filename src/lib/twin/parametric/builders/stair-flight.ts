import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

import {bool, int, num} from '@/lib/twin/parametric/builders/shared';

/** 산업용 계단의 표준 디딤 깊이. run 을 이 값으로 역산해야 경사가 30~40도에 든다. */
const TREAD_DEPTH = 0.25;
/** 디딤판 앞코가 아랫단 위로 내미는 길이. 옆에서 볼 때 단이 겹쳐 보이게 한다. */
const NOSING = 0.02;

/**
 * 직선 계단 한 세트 — 채널 옆판(스트링거) + 그레이팅 디딤판 + 양측 난간.
 *
 * 경사각을 파라미터로 두지 않고 단 수 × 표준 디딤 깊이로 run 을 만든다. 경사와
 * 단 수를 따로 받으면 사람이 오르내릴 수 없는 조합이 만들어지는데, 그런 계단은
 * 레이아웃 검토라는 이 에셋의 유일한 용도를 못 채운다.
 *
 * 오르는 쪽이 +X 다(낮은 끝이 −X). 난간은 둥근 강관(손스침 · 중간대 · 기둥)이고 노랑으로 칠한다 — 회색
 * 구조 속에서 손 닿는 곳이 먼저 읽혀야 한다.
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
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    const x0 = -run / 2;
    const x1 = run / 2;
    const webT = 0.014;
    const flangeW = 0.06;
    const flangeT = 0.012;
    const webZ = width / 2 + webT / 2;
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
    // 채널의 위 · 아래 플랜지는 웨브 바깥으로 꺾인다. 판 한 장이 아니라 형강으로 읽히게 하는 선이다. 끝점을 판
    // 두께만큼 안으로 당겨 바닥 아래로 내려가지 않게 한다.
    const along = (x: number, y: number, d: number): [number, number] => [
      x + cos * d,
      y + sin * d,
    ];
    const flangeLine = (
      from: [number, number],
      to: [number, number],
      inward: number,
      z: number
    ): [Vec3, Vec3] => {
      const [nx, ny] = [-sin * inward, cos * inward];
      return [
        [from[0] + nx, from[1] + ny, z],
        [to[0] + nx, to[1] + ny, z],
      ];
    };
    mesh.material('frame');
    for (const side of [1, -1]) {
      mesh.extrude(profile, webT, {at: [0, 0, side * webZ]});
      const z = side * (width / 2 + flangeW / 2);
      const pad = flangeT / Math.max(sin, 0.05);
      const top = flangeLine(along(x0, 0, pad), [x1, rise], -flangeT / 2, z);
      const bottom = flangeLine(
        along(x0 + toe, 0, pad),
        [x1, rise - beam],
        flangeT / 2,
        z
      );
      for (const [a, b] of [top, bottom]) {
        mesh.beam(a, b, flangeW, {depth: flangeT});
      }
    }

    // 디딤판 — 어두운 그레이팅 판 위에 밝은 지지봉 세 줄. 판 한 장으로 두면 경사로와 구분되지 않고, 봉을 다
    // 그리면 단마다 상자가 수십 개가 된다.
    for (let i = 1; i <= steps; i++) {
      const back = x0 + i * TREAD_DEPTH;
      const front = back - TREAD_DEPTH - NOSING;
      const top = i * stepRise;
      const cx = (front + back) / 2;
      const depth = back - front;
      mesh.box(depth - 0.04, treadThickness, width, {
        at: [cx + 0.02, top - treadThickness / 2, 0],
        material: 'steel',
      });
      for (const t of [0.4, 0.65, 0.9]) {
        mesh.box(0.018, treadThickness * 0.5, width, {
          at: [front + depth * t, top - treadThickness * 0.25 + 0.002, 0],
          material: 'metal',
        });
      }
      // 노란 논슬립 노징 — 앞코. 이 띠 하나로 멀리서도 계단으로 읽힌다.
      mesh.box(0.04, treadThickness + 0.004, width, {
        at: [front + 0.02, top - treadThickness / 2 + 0.002, 0],
        material: 'warning',
      });
    }

    // 상단 지지 기둥과 가새. 실제로는 플랫폼에 물리지만, 단독 배치에서 끝이 허공에 뜨면
    // 배치 검토 중에 높이를 잘못 읽는다.
    const propHeight = Math.max(0.2, rise - beam);
    const propX = x1 - 0.06;
    mesh.material('frame');
    for (const side of [1, -1]) {
      mesh.box(0.08, propHeight, 0.08, {at: [propX, propHeight / 2, side * stringerZ]});
    }
    if (propHeight > 0.9) {
      // 두 기둥을 잇는 X 가새 — 옆에서 밀어도 버티는 구조로 읽힌다.
      const [lo, hi] = [0.25, propHeight - 0.15];
      const zIn = stringerZ - 0.05;
      mesh.material('steel');
      mesh.beam([propX, lo, zIn], [propX, hi, -zIn], 0.035, {depth: 0.012});
      mesh.beam([propX, lo, -zIn], [propX, hi, zIn], 0.035, {depth: 0.012});
      mesh.box(0.04, 0.04, zIn * 2, {at: [propX, lo, 0]});
    }

    // 앵커 플레이트와 볼트.
    mesh.material('steel');
    for (const side of [1, -1]) {
      const z = side * stringerZ;
      for (const x of [x0 + 0.09, propX]) {
        mesh.box(0.18, 0.02, 0.14, {at: [x, 0.01, z]});
      }
    }
    mesh.material('metal');
    for (const side of [1, -1]) {
      for (const dx of [-0.05, 0.05]) {
        mesh.cylinder(0.012, 0.012, 0.02, {
          at: [x0 + 0.09 + dx, 0.03, side * (stringerZ + 0.045)],
          segments: 6,
        });
      }
    }

    if (handrail) {
      // 손스침 높이는 노징 선에서 잰다. 둥근 관이라 각재보다 손에 잡히는 물건으로 읽힌다.
      const railHeight = 1.05;
      const tube = 0.022;
      const posts = Math.max(2, Math.min(9, Math.round(run / 1.2) + 1));
      const railZ = stringerZ - 0.005;
      mesh.material('warning');
      for (const side of [1, -1]) {
        const z = side * railZ;
        for (let i = 0; i < posts; i++) {
          // 첫 · 끝 기둥은 계단 끝단 안쪽에 세운다. 끝에 정확히 두면 관 반지름만큼 발자국 밖으로 나간다.
          const x = x0 + tube + ((run - tube * 2) * i) / (posts - 1);
          const base = Math.max(0, (x - x0) * slope);
          mesh.cylinder(tube * 0.9, tube * 0.9, railHeight - tube, {
            at: [x, base + (railHeight - tube) / 2, z],
            segments: 8,
          });
        }
        // 손스침 · 중간대는 노징 선과 같은 각으로 눕힌다. 수평으로 두면 계단이 아니라 난간 옆에 놓인 사다리처럼
        // 보인다.
        for (const h of [railHeight - tube, (railHeight - tube) * 0.5]) {
          mesh.cylinderBetween(
            [x0 + tube, tube * slope + h, z],
            [x1 - tube, rise - tube * slope + h, z],
            h === railHeight - tube ? tube : tube * 0.75,
            {segments: 8}
          );
        }
      }
    }

    return mesh.finish();
  },
};

export default stairFlight;
