import {describe, expect, it, vi} from 'vitest';

import type {TwinSample} from '@/lib/twin/recording';
import {loadTimeline} from '@/lib/twin/recording-client';

const SAMPLES: TwinSample[] = [
  {t: 0, v: {'belt::speed': 1}},
  {t: 1000, v: {'belt::speed': 2}},
];

// twin.cvp.run 의 `recording-client.test.ts` 의 `loadTimeline` 4 건을 host 의 `getSegment` 꼴로 옮겼다.
describe('loadTimeline', () => {
  it('조각을 순서대로 읽어 한 타임라인으로 잇는다', async () => {
    const getSegment = vi
      .fn()
      .mockResolvedValueOnce([SAMPLES[0]])
      .mockResolvedValueOnce([SAMPLES[1]]);

    const timeline = await loadTimeline(getSegment, 'r1', 2);

    expect(getSegment.mock.calls).toEqual([
      ['r1', 0],
      ['r1', 1],
    ]);
    expect(timeline).toEqual({samples: SAMPLES, durationMs: 1000});
  });

  // 진행 중인 기록은 개수가 실물보다 앞설 수 있다. 없는 조각에서 멈추고 읽은 데까지 연다.
  it('없는 조각을 만나면 거기서 멈춘다', async () => {
    const getSegment = vi
      .fn()
      .mockResolvedValueOnce([SAMPLES[0]])
      .mockResolvedValueOnce(null);

    const timeline = await loadTimeline(getSegment, 'r1', 5);

    expect(getSegment).toHaveBeenCalledTimes(2);
    expect(timeline.samples).toEqual([SAMPLES[0]]);
  });

  it('개수가 0 이어도 첫 조각을 한 번 본다', async () => {
    const getSegment = vi.fn().mockResolvedValueOnce(null);

    const timeline = await loadTimeline(getSegment, 'r1', 0);

    expect(getSegment).toHaveBeenCalledTimes(1);
    expect(timeline).toEqual({samples: [], durationMs: 0});
  });

  it('그 밖의 실패는 던진다', async () => {
    const getSegment = vi.fn().mockRejectedValueOnce(new Error('segment_read_failed'));

    await expect(loadTimeline(getSegment, 'r1', 1)).rejects.toThrow(
      'segment_read_failed'
    );
  });
});
