import {useState} from 'react';

import BindingPanel from '@/components/editor/BindingPanel';
import {createFakeHost} from '@/host/fake-host';
import {withHost} from '@/host/story';
import type {TwinBindingInput} from '@/types/twin';

import type {Meta, StoryObj} from '@storybook/react-vite';

const IMAGE_ID = '33333333-3333-4333-8333-333333333333';

function Panel({
  initial,
  readOnly = false,
  hasScreen = true,
}: {
  initial: TwinBindingInput[];
  readOnly?: boolean;
  /** 디스플레이 패널처럼 화면이 있는 노드인가. */
  hasScreen?: boolean;
}) {
  const [bindings, setBindings] = useState(initial);
  return (
    <div className="w-80 rounded-lg border bg-card">
      <BindingPanel
        nodeId="n1"
        bindings={bindings}
        readOnly={readOnly}
        hasScreen={hasScreen}
        onChange={setBindings}
      />
    </div>
  );
}

const meta = {
  title: 'components/twin/editor/BindingPanel',
  component: Panel,
  // 화면 이미지는 host 의 화면 그림 하나다.
  decorators: [
    withHost(
      createFakeHost({
        screenImages: [
          {
            id: IMAGE_ID,
            project_id: 'project-1',
            name: 'Line A 안내판',
            content_type: 'image/png',
            byte_size: 20480,
            width: 1280,
            height: 720,
            created_by: null,
            created_at: '2026-11-17T00:00:00.000Z',
          },
        ],
      })
    ),
  ],
} satisfies Meta<typeof Panel>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 경광등 상태를 뷰어 · 장치가 켜고 끈다. 처음 값은 켜짐이다. */
export const ValueToggle: Story = {
  args: {
    initial: [
      {
        nodeId: 'n1',
        slot: 'state',
        kind: 'value',
        key: 'lamp-1.state',
        target: {initial: true, input: {kind: 'toggle'}},
        rules: {},
      },
    ],
  },
};

/** 온도를 0~120 범위에서 받는다. 60 넘으면 경고, 80 넘으면 알람이고, 30초 동안 값이 없으면 끊김이다. */
export const ValueNumber: Story = {
  args: {
    initial: [
      {
        nodeId: 'n1',
        slot: 'temperature',
        kind: 'value',
        key: 'oven-1.temperature',
        target: {
          initial: 42,
          input: {kind: 'number', min: 0, max: 120, step: 1},
          staleAfterSec: 30,
        },
        rules: {warnAbove: 60, alarmAbove: 80, unit: '℃'},
      },
    ],
  },
};

/** 별칭 키가 형식에 맞지 않는다 — 그 칸에 오류가 보이고 저장이 막힌다. */
export const InvalidKey: Story = {
  args: {
    initial: [
      {
        nodeId: 'n1',
        slot: 'speed',
        kind: 'value',
        key: 'Belt Speed',
        target: {initial: 1},
        rules: {unit: 'm/s', precision: 1},
      },
    ],
  },
};

/** 디스플레이 패널에 화면 그림을 건다. */
export const ScreenImage: Story = {
  args: {
    initial: [
      {
        nodeId: 'n1',
        slot: 'screen',
        kind: 'screen_image',
        target: {imageId: IMAGE_ID},
        rules: {},
      },
    ],
  },
};

/** 범위 밖의 처음 값 — 미완성 안내가 뜬다. */
export const Incomplete: Story = {
  args: {
    initial: [
      {
        nodeId: 'n1',
        slot: 'level',
        kind: 'value',
        key: 'tank-1.level',
        target: {initial: 150, input: {kind: 'number', min: 0, max: 100}},
        rules: {},
      },
    ],
  },
};

/** 쓸 수 없으면 보기만 한다. */
export const ReadOnly: Story = {
  args: {...ValueNumber.args, readOnly: true},
};
