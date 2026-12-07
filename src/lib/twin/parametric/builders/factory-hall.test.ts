import {describe, expect, it} from 'vitest';

import {defaultParams} from '@/lib/twin/parametric';
import factoryHall from '@/lib/twin/parametric/builders/factory-hall';
import {materialOrder} from '@/lib/twin/parametric/geometry';
import {meshBounds} from '@/lib/twin/parametric/mesh';

function build(params: Record<string, number | string | boolean> = {}) {
  return factoryHall.build({...defaultParams(factoryHall), ...params});
}

function vertexCount(mesh: {positions: Float32Array}): number {
  return mesh.positions.length / 3;
}

describe('factory-hall', () => {
  it('파라미터가 실제 치수를 정한다', () => {
    const bounds = meshBounds(build({width: 40, depth: 60, eaveHeight: 10}));

    expect(bounds.w).toBeCloseTo(40, 0);
    expect(bounds.d).toBeCloseTo(60, 0);
    // 박공 마루가 처마 위로 솟는다(1/8 물매).
    expect(bounds.h).toBeGreaterThan(10);
  });

  it('평지붕은 처마 높이에서 끝난다', () => {
    const gable = meshBounds(build({roof: 'gable', eaveHeight: 8}));
    const flat = meshBounds(build({roof: 'flat', eaveHeight: 8}));

    expect(flat.h).toBeLessThan(gable.h);
    expect(flat.h).toBeCloseTo(8, 0);
  });

  // 트러스가 베이마다 서지 않으면 지붕이 허공에 뜬 판으로 읽힌다.
  it('베이를 늘리면 정점이 는다', () => {
    expect(vertexCount(build({bays: 12}))).toBeGreaterThan(
      vertexCount(build({bays: 3}))
    );
  });

  it('한 면을 트면 그쪽 벽이 사라진다', () => {
    const closed = vertexCount(build({openSide: 'none'}));
    const front = vertexCount(build({openSide: 'front'}));
    const all = vertexCount(build({openSide: 'all'}));

    expect(front).toBeLessThan(closed);
    expect(all).toBeLessThan(front);
  });

  // 지붕이 태양을 가리면 안이 검어진다. 실광원 대신 반구광 보정이 그 자리를 메운다.
  it('등기구 수에 비례해 실내 보정을 낸다', () => {
    expect(build({lights: 0}).environment?.interior?.ambient).toBe(0);
    expect(build({lights: 10}).environment?.interior?.ambient).toBeCloseTo(0.4);
    expect(build({lights: 20}).environment?.interior?.ambient).toBeCloseTo(0.8);
  });

  it('등기구가 있으면 lamp 재질을 쓴다', () => {
    expect(materialOrder(build({lights: 0}))).not.toContain('lamp');
    expect(materialOrder(build({lights: 8}))).toContain('lamp');
  });

  it('천창을 끄면 빛줄기도 없다', () => {
    expect(build({skylights: false}).environment?.interior?.shafts).toBeUndefined();
    expect(
      build({skylights: true, lightShafts: false}).environment?.interior?.shafts
    ).toBeUndefined();
    expect(
      build({skylights: true, lightShafts: true}).environment?.interior?.shafts?.length
    ).toBeGreaterThan(0);
  });

  it('지붕 종류마다 빛줄기 개수가 다르다', () => {
    const shafts = (roof: string) =>
      build({roof, skylights: true, lightShafts: true, bays: 4}).environment?.interior
        ?.shafts?.length ?? 0;

    expect(shafts('flat')).toBe(1);
    expect(shafts('gable')).toBe(2);
    // 톱니는 베이마다 한 장씩 유리면이 선다.
    expect(shafts('sawtooth')).toBe(4);
  });

  // 최대 파라미터(bays 20 · lights 40 · 톱니)에서도 카탈로그 예산 안이어야 한다.
  it('가장 무거운 조합에서도 정점 예산 안이다', () => {
    const heavy = build({
      width: 120,
      depth: 200,
      eaveHeight: 20,
      roof: 'sawtooth',
      bays: 20,
      skylights: true,
      lights: 40,
    });
    expect(vertexCount(heavy)).toBeLessThan(15000);
  });

  it('바닥 위에 선다', () => {
    for (const roof of ['gable', 'flat', 'sawtooth']) {
      expect(meshBounds(build({roof})).min[1]).toBeGreaterThan(-0.05);
    }
  });
});
