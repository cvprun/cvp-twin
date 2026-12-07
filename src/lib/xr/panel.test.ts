import {describe, expect, it, vi} from 'vitest';

import {
  drawPanel,
  hitWidget,
  isInteractive,
  type PanelContext,
  type PanelWidget,
} from '@/lib/xr/panel';

const SIZE = {w: 200, h: 100};

const widgets: PanelWidget[] = [
  {id: 'title', kind: 'label', rect: {x: 0, y: 0, w: 200, h: 20}, text: 'Title'},
  {id: 'ok', kind: 'button', rect: {x: 0, y: 20, w: 100, h: 40}, text: 'OK'},
  {
    id: 'off',
    kind: 'button',
    rect: {x: 100, y: 20, w: 100, h: 40},
    text: 'Disabled',
    enabled: false,
  },
  {
    id: 'row',
    kind: 'row',
    rect: {x: 0, y: 60, w: 200, h: 40},
    text: 'Belt',
    value: '1.2',
  },
  {
    id: 'overlap',
    kind: 'toggle',
    rect: {x: 0, y: 60, w: 50, h: 40},
    text: 'On',
    value: true,
  },
];

function stubContext(): PanelContext & {calls: Record<string, number>} {
  const calls: Record<string, number> = {};
  const count = (name: string) => () => {
    calls[name] = (calls[name] ?? 0) + 1;
  };
  return {
    calls,
    clearRect: vi.fn(count('clearRect')),
    fillRect: vi.fn(count('fillRect')),
    fillText: vi.fn(count('fillText')),
    beginPath: vi.fn(count('beginPath')),
    arc: vi.fn(count('arc')),
    fill: vi.fn(count('fill')),
    save: vi.fn(count('save')),
    restore: vi.fn(count('restore')),
    measureText: vi.fn((text: string) => ({width: text.length * 10}) as TextMetrics),
    fillStyle: '',
    font: '',
    textBaseline: 'middle',
    textAlign: 'left',
    globalAlpha: 1,
  };
}

describe('hitWidget', () => {
  it('finds the widget under a normalised point, edges included', () => {
    expect(hitWidget(widgets, 0.25, 0.4, SIZE)?.id).toBe('ok');
    expect(hitWidget(widgets, 0, 0.2, SIZE)?.id).toBe('ok');
    expect(hitWidget(widgets, 0.5, 0.3, SIZE)?.id).toBe('ok');
  });

  it('skips labels and disabled widgets', () => {
    expect(hitWidget(widgets, 0.5, 0.05, SIZE)).toBeNull();
    expect(hitWidget(widgets, 0.75, 0.4, SIZE)).toBeNull();
  });

  it('prefers the widget drawn last when rectangles overlap', () => {
    expect(hitWidget(widgets, 0.1, 0.8, SIZE)?.id).toBe('overlap');
    expect(hitWidget(widgets, 0.6, 0.8, SIZE)?.id).toBe('row');
  });

  it('is null outside the panel', () => {
    expect(hitWidget(widgets, -0.1, 0.5, SIZE)).toBeNull();
    expect(hitWidget(widgets, 0.5, 1.2, SIZE)).toBeNull();
  });
});

describe('isInteractive', () => {
  it('treats labels and disabled widgets as inert', () => {
    expect(isInteractive(widgets[0])).toBe(false);
    expect(isInteractive(widgets[1])).toBe(true);
    expect(isInteractive(widgets[2])).toBe(false);
  });
});

describe('drawPanel', () => {
  it('clears once, paints a surface per pressable widget and text per widget', () => {
    const ctx = stubContext();
    drawPanel(ctx, widgets, SIZE);
    expect(ctx.calls.clearRect).toBe(1);
    // 배경 1 + 버튼 2 + 행 1 + 토글 1
    expect(ctx.calls.fillRect).toBe(5);
    // 라벨·버튼·버튼·행(이름+값)·토글 = 6
    expect(ctx.calls.fillText).toBe(6);
    expect(ctx.calls.save).toBe(1);
    expect(ctx.calls.restore).toBe(1);
  });

  it('draws a status dot for rows and toggles only', () => {
    const ctx = stubContext();
    drawPanel(ctx, widgets, SIZE);
    expect(ctx.calls.arc).toBe(2);
  });

  it('dims disabled widgets', () => {
    const ctx = stubContext();
    const alphas: number[] = [];
    (ctx.fillRect as ReturnType<typeof vi.fn>).mockImplementation(() => {
      alphas.push(ctx.globalAlpha);
    });
    drawPanel(ctx, widgets, SIZE);
    expect(alphas).toContain(0.45);
    expect(ctx.globalAlpha).toBe(1);
  });

  it('clips long text with an ellipsis instead of overflowing', () => {
    const ctx = stubContext();
    const long: PanelWidget = {
      id: 'long',
      kind: 'label',
      rect: {x: 0, y: 0, w: 100, h: 20},
      text: 'a very long label that cannot fit',
    };
    drawPanel(ctx, [long], SIZE);
    const drawn = (ctx.fillText as ReturnType<typeof vi.fn>).mock.calls[0][0] as string;
    expect(drawn.endsWith('…')).toBe(true);
    expect(drawn.length).toBeLessThan(long.text.length);
  });
});
