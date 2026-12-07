import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, int, num, pick} from '@/lib/twin/parametric/builders/shared';

/**
 * 도로 구간 — 아스팔트 포장, 차선·주차선, 연석·측구·빗물받이.
 *
 * 공장 부지의 바깥은 트럭이 드나드는 길이다. 바닥 텍스처만으로는 "여기가 통행로다"
 * 를 말할 수 없어(무늬는 부지 전체에 균일하게 깔린다) 길은 놓는 물건이어야 한다.
 *
 * 두께 20 mm 의 얇은 판이다. 바닥(`ground-plane`)이 y = −0.01 에 깔리므로 그 위에
 * 올려 z-fight 를 피한다. 포장 위의 칠·측구·빗물받이도 같은 이유로 층마다 몇 mm 씩
 * 띄워 쌓는다 — 먼 거리에서 보는 40 m 짜리 판이라 1 mm 차이는 깊이 정밀도에 묻힌다.
 */
export const ROAD_SEGMENT_ID = 'road-segment';

export const ROAD_MARKINGS = ['center', 'parking', 'none'] as const;

const DECK = 0.02;
const LANE_W = 3.2;
const CURB_W = 0.25;
const CURB_H = 0.15;
/** 연석 윗모서리의 차도 쪽 모따기. 각진 상자 연석은 장난감 블록처럼 읽힌다. */
const CURB_CHAMFER = 0.05;
/** 연석 한 토막의 길이(m). 토막 사이 이음매가 연석을 연석으로 읽히게 한다. */
const CURB_PIECE = 8;
const CURB_JOINT = 0.012;
/** 연석 앞의 콘크리트 측구 폭과 두께. */
const GUTTER_W = 0.3;
const GUTTER_T = 0.004;
/** 빗물받이 간격(m). 실제 도로는 20~30 m 마다 둔다. */
const DRAIN_PITCH = 20;
const STRIPE_W = 0.12;
const PAINT_T = 0.003;
/** 중앙선 두 줄 사이 간격. */
const CENTER_GAP = 0.12;
/** 파선 한 칸과 사이 간격(m). */
const DASH = 3;
const DASH_GAP = 4;

const roadSegment: ParametricBuilder = {
  id: ROAD_SEGMENT_ID,
  nameKey: 'roadSegment',
  category: 'infrastructure',
  tags: ['road', 'asphalt', 'lane', 'parking', 'outdoor', 'yard'],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 40,
      min: 4,
      max: 200,
      step: 1,
      unit: 'm',
    },
    lanes: {kind: 'integer', labelKey: 'lanes', default: 2, min: 1, max: 4},
    markings: {
      kind: 'enum',
      labelKey: 'markings',
      default: 'center',
      options: ROAD_MARKINGS,
    },
    curb: {kind: 'boolean', labelKey: 'curb', default: true},
  },

  build(params: ParamValues) {
    const length = num(params.length, 40);
    const lanes = int(params.lanes, 2);
    const markings = pick(params.markings, ROAD_MARKINGS, 'center');
    const curb = bool(params.curb, true);

    const b = new MeshBuilder();
    // 길은 로컬 +Z 로 뻗는다 — 다른 빌더의 진행 방향(+X)과 다르지만, 도로는 놓고
    // 돌려 쓰는 물건이라 어느 쪽이든 같다. 폭이 X 여야 차선 계산이 읽힌다.
    const width = lanes * LANE_W;
    const hw = width / 2;
    const hl = length / 2;

    b.material('rubber').box(width, DECK, length, {at: [0, DECK / 2, 0]});

    // 연석이 있으면 그 앞에 측구가 깔리고, 칠은 측구 안쪽에서 시작한다.
    const margin = curb ? GUTTER_W : 0;
    const paintY = DECK + 0.001 + PAINT_T / 2;

    if (markings === 'center') {
      b.material('paint');
      // 가장자리 실선 둘. 측구에서 한 뼘 띄운다.
      const edge = hw - margin - 0.1 - STRIPE_W / 2;
      for (const x of [-edge, edge]) {
        b.box(STRIPE_W, PAINT_T, length, {at: [x, paintY, 0]});
      }
      // 차선 경계. 차로가 짝수면 한가운데는 양방향을 가르는 노랑 겹실선이고, 나머지는
      // 같은 방향 차로를 가르는 흰 파선이다. 차로가 하나면 나눌 것이 없다.
      const dashes = Math.max(0, Math.floor((length + DASH_GAP) / (DASH + DASH_GAP)));
      const run = dashes * DASH + (dashes - 1) * DASH_GAP;
      for (let lane = 1; lane < lanes; lane += 1) {
        const x = -hw + LANE_W * lane;
        if (lane * 2 === lanes) {
          continue;
        }
        for (let i = 0; i < dashes; i += 1) {
          const z = -run / 2 + (DASH + DASH_GAP) * i + DASH / 2;
          b.box(STRIPE_W, PAINT_T, DASH, {at: [x, paintY, z]});
        }
      }
      if (lanes % 2 === 0) {
        b.material('warning');
        for (const sx of [-1, 1]) {
          b.box(STRIPE_W, PAINT_T, length, {
            at: [sx * (CENTER_GAP + STRIPE_W) * 0.5, paintY, 0],
          });
        }
      }
    } else if (markings === 'parking') {
      b.material('paint');
      // 주차 구획 — 2.5 m 마다 가로선, 양쪽 끝을 세로선이 묶어 칸이 닫힌다.
      const inner = width - margin * 2 - 0.2;
      const bays = Math.max(1, Math.floor(length / 2.5));
      for (let i = 0; i <= bays; i += 1) {
        const z = -hl + STRIPE_W / 2 + ((length - STRIPE_W) / bays) * i;
        b.box(inner, PAINT_T, STRIPE_W, {at: [0, paintY, z]});
      }
      for (const sx of [-1, 1]) {
        b.box(STRIPE_W, PAINT_T, length, {
          at: [sx * (inner / 2 - STRIPE_W / 2), paintY + 0.0005, 0],
        });
      }
    }

    if (curb) {
      // 측구 — 연석 앞의 콘크리트 띠. 빗물이 모이는 자리라 빗물받이가 여기 앉는다.
      b.material('concrete');
      const gutterY = DECK + GUTTER_T / 2;
      for (const sx of [-1, 1]) {
        b.box(GUTTER_W, GUTTER_T, length, {at: [sx * (hw - GUTTER_W / 2), gutterY, 0]});
      }

      // 연석 — 차도 쪽 윗모서리를 모따기한 단면을 토막으로 끊어 늘어놓는다. 단면은
      // 차도 쪽 면이 로컬 x = 0 이고, 왼쪽 연석은 Y 축으로 반 바퀴 돌려 거울로 쓴다.
      const profile: [number, number][] = [
        [0, 0],
        [CURB_W, 0],
        [CURB_W, CURB_H],
        [CURB_CHAMFER, CURB_H],
        [0, CURB_H - CURB_CHAMFER],
      ];
      const pieces = Math.max(1, Math.round(length / CURB_PIECE));
      const piece = length / pieces;
      for (const sx of [-1, 1]) {
        for (let i = 0; i < pieces; i += 1) {
          const z = -hl + piece * (i + 0.5);
          // 끝 토막은 구간 끝까지 채운다 — 구간을 이어 붙였을 때 이음매가 두 배로
          // 벌어지지 않게.
          const trimStart = i === 0 ? 0 : CURB_JOINT / 2;
          const trimEnd = i === pieces - 1 ? 0 : CURB_JOINT / 2;
          b.extrude(profile, piece - trimStart - trimEnd, {
            at: [sx * hw, 0, z + (trimStart - trimEnd) / 2],
            rotation: sx < 0 ? {y: Math.PI} : undefined,
          });
        }
      }

      // 빗물받이 — 측구 위의 강재 틀과 검은 틈 둘. 재질 그룹이 쪼개지지 않게 틀을
      // 먼저 다 깔고 틈을 얹는다.
      const drains = Math.max(1, Math.round(length / DRAIN_PITCH));
      const grateY = DECK + GUTTER_T;
      const spots: [number, number][] = [];
      for (const sx of [-1, 1]) {
        for (let i = 0; i < drains; i += 1) {
          spots.push([sx * (hw - GUTTER_W / 2), -hl + (length * (i + 0.5)) / drains]);
        }
      }
      b.material('steel');
      for (const [x, z] of spots) {
        b.box(0.26, 0.006, 0.8, {at: [x, grateY + 0.003, z]});
      }
      b.material('rubber');
      for (const [x, z] of spots) {
        for (const dx of [-0.055, 0.055]) {
          b.box(0.06, 0.002, 0.66, {at: [x + dx, grateY + 0.007, z]});
        }
      }
    }

    return b.finish();
  },
};

export default roadSegment;
