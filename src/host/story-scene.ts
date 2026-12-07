import {createFakeHost, fakeScene, type FakeTwinHostSeed} from '@/host/fake-host';
import type {TwinHost} from '@/host/host';
import {createTwinNode, type TwinNode} from '@/lib/twin/document';
import {defaultParams, getParametricBuilder} from '@/lib/twin/parametric';
import type {TwinSample} from '@/lib/twin/recording';
import type {TwinBinding, TwinRecording, TwinScenario} from '@/types/twin';

// 스토리의 씬. 시험 · 라이브러리 코드는 가져오지 않는다.

const AT = '2026-11-17T00:00:00.000Z';

function parametric(
  builderId: string,
  name: string,
  position: [number, number, number]
): TwinNode[] {
  const builder = getParametricBuilder(builderId);
  return builder
    ? [
        createTwinNode(
          {kind: 'parametric', builderId, params: defaultParams(builder)},
          {id: builderId, name, position}
        ),
      ]
    : [];
}

const NODES: TwinNode[] = [
  ...parametric('ground-plane', '바닥', [0, 0, 0]),
  ...parametric('conveyor-belt', '컨베이어 1', [0, 0, 0]),
  ...parametric('press-machine', '프레스', [3, 0, -1]),
  ...parametric('storage-tank', '탱크', [-3, 0, -1]),
];

const BINDINGS = [
  {
    id: 'b1',
    nodeId: 'conveyor-belt',
    slot: 'speed',
    kind: 'value',
    key: 'belt-1.speed',
    target: {initial: 1, input: {kind: 'number', min: 0, max: 3, step: 0.1}},
    rules: {unit: 'm/s', precision: 1, warnAbove: 2, alarmAbove: 2.6},
  },
  {
    id: 'b2',
    nodeId: 'press-machine',
    slot: 'running',
    kind: 'value',
    key: 'press.running',
    target: {initial: true, input: {kind: 'toggle'}},
    rules: {},
  },
  {
    id: 'b3',
    nodeId: 'storage-tank',
    slot: 'level',
    kind: 'value',
    key: 'tank.level',
    target: {initial: 60, input: {kind: 'number', min: 0, max: 100, step: 1}},
    rules: {unit: '%', warnBelow: 20, alarmBelow: 10},
  },
] as TwinBinding[];

const SCENARIO: TwinScenario = {
  id: 'scenario-1',
  scene_id: 'scene-1',
  project_id: 'project-1',
  name: '야간 감속',
  description: '',
  spec: {
    version: 1,
    durationMs: 60_000,
    seed: 7,
    initial: {'conveyor-belt::speed': 1.2, 'storage-tank::level': 70},
    events: [
      {
        kind: 'ramp',
        t: 0,
        key: 'conveyor-belt::speed',
        from: 1.2,
        to: 2.8,
        durationMs: 30_000,
      },
      {
        kind: 'ramp',
        t: 0,
        key: 'storage-tank::level',
        from: 70,
        to: 5,
        durationMs: 50_000,
      },
    ],
  },
  created_by: null,
  created_at: AT,
  updated_at: AT,
};

const RECORDING: TwinRecording = {
  id: 'recording-1',
  scene_id: 'scene-1',
  project_id: 'project-1',
  name: '11/17 09:00',
  started_at: AT,
  ended_at: '2026-11-17T00:00:20.000Z',
  segment_count: 1,
  byte_size: 0,
  sample_count: 21,
  created_by: null,
  created_at: AT,
  updated_at: AT,
};

/** 20초 동안 컨베이어가 빨라지는 기록. 1초마다 한 점이다. */
const SAMPLES: TwinSample[] = Array.from({length: 21}, (_, second): TwinSample => ({
  t: second * 1000,
  v:
    second === 0
      ? {
          'conveyor-belt::speed': 1,
          'press-machine::running': true,
          'storage-tank::level': 60,
        }
      : {'conveyor-belt::speed': 1 + second * 0.08},
}));

/**
 * 조립 라인 씬 하나(컨베이어 · 프레스 · 탱크와 값 바인딩 셋), 각본 하나, 20초 기록 하나를 든 가짜 host. 뷰어 ·
 * 편집기 스토리가 함께 쓴다.
 */
export function sampleLineHost(
  seed: FakeTwinHostSeed = {},
  overrides: Partial<TwinHost> = {}
) {
  const created = createFakeHost(
    {
      scene: fakeScene({
        name: '1공장 조립 라인',
        document: {version: 2, units: 'meter', nodes: NODES},
        bindings: BINDINGS,
      }),
      values: {'belt-1.speed': {value: 1.4, at: new Date().toISOString()}},
      scenarios: [SCENARIO],
      recordings: [RECORDING],
      ...seed,
    },
    overrides
  );
  void created.recordings?.putSegment(RECORDING.id, 0, SAMPLES);
  return created;
}
