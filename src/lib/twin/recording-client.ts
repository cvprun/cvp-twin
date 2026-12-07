/**
 * 기록 조각(segment)의 읽기. 올리기 · 내려받기는 host 의 `recordings.putSegment` · `getSegment` 가 하고, 여기서는
 * 조각을 차례로 모아 타임라인으로 접는다(twin.cvp.run 의 `recording-client.ts` 는 Worker 경로를 직접 불렀다).
 */
import {buildTimeline, type TwinSample, type TwinTimeline} from '@/lib/twin/recording';

export type TwinSegmentReader = (
  recordingId: string,
  index: number
) => Promise<readonly TwinSample[] | null>;

/**
 * 기록 전체를 타임라인으로 읽는다.
 *
 * 조각을 순서대로 훑되 없는 조각(`null`)을 만나면 멈춘다. 진행 중인 기록의 개수는 마지막 조각이 올라오기 전에 읽힐
 * 수 있고, 그때 없는 조각을 오류로 다루면 되감기가 아예 열리지 않는다.
 */
export async function loadTimeline(
  getSegment: TwinSegmentReader,
  recordingId: string,
  segmentCount: number
): Promise<TwinTimeline> {
  const segments: TwinSample[][] = [];

  for (let index = 0; index < Math.max(segmentCount, 1); index++) {
    const segment = await getSegment(recordingId, index);
    if (segment === null) {
      break;
    }
    segments.push([...segment]);
  }

  return buildTimeline(segments);
}
