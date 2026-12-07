import {describe, expect, it} from 'vitest';

import {
  layoutTwinPanel,
  TWIN_PANEL_MAX_ALARMS,
  TWIN_PANEL_PX,
  twinPanelCommand,
  type TwinPanelLabels,
  type TwinPanelReading,
  type TwinPanelState,
} from '@/lib/twin/xr-panel';
import {hitWidget} from '@/lib/xr/panel';

const labels: TwinPanelLabels = {
  title: 'Site',
  modes: {live: 'Live', recorded: 'Replay', simulated: 'What-if'},
  status: {
    idle: 'Idle',
    connecting: 'Connecting',
    ready: 'Ready',
    degraded: 'Degraded',
    error: 'Error',
  },
  alarms: count => `${count} alarms`,
  noAlarms: 'No alarms',
  smooth: 'Stick move',
  teleport: 'Teleport',
  follow: 'Follow',
  shadows: 'Shadows',
  exit: 'Leave',
  noReadings: 'No data',
  eyeLift: 'Eye height',
  eyeLiftValue: meters => `${meters.toFixed(2)} m`,
};

const alarm = (n: number): TwinPanelReading => ({
  nodeId: `n${n}`,
  nodeName: `Machine ${n}`,
  slot: 'temp',
  status: 'alarm',
  label: `${90 + n}`,
});

const base: TwinPanelState = {
  mode: 'live',
  status: 'ready',
  alarms: [],
  smooth: false,
  follow: false,
  shadows: true,
  canFollow: false,
  eyeLift: 0,
};

describe('layoutTwinPanel', () => {
  it('shows the header, a no-alarm line, the eye-height row and the four buttons', () => {
    const widgets = layoutTwinPanel(base, labels);
    expect(widgets.map(w => w.id)).toEqual([
      'header',
      'count',
      'eyeDown',
      'eyeValue',
      'eyeUp',
      'smooth',
      'follow',
      'shadows',
      'exit',
    ]);
    expect(widgets[0].text).toBe('Site · Live · Ready');
    expect(widgets[0].tone).toBe('ok');
    expect(widgets[1].text).toBe('No alarms');
    expect(widgets.find(w => w.id === 'eyeValue')?.value).toBe('0.00 m');
    expect(widgets.find(w => w.id === 'smooth')?.text).toBe('Teleport');
    expect(widgets.find(w => w.id === 'follow')?.enabled).toBe(false);
    // 버튼은 패널 안에 들어간다.
    for (const button of widgets.slice(2)) {
      expect(button.rect.x + button.rect.w).toBeLessThanOrEqual(TWIN_PANEL_PX.w);
      expect(button.rect.y + button.rect.h).toBeLessThanOrEqual(TWIN_PANEL_PX.h);
    }
  });

  it('시점 높이 줄은 버튼 줄과 겹치지 않는다', () => {
    const widgets = layoutTwinPanel({...base, eyeLift: 0.15}, labels);
    const eye = widgets.find(w => w.id === 'eyeValue')!;
    const smooth = widgets.find(w => w.id === 'smooth')!;
    expect(eye.rect.y + eye.rect.h).toBeLessThanOrEqual(smooth.rect.y);
    expect(eye.value).toBe('0.15 m');
    expect(eye.tone).toBe('accent');
  });

  it('caps alarm rows and never lets them overlap the buttons', () => {
    const many = Array.from({length: TWIN_PANEL_MAX_ALARMS + 3}, (_, i) => alarm(i));
    const widgets = layoutTwinPanel(
      {...base, alarms: many, status: 'degraded'},
      labels
    );
    const rows = widgets.filter(w => w.id.startsWith('alarm:'));
    expect(rows).toHaveLength(TWIN_PANEL_MAX_ALARMS);
    expect(widgets[1].text).toBe(`${many.length} alarms`);
    expect(widgets[0].tone).toBe('warn');
    const lastRow = rows[rows.length - 1];
    const eye = widgets.find(w => w.id === 'eyeValue');
    expect(lastRow.rect.y + lastRow.rect.h).toBeLessThan(eye?.rect.y ?? 0);
    expect(rows[0].value).toBe('90');
    expect(rows[0].tone).toBe('alarm');
  });

  it('reflects smooth and follow state in the toggles', () => {
    const widgets = layoutTwinPanel(
      {...base, smooth: true, follow: true, canFollow: true},
      labels
    );
    const smooth = widgets.find(w => w.id === 'smooth');
    const follow = widgets.find(w => w.id === 'follow');
    expect(smooth?.text).toBe('Stick move');
    expect(smooth?.value).toBe(true);
    expect(follow?.value).toBe(true);
    expect(follow?.enabled).toBe(true);
  });
});

describe('twinPanelCommand', () => {
  it('maps widgets to commands and ignores labels and disabled follow', () => {
    const widgets = layoutTwinPanel({...base, alarms: [alarm(1)]}, labels);
    const byId = (id: string) => widgets.find(w => w.id === id)!;
    expect(twinPanelCommand(byId('exit'))).toEqual({type: 'exit'});
    expect(twinPanelCommand(byId('smooth'))).toEqual({type: 'toggleSmooth'});
    expect(twinPanelCommand(byId('follow'))).toBeNull();
    expect(twinPanelCommand(byId('eyeUp'))).toEqual({type: 'nudgeEye', dir: 1});
    expect(twinPanelCommand(byId('eyeDown'))).toEqual({type: 'nudgeEye', dir: -1});
    expect(twinPanelCommand(byId('eyeValue'))).toBeNull();
    expect(twinPanelCommand(byId('alarm:n1'))).toEqual({type: 'pin', nodeId: 'n1'});
    expect(twinPanelCommand(byId('header'))).toBeNull();
  });

  it('is reachable through hitWidget with top-zero uv', () => {
    const widgets = layoutTwinPanel({...base, alarms: [alarm(1)]}, labels);
    const exit = widgets.find(w => w.id === 'exit')!;
    const u = (exit.rect.x + exit.rect.w / 2) / TWIN_PANEL_PX.w;
    const v = (exit.rect.y + exit.rect.h / 2) / TWIN_PANEL_PX.h;
    expect(hitWidget(widgets, u, v, TWIN_PANEL_PX)?.id).toBe('exit');
  });
});
