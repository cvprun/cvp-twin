import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, int, num, pick} from '@/lib/twin/parametric/builders/shared';

/**
 * 도로 구간 — 아스팔트 포장과 차선·주차선.
 *
 * 공장 부지의 바깥은 트럭이 드나드는 길이다. 바닥 텍스처만으로는 "여기가 통행로다"
 * 를 말할 수 없어(무늬는 부지 전체에 균일하게 깔린다) 길은 놓는 물건이어야 한다.
 *
 * 두께 20 mm 의 얇은 판이다. 바닥(`ground-plane`)이 y = −0.01 에 깔리므로 그 위에
 * 올려 z-fight 를 피한다.
 */
export const ROAD_SEGMENT_ID = 'road-segment';

export const ROAD_MARKINGS = ['center', 'parking', 'none'] as const;

const DECK = 0.02;
const LANE_W = 3.2;
const CURB_W = 0.25;
const CURB_H = 0.15;
const STRIPE_W = 0.12;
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

    b.material('rubber').box(width, DECK, length, {at: [0, DECK / 2, 0]});

    const paintY = DECK + 0.002;
    if (markings === 'center') {
      b.material('paint');
      // 가장자리 실선 둘.
      for (const x of [-hw + STRIPE_W, hw - STRIPE_W]) {
        b.box(STRIPE_W, 0.004, length, {at: [x, paintY, 0]});
      }
      // 차선 경계 파선. 차선이 하나면 나눌 것이 없다.
      const dashes = Math.max(0, Math.floor(length / (DASH + DASH_GAP)));
      for (let lane = 1; lane < lanes; lane += 1) {
        const x = -hw + LANE_W * lane;
        for (let i = 0; i < dashes; i += 1) {
          const z = -length / 2 + (DASH + DASH_GAP) * i + DASH / 2;
          b.box(STRIPE_W, 0.004, DASH, {at: [x, paintY, z]});
        }
      }
    } else if (markings === 'parking') {
      b.material('paint');
      // 주차 구획 — 5 m 마다 가로선.
      const bays = Math.max(1, Math.floor(length / 2.5));
      for (let i = 0; i <= bays; i += 1) {
        const z = -length / 2 + (length / bays) * i;
        b.box(width, 0.004, STRIPE_W, {at: [0, paintY, z]});
      }
    }

    if (curb) {
      b.material('frame');
      for (const x of [-hw - CURB_W / 2, hw + CURB_W / 2]) {
        b.box(CURB_W, CURB_H, length, {at: [x, CURB_H / 2, 0]});
      }
    }

    return b.finish();
  },
};

export default roadSegment;
