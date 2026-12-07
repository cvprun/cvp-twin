import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num, pick} from '@/lib/twin/parametric/builders/shared';

const FINISHES = ['concrete', 'epoxy', 'tile', 'wood'] as const;

/**
 * 마감 → 재질. 재질 키는 뷰어 팔레트라 마감마다 결이 가장 가까운 것을 고른다.
 *
 * 콘크리트가 `concrete` 가 아니라 `floor` 인 이유: 도면에서 세운 방은 모두 이 기본 마감으로 깔리는데, 밝은
 * `concrete` 를 깔면 같은 밝은 회색인 벽 · 외함과 바닥의 경계가 사라진다. 바닥은 설비보다 한 톤 어두워야 그 위의
 * 것이 읽힌다. 나무는 전용 키(`wood`)가 생겨 검은 고무 대신 그것을 쓴다.
 */
const FINISH_MATERIAL = {
  concrete: 'floor',
  epoxy: 'accent',
  tile: 'cloth',
  wood: 'wood',
} as const;

/**
 * 방 바닥 한 장.
 *
 * 셋과 헷갈리기 쉬워 자리를 분명히 해 둔다.
 * - `ground-plane`(environment) — 지평선까지 덮는 **지면**. 씬에 하나뿐이고 옮길 수 없다.
 * - `floor-zone`(infrastructure) — 바닥에 **칠한 구역선**. 슬래브가 아니라 도색이다.
 * - `floor-slab`(이것) — **방의 바닥판**. 벽으로 둘러싸인 실내가 지면과 다른 높이·마감을
 *   가지는 것이 정상이라, 도면에서 방 하나를 세울 때 벽과 함께 놓인다.
 *
 * 두께가 있는 이유는 실내가 지면보다 약간 높기 때문만은 아니다 — 두께 0 인 평면은
 * 지면과 같은 높이에서 서로를 이겨 얼룩(z-fighting)이 된다.
 */
const floorSlab: ParametricBuilder = {
  id: 'floor-slab',
  nameKey: 'floorSlab',
  category: 'infrastructure',
  tags: ['floor', 'slab', 'room', 'concrete', 'tile'],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 20,
      min: 1,
      max: 200,
      step: 0.1,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 12,
      min: 1,
      max: 200,
      step: 0.1,
      unit: 'm',
    },
    thickness: {
      kind: 'number',
      labelKey: 'thickness',
      default: 0.1,
      min: 0.02,
      max: 0.5,
      step: 0.01,
      unit: 'm',
    },
    finish: {kind: 'enum', labelKey: 'finish', default: 'concrete', options: FINISHES},
    gridLines: {kind: 'boolean', labelKey: 'gridLines', default: false},
  },
  build(params: ParamValues) {
    const length = num(params.length, 20);
    const width = num(params.width, 12);
    const thickness = num(params.thickness, 0.1);
    const finish = pick(params.finish, FINISHES, 'concrete');
    const gridLines = bool(params.gridLines, false);

    const mesh = new MeshBuilder();

    mesh.material(FINISH_MATERIAL[finish]);
    mesh.box(length, thickness, width, {at: [0, thickness / 2, 0]});

    // 줄눈. 1 m 격자를 그대로 그리면 200 m 슬래브에서 상자가 400 개가 되므로,
    // 줄 수를 먼저 묶고 간격을 다시 나눈다 — 상한을 지키면서 파라미터를 통째로
    // 무시하지도 않는다.
    if (gridLines) {
      mesh.material('frame');
      const y = thickness + 0.0015;
      const seam = 0.02;
      const alongX = Math.min(40, Math.max(1, Math.round(length)));
      const alongZ = Math.min(40, Math.max(1, Math.round(width)));
      for (let i = 1; i < alongX; i++) {
        mesh.box(seam, 0.003, width, {at: [-length / 2 + (length * i) / alongX, y, 0]});
      }
      for (let i = 1; i < alongZ; i++) {
        mesh.box(length, 0.003, seam, {at: [0, y, -width / 2 + (width * i) / alongZ]});
      }
    }

    return mesh.finish();
  },
};

export default floorSlab;
