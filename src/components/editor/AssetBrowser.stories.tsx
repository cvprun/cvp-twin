import AssetBrowser from '@/components/editor/AssetBrowser';
import {createFakeHost} from '@/host/fake-host';
import {withHost} from '@/host/story';
import type {TwinModel} from '@/types/twin';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'components/twin/editor/AssetBrowser',
  component: AssetBrowser,
  decorators: [
    Story => (
      <div className="h-[32rem] w-64 border">
        <Story />
      </div>
    ),
    // 카탈로그는 가짜 host 의 내장 카탈로그다(썸네일 주소가 없어 보이는 카드를 브라우저가 그린다).
    withHost(),
  ],
} satisfies Meta<typeof AssetBrowser>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** 올린 모델 탭. 모델 목록은 props 로 온다. */
export const WithProjectModels: Story = {
  args: {
    canAuthor: true,
    models: [
      {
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
      } satisfies TwinModel,
    ],
  },
};

/** 카탈로그를 받는 중 — 카드 모양의 골격. 검색 · 분류 칩은 실제로 그린다. */
export const Loading: Story = {
  decorators: [
    withHost(
      createFakeHost({}, {useAssets: () => ({data: undefined, isLoading: true})})
    ),
  ],
};

/** 카탈로그를 받지 못했다 — "조건에 맞는 에셋 없음" 대신 원인 패널과 '다시 시도'. */
export const Failed: Story = {
  decorators: [
    withHost(
      createFakeHost(
        {},
        {
          useAssets: () => ({
            data: undefined,
            isLoading: false,
            isError: true,
            refetch: () => {},
          }),
        }
      )
    ),
  ],
};

/** 모델 묶음이 없는 host — 올린 모델 탭이 없다. */
export const WithoutModels: Story = {
  decorators: [withHost(createFakeHost({}, {models: undefined}))],
};
