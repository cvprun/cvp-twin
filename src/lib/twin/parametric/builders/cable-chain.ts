import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

/** 벤드를 이루는 마디 수. 더 늘려도 이 축척에서는 실루엣이 같다. */
const BEND_LINKS = 7;

/**
 * 케이블 베어(드래그 체인).
 *
 * 주행 방향은 +X, 고정단이 -X 끝이다. 하부 스트랜드가 벤드에서 되접혀 상부로
 * 돌아오고, 상부 끝이 이동단(캐리지)에 물린다.
 *
 * **벤드는 이동단의 절반 속도로 움직인다** — 체인 길이가 일정하므로
 * `(벤드−고정단) + (벤드−이동단) = 일정`, 즉 `bendX = (pMax + p) / 2` 다.
 * 이 식 하나가 이 설비의 전부고, 벤드를 이동단에 붙여 그리면 체인이 늘었다 줄었다
 * 하는 물건으로 보인다.
 */
const cableChain: ParametricBuilder = {
  id: 'cable-chain',
  nameKey: 'cableChain',
  category: 'infrastructure',
  tags: ['cable', 'chain', 'drag-chain', 'energy-chain', 'automation'],
  anim: [{name: 'carriage', kind: 'lift'}],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 4,
      min: 0.6,
      max: 20,
      step: 0.1,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 0.15,
      min: 0.04,
      max: 0.6,
      step: 0.01,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 0.09,
      min: 0.03,
      max: 0.3,
      step: 0.01,
      unit: 'm',
    },
    carriage: {
      kind: 'number',
      labelKey: 'carriage',
      default: 0.5,
      min: 0,
      max: 1,
      step: 0.01,
    },
    trough: {kind: 'boolean', labelKey: 'trough', default: true},
  },
  build(params: ParamValues) {
    const length = num(params.length, 4);
    const width = num(params.width, 0.15);
    const linkH = num(params.height, 0.09);
    const carriage = Math.min(1, Math.max(0, num(params.carriage, 0.5)));
    const trough = bool(params.trough, true);

    const mesh = new MeshBuilder();

    const floorT = trough ? 0.02 : 0;
    const lowerY = floorT + linkH / 2;
    // 두 스트랜드 사이 간격이 곧 벤드 지름이다. 마디 높이보다 넉넉해야 벤드에서
    // 마디끼리 파고들지 않는다.
    const gap = linkH + Math.max(0.03, linkH * 0.4);
    const upperY = lowerY + gap;
    const bendR = gap / 2;
    const bendY = (lowerY + upperY) / 2;

    const hx = length / 2;
    const fixedX = -hx + 0.08;
    // 이동단의 최대 위치에서 벤드 바깥면이 주행 구간을 넘지 않게 잡는다.
    const movingMax = hx - 0.08 - bendR;
    const movingX = fixedX + carriage * Math.max(0, movingMax - fixedX);
    const bendX = (movingMax + movingX) / 2;

    const lowerRun = Math.max(0, bendX - fixedX);
    const upperRun = Math.max(0, bendX - movingX);
    const pitch = Math.max(linkH * 1.15, (lowerRun + upperRun) / 70);

    // 스트랜드 — 마디를 pitch 간격으로 늘어놓는다. 사이의 틈이 체인으로 읽히게
    // 하는 유일한 단서라, 마디를 붙여 그리면 단순한 막대가 된다.
    mesh.material('frame');
    for (const [from, to, y] of [
      [fixedX, bendX, lowerY],
      [movingX, bendX, upperY],
    ] as const) {
      const run = to - from;
      const count = Math.floor(run / pitch);
      for (let i = 0; i < count; i++) {
        mesh.box(pitch * 0.78, linkH, width, {
          at: [from + (i + 0.5) * pitch, y, 0],
        });
      }
    }

    // 벤드 — 위(상부 스트랜드)에서 +X 를 돌아 아래(하부)로 내려온다.
    const arcPitch = ((Math.PI * bendR) / BEND_LINKS) * 1.2;
    for (let i = 0; i < BEND_LINKS; i++) {
      const a = ((i + 0.5) / BEND_LINKS) * Math.PI;
      mesh.box(arcPitch, linkH, width, {
        at: [bendX + Math.sin(a) * bendR, bendY + Math.cos(a) * bendR, 0],
        rotation: {z: -a},
      });
    }

    // 양 끝 브래킷. 고정단은 바닥에, 이동단은 캐리지 쪽으로 판이 선다.
    // 브래킷은 마디보다 높다. 중심을 마디에 맞추면 바닥(또는 트로프 밑)을 뚫으므로
    // 아랫면을 기준으로 앉힌다.
    mesh.material('metal');
    mesh.box(0.07, linkH * 1.7, width + 0.06, {
      at: [fixedX - 0.035, floorT + linkH * 0.85, 0],
    });
    mesh.box(0.07, linkH * 1.7, width + 0.06, {at: [movingX - 0.035, upperY, 0]});
    mesh.material('accent');
    mesh.box(0.1, 0.1, width + 0.06, {
      at: [movingX - 0.05, upperY + linkH * 0.85 + 0.05, 0],
    });

    if (trough) {
      mesh.material('metal');
      mesh.box(length, floorT, width + 0.3, {at: [0, floorT / 2, 0]});
      const wallH = upperY + linkH * 0.6;
      for (const z of [width / 2 + 0.13, -(width / 2 + 0.13)]) {
        mesh.box(length, wallH, 0.025, {at: [0, wallH / 2, z]});
      }
    }

    return mesh.finish();
  },
};

export default cableChain;
