import {describe, expect, it} from 'vitest';

import {defaultParams, resolveParams} from '@/lib/twin/parametric';
import {meshBounds} from '@/lib/twin/parametric/mesh';
import type {MeshData, ParamValues} from '@/lib/twin/parametric/types';

import floorSlab from '@/lib/twin/parametric/builders/floor-slab';
import interiorWall from '@/lib/twin/parametric/builders/interior-wall';

function build(params: ParamValues): MeshData {
  return interiorWall.build(resolveParams(interiorWall, params));
}

/**
 * (x, y) 를 벽면이 덮고 있는가.
 *
 * 정점 위치로는 알 수 없다 — 벽 한 장은 상자 하나라 정점이 모서리에만 있고,
 * 가운데를 물으면 늘 "없다" 가 된다. 그래서 **앞뒤를 보는 면**(법선이 ±Z)의
 * 삼각형만 골라 그 안에 점이 들어가는지 본다. 그것이 곧 "여기 벽이 있다" 다.
 */
function coveredByWall(mesh: MeshData, x: number, y: number): boolean {
  const inside = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    cx: number,
    cy: number
  ): boolean => {
    const d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(d) < 1e-9) {
      return false;
    }
    const u = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / d;
    const v = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / d;
    return u >= 0 && v >= 0 && u + v <= 1;
  };

  for (let i = 0; i < mesh.positions.length; i += 9) {
    // 앞뒤 면만 본다. 옆·위아래 면은 이 점을 스치기만 한다.
    if (Math.abs(mesh.normals[i + 2]) < 0.9) {
      continue;
    }
    if (
      inside(
        mesh.positions[i],
        mesh.positions[i + 1],
        mesh.positions[i + 3],
        mesh.positions[i + 4],
        mesh.positions[i + 6],
        mesh.positions[i + 7]
      )
    ) {
      return true;
    }
  }
  return false;
}

function materials(mesh: MeshData): Set<string> {
  return new Set(mesh.groups.map(group => group.material));
}

describe('interior-wall', () => {
  const base = {length: 6, height: 3, thickness: 0.15};

  it('개구부가 없으면 벽 한 장이다', () => {
    const mesh = build({...base, opening: 'none'});
    const bounds = meshBounds(mesh);

    expect(bounds.w).toBeCloseTo(6, 1);
    expect(bounds.h).toBeCloseTo(3, 1);
    expect(bounds.d).toBeCloseTo(0.17, 1); // 걸레받이가 벽면보다 조금 나온다
  });

  // 문 자리 한가운데의 무릎 높이에 벽이 남아 있으면 사람이 지나갈 수 없는 문이다.
  // (문짝은 별도 파트라 통로 판정에서 빼기 위해 'passage' 로도 확인한다.)
  it('문·통로는 바닥부터 뚫린다', () => {
    const solid = build({...base, opening: 'none'});
    expect(coveredByWall(solid, 0, 0.7)).toBe(true);

    const passage = build({
      ...base,
      opening: 'passage',
      openingOffset: 3,
      openingWidth: 1,
      openingHeight: 2.1,
    });

    // 개구부 중앙(로컬 x = 0)은 뚫려 있고, 그 바깥은 여전히 벽이다.
    expect(coveredByWall(passage, 0, 0.7)).toBe(false);
    expect(coveredByWall(passage, -2, 0.7)).toBe(true);
    expect(coveredByWall(passage, 2, 0.7)).toBe(true);
    // 인방 위는 다시 벽이다 — 개구부가 천장까지 올라가면 벽이 두 동강 난다.
    expect(coveredByWall(passage, 0, 2.6)).toBe(true);
  });

  // 창은 창대 아래로 벽이 이어져야 한다. 뚫리면 바닥까지 트인 창이 된다.
  it('창은 창대 아래가 막혀 있다', () => {
    const mesh = build({
      ...base,
      opening: 'window',
      openingOffset: 3,
      openingWidth: 1.6,
      openingHeight: 1.2,
      sillHeight: 0.9,
    });

    expect(materials(mesh).has('glass')).toBe(true);
    // 창 폭 안쪽이라도 창대 아래에는 벽이 있다. 뚫리면 바닥까지 트인 창이 된다.
    expect(coveredByWall(mesh, 0, 0.5)).toBe(true);
    // 인방 위도 벽이다.
    expect(coveredByWall(mesh, 0, 2.6)).toBe(true);
  });

  // 사용자가 슬라이더를 끝까지 밀어도 벽이 성립해야 한다. 개구부가 밖으로
  // 나가면 옆 조각의 폭이 음수가 되고 상자가 뒤집혀 안쪽이 보인다.
  it('개구부를 벽 밖으로 밀어도 발자국이 변하지 않는다', () => {
    const inside = meshBounds(
      build({...base, opening: 'door', openingOffset: 3, openingWidth: 1})
    );

    for (const offset of [-40, 0, 60]) {
      const bounds = meshBounds(
        build({...base, opening: 'door', openingOffset: offset, openingWidth: 1})
      );
      expect(bounds.w).toBeCloseTo(inside.w, 1);
      expect(bounds.h).toBeCloseTo(inside.h, 1);
    }
  });

  it('개구부가 벽보다 커도 벽 안에 갇힌다', () => {
    const mesh = build({
      ...base,
      length: 1,
      opening: 'door',
      openingWidth: 6,
      openingHeight: 9,
    });
    const bounds = meshBounds(mesh);

    expect(bounds.w).toBeLessThanOrEqual(1.2);
    expect(bounds.h).toBeLessThanOrEqual(3.2);
    expect(mesh.positions.length).toBeGreaterThan(0);
  });

  it('마감 3종이 서로 다른 메시를 낸다', () => {
    const counts = ['painted', 'glass', 'panel'].map(
      finish => build({...base, finish}).positions.length
    );

    expect(new Set(counts).size).toBe(3);
  });

  // 벽 하나가 정점 예산의 큰 몫을 차지하면 방 하나(벽 네 장)로 씬이 무거워진다.
  it('가장 무거운 조합에서도 정점 4천 미만이다', () => {
    const mesh = build({
      length: 60,
      height: 12,
      thickness: 0.6,
      opening: 'window',
      openingWidth: 6,
      openingHeight: 6,
      sillHeight: 3,
      finish: 'panel',
    });

    expect(mesh.positions.length / 3).toBeLessThan(4000);
  });

  it('기본값으로 바닥 위에 선다', () => {
    const bounds = meshBounds(interiorWall.build(defaultParams(interiorWall)));

    expect(bounds.min[1]).toBeGreaterThan(-0.05);
  });
});

describe('floor-slab', () => {
  it('치수를 그대로 낸다', () => {
    const mesh = floorSlab.build(
      resolveParams(floorSlab, {length: 20, width: 12, thickness: 0.1})
    );
    const bounds = meshBounds(mesh);

    expect(bounds.w).toBeCloseTo(20, 1);
    expect(bounds.d).toBeCloseTo(12, 1);
    expect(bounds.h).toBeCloseTo(0.1, 2);
  });

  it('마감 4종이 서로 다른 재질을 쓴다', () => {
    const used = ['concrete', 'epoxy', 'tile', 'wood'].map(finish =>
      [...materials(floorSlab.build(resolveParams(floorSlab, {finish})))]
        .sort()
        .join(',')
    );

    expect(new Set(used).size).toBe(4);
  });

  // 1 m 격자를 그대로 그리면 200 m 슬래브에서 상자가 400 개가 된다.
  it('줄눈이 상한 안에서 그려진다', () => {
    const mesh = floorSlab.build(
      resolveParams(floorSlab, {length: 200, width: 200, gridLines: true})
    );

    expect(mesh.positions.length / 3).toBeLessThan(3000);
  });

  it('줄눈을 끄면 슬래브만 남는다', () => {
    const plain = floorSlab.build(resolveParams(floorSlab, {gridLines: false}));
    const seams = floorSlab.build(resolveParams(floorSlab, {gridLines: true}));

    expect(plain.positions.length).toBeLessThan(seams.positions.length);
    expect(plain.positions.length / 3).toBe(36); // 상자 하나 = 12 삼각형
  });
});
