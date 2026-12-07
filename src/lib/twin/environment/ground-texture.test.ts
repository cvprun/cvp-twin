import {describe, expect, it, vi} from 'vitest';

import {
  GROUND_TEXTURE_SIZE,
  groundFallbackColor,
  paintGround,
  type GroundTextureSpec,
} from '@/lib/twin/environment/ground-texture';
import type {GroundSurface} from '@/lib/twin/parametric/types';

/** 그리기 호출을 기록하는 최소 2D 컨텍스트. jsdom 은 실제 캔버스를 주지 않는다. */
function fakeContext() {
  const calls: string[] = [];
  return {
    calls,
    ctx: {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 0,
      globalAlpha: 1,
      fillRect: vi.fn((...args: number[]) => calls.push(`fillRect:${args.join(',')}`)),
      strokeRect: vi.fn(() => calls.push('strokeRect')),
      beginPath: vi.fn(() => calls.push('beginPath')),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(() => calls.push('stroke')),
    },
  };
}

function canvasWith(ctx: unknown): HTMLCanvasElement {
  return {
    width: GROUND_TEXTURE_SIZE,
    height: GROUND_TEXTURE_SIZE,
    getContext: () => ctx,
  } as unknown as HTMLCanvasElement;
}

const BASE: GroundTextureSpec = {
  surface: 'epoxy',
  tint: 'neutral',
  walkways: false,
  tileSize: 6,
};

const SURFACES: GroundSurface[] = [
  'epoxy',
  'concrete',
  'asphalt',
  'gravel',
  'grass',
  'tile',
];

describe('paintGround', () => {
  it('바탕을 칠하고 참을 돌려준다', () => {
    const {ctx, calls} = fakeContext();
    expect(paintGround(canvasWith(ctx), BASE)).toBe(true);
    expect(calls[0]).toBe(`fillRect:0,0,${GROUND_TEXTURE_SIZE},${GROUND_TEXTURE_SIZE}`);
  });

  // jsdom 의 `getContext('2d')` 는 환경에 따라 null 이 아니라 그리기 함수가 빠진
  // 스텁을 준다. 존재 여부로 판정하면 그 스텁에 그리다가 예외가 발생한다.
  // jsdom 은 함수가 **일부만** 빠진 스텁을 준다. 대표 하나만 보면 그 다음 줄에서
  // 예외가 발생한다 — 실제로 `fillRect` 는 있고 `strokeRect` 가 없는 컨텍스트를 만났다.
  it('그리기 함수가 하나라도 없는 스텁 컨텍스트에서 물러난다', () => {
    expect(paintGround(canvasWith(null), BASE)).toBe(false);
    expect(paintGround(canvasWith({fillRect: undefined}), BASE)).toBe(false);

    const partial = fakeContext().ctx as Record<string, unknown>;
    delete partial.strokeRect;
    expect(paintGround(canvasWith(partial), BASE)).toBe(false);
  });

  it('표면 여섯 가지가 서로 다른 그림을 낸다', () => {
    const signatures = SURFACES.map(surface => {
      const {ctx, calls} = fakeContext();
      paintGround(canvasWith(ctx), {...BASE, surface});
      return `${calls.length}`;
    });
    // 얼룩 알갱이 수가 표면마다 달라 호출 수가 갈린다.
    expect(new Set(signatures).size).toBeGreaterThan(3);
  });

  it('줄눈이 있는 표면만 경계를 긋는다', () => {
    const withJoint = fakeContext();
    paintGround(canvasWith(withJoint.ctx), {...BASE, surface: 'epoxy'});
    const withoutJoint = fakeContext();
    paintGround(canvasWith(withoutJoint.ctx), {...BASE, surface: 'asphalt'});

    expect(withJoint.calls).toContain('strokeRect');
    expect(withoutJoint.calls).not.toContain('strokeRect');
  });

  it('타일은 칸을 다시 나눈다', () => {
    const tile = fakeContext();
    paintGround(canvasWith(tile.ctx), {...BASE, surface: 'tile'});
    expect(tile.calls.filter(call => call === 'stroke').length).toBeGreaterThan(0);
  });

  // 선은 미터 단위 물건이다 — 타일만 커졌는데 선까지 굵어지면 통로가 도로가 된다.
  it('통로선 폭이 무늬 간격에 반비례한다', () => {
    function stripeWidth(tileSize: number): number {
      const {ctx, calls} = fakeContext();
      paintGround(canvasWith(ctx), {...BASE, walkways: true, tileSize});
      const stripe = calls.find(
        call =>
          call.startsWith('fillRect:0,0,') && !call.includes(`,${GROUND_TEXTURE_SIZE},`)
      );
      return Number(stripe?.split(',')[2] ?? 0);
    }
    expect(stripeWidth(2)).toBeGreaterThan(stripeWidth(10));
  });

  it('통로선을 끄면 노랑 줄을 그리지 않는다', () => {
    const {ctx, calls} = fakeContext();
    paintGround(canvasWith(ctx), {...BASE, walkways: false});
    const full = `fillRect:0,0,${GROUND_TEXTURE_SIZE},${GROUND_TEXTURE_SIZE}`;
    // 전체 칠(바탕) 말고 세로 줄 두 개가 없다.
    expect(
      calls.filter(call => call.startsWith('fillRect:0,0,') && call !== full)
    ).toHaveLength(0);
  });

  it('색조를 주면 마지막에 한 번 더 덮는다', () => {
    const neutral = fakeContext();
    paintGround(canvasWith(neutral.ctx), {...BASE, tint: 'neutral'});
    const warm = fakeContext();
    paintGround(canvasWith(warm.ctx), {...BASE, tint: 'warm'});

    expect(warm.calls.length).toBe(neutral.calls.length + 1);
  });
});

describe('groundFallbackColor', () => {
  it('표면마다 다른 색을 준다', () => {
    const colors = SURFACES.map(groundFallbackColor);
    expect(new Set(colors).size).toBe(SURFACES.length);
    for (const color of colors) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});
