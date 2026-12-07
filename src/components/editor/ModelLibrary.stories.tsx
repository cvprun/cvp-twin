import ModelLibrary from '@/components/editor/ModelLibrary';
import type {TwinModel} from '@/types/twin';

import type {Meta, StoryObj} from '@storybook/react-vite';

function model(overrides: Partial<TwinModel> = {}): TwinModel {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    project_id: 'p1',
    name: '1층 공장동',
    file_name: 'hall.glb',
    byte_size: 18_400_000,
    triangle_count: 148_320,
    bbox: {w: 62.4, h: 9.8, d: 38.1, minY: 0},
    created_by: null,
    created_at: '2026-09-01T00:00:00Z',
    updated_at: '2026-09-01T00:00:00Z',
    ...overrides,
  };
}

const meta = {
  title: 'components/twin/editor/ModelLibrary',
  component: ModelLibrary,
  decorators: [
    Story => (
      <div className="h-[32rem] w-64 border">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ModelLibrary>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  args: {models: [], canAuthor: true},
};

export const WithModels: Story = {
  args: {
    canAuthor: true,
    models: [
      model(),
      model({
        id: '33333333-3333-3333-3333-333333333333',
        name: '검사실',
        byte_size: 620_000,
        triangle_count: 4_200,
        bbox: {w: 8.2, h: 3.1, d: 6.4, minY: 0},
      }),
    ],
  },
};

/** 저작 권한이 없는 사람에게는 목록만 보인다. */
export const ReadOnly: Story = {
  args: {models: [model()], canAuthor: false},
};
