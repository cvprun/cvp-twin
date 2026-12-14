import AssetBrowser from '@/editor/components/AssetBrowser';
import {useTwinAssetCatalog} from '@/editor/hooks/useTwinAssetCatalog';
import {createFakeHost} from '@/host/fake-host';
import {withHost} from '@/host/story';

import type {Meta, StoryObj} from '@storybook/react-vite';

/** host 의 카탈로그를 훅(`useTwinAssetCatalog`)으로 읽어 조각에 넘긴다. 편집기가 하는 조립과 같다. */
function ComposedAssetBrowser() {
  const catalog = useTwinAssetCatalog();
  return <AssetBrowser {...catalog} />;
}

const meta = {
  title: 'editor/composed/AssetBrowser',
  component: ComposedAssetBrowser,
  decorators: [
    Story => (
      <div className="h-[32rem] w-64 border">
        <Story />
      </div>
    ),
    // 카탈로그는 가짜 host 의 내장 카탈로그다.
    withHost(),
  ],
} satisfies Meta<typeof ComposedAssetBrowser>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** host 가 카탈로그를 받지 못했다. */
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
