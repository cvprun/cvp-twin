import {describe, expect, it} from 'vitest';

import {defaultParams} from '@/lib/twin/parametric';
import groundPlane from '@/lib/twin/parametric/builders/ground-plane';
import {materialOrder} from '@/lib/twin/parametric/geometry';
import {meshBounds} from '@/lib/twin/parametric/mesh';

function build(params: Record<string, number | string | boolean> = {}) {
  return groundPlane.build({...defaultParams(groundPlane), ...params});
}

describe('ground-plane', () => {
  it('환경 명세를 파라미터 그대로 싣는다', () => {
    const mesh = build({
      surface: 'gravel',
      size: 800,
      tileSize: 2,
      walkways: true,
      tint: 'warm',
    });

    expect(mesh.environment?.ground).toEqual({
      surface: 'gravel',
      size: 800,
      tileSize: 2,
      walkways: true,
      tint: 'warm',
    });
  });

  // 실제 바닥은 수백 m 라 정점으로 낼 수 없다. 카드에 보이는 것은 견본 타일이고,
  // 시드의 bbox 도 이 값이라야 에디터 스냅이 망가지지 않는다.
  it('메시는 실제 크기가 아니라 견본 타일이다', () => {
    const bounds = meshBounds(build({size: 1000}));

    expect(bounds.w).toBe(4);
    expect(bounds.d).toBe(4);
    expect(bounds.h).toBeLessThan(0.1);
  });

  it('기즈모가 아니다 — 견본은 실제로 보이는 물건이다', () => {
    expect(build().environment?.gizmo).toBeUndefined();
  });

  it('통로선을 켜면 견본에도 노랑 줄이 보인다', () => {
    expect(materialOrder(build({walkways: false}))).not.toContain('warning');
    expect(materialOrder(build({walkways: true}))).toContain('warning');
  });

  it('모르는 표면·색조는 기본값으로 되돌아간다', () => {
    const mesh = build({surface: 'lava', tint: 'neon'});

    expect(mesh.environment?.ground?.surface).toBe('epoxy');
    expect(mesh.environment?.ground?.tint).toBe('neutral');
  });
});
