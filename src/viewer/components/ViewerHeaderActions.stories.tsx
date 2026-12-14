import ViewerHeaderActions from '@/viewer/components/ViewerHeaderActions';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'viewer/components/ViewerHeaderActions',
  component: ViewerHeaderActions,
  args: {
    onRecordToggle: () => {},
    onValuesOpenChange: () => {},
    onReplay: () => {},
    onSimulate: () => {},
    onOpenEditor: () => {},
  },
} satisfies Meta<typeof ViewerHeaderActions>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 실시간 · 쓸 수 있다 — 기록 · 값 · 되감기 · What-if · 편집. */
export const Live: Story = {};

/** 기록 중 — 기록 단추가 멈추기가 되고 적은 시점 수를 보인다. 값 패널이 열려 있다. */
export const Recording: Story = {
  args: {recording: true, sampleCount: 42, valuesOpen: true},
};

/** 값 바인딩이 없어 What-if 를 열 수 없다 — 단추가 꺼지고 말풍선으로 이유를 단다. */
export const SimulationBlocked: Story = {
  args: {simulationBlocked: '값을 읽는 바인딩이 없어 각본이 움직일 설비가 없습니다.'},
};

/** What-if 중 — 각본 고치기와 편집만 남는다. */
export const Simulating: Story = {
  args: {
    onRecordToggle: undefined,
    onValuesOpenChange: undefined,
    onReplay: undefined,
    onSimulate: undefined,
    onEditScenario: () => {},
  },
};

/** 쓸 수 없다 — 값 · 되감기 · What-if 만. */
export const ReadOnly: Story = {
  args: {onRecordToggle: undefined, onOpenEditor: undefined},
};
