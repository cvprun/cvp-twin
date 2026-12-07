import {useEffect} from 'react';

import TwinViewer from '@/TwinViewer';
import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost, fakeScene, type FakeTwinHostSeed} from '@/host/fake-host';
import type {TwinHost} from '@/host/host';
import {createTwinNode, type TwinNode} from '@/lib/twin/document';
import {defaultParams, getParametricBuilder} from '@/lib/twin/parametric';
import type {TwinSample} from '@/lib/twin/recording';
import type {TwinBinding, TwinRecording, TwinScenario} from '@/types/twin';

import type {Meta, StoryObj} from '@storybook/react-vite';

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

function host(seed: FakeTwinHostSeed = {}, overrides: Partial<TwinHost> = {}) {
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

/** 컨베이어 속도가 1초마다 바뀐다(바깥의 값 변경). 스토리를 떠나면 멈춘다. */
function useWave(target: ReturnType<typeof host>) {
  useEffect(() => {
    const timer = setInterval(() => {
      const speed = 1.4 + Math.sin(Date.now() / 2000) * 0.6;
      target.setValues({
        'belt-1.speed': {
          value: Math.round(speed * 10) / 10,
          at: new Date().toISOString(),
        },
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [target]);
}

const LIVE = host();
const READ_ONLY = host({writable: false});
const BARE = host(
  {},
  {scenarios: undefined, recordings: undefined, screenImages: undefined}
);
const MISSING = host({scene: null});

function Frame({
  target,
  live = false,
}: {
  target: ReturnType<typeof host>;
  live?: boolean;
}) {
  return (
    <TwinHostProvider host={target}>
      {live ? <Wave target={target} /> : null}
      <div className="h-[40rem]">
        <TwinViewer
          sceneId="scene-1"
          onOpenEditor={() => {}}
          headerEnd={<span className="text-xs text-muted-foreground">host</span>}
        />
      </div>
    </TwinHostProvider>
  );
}

function Wave({target}: {target: ReturnType<typeof host>}) {
  useWave(target);
  return null;
}

const meta = {
  title: 'TwinViewer',
  component: Frame,
  parameters: {layout: 'fullscreen'},
  args: {target: LIVE},
} satisfies Meta<typeof Frame>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * 값이 흐르는 뷰어. 컨베이어 속도가 1초마다 바뀐다. 값 패널에서 값을 쓰고, What-if 로 각본(야간 감속)을 돌리고,
 * 되감기로 기록(20초)을 다시 본다.
 */
export const Live: Story = {args: {target: LIVE, live: true}};

/** 쓸 수 없는 사람 — 값 패널은 보기만 하고 기록 · 편집 단추가 없다. */
export const ReadOnly: Story = {args: {target: READ_ONLY}};

/** 시나리오 · 녹화 · 화면 그림 묶음을 주지 않은 host — What-if · 기록 · 되감기 단추가 없다. */
export const WithoutFeatures: Story = {args: {target: BARE}};

/** 없는 씬. */
export const NotFound: Story = {args: {target: MISSING}};
