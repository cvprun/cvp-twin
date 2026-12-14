import {useState} from 'react';

import BindingPanel from '@/editor/components/BindingPanel';
import type {ScreenImageLibrarySlotProps} from '@/editor/components/BindingTargets';
import ScreenImageLibrary from '@/editor/components/ScreenImageLibrary';
import {useScreenImageLibrary} from '@/editor/hooks/useScreenImageLibrary';
import {createFakeHost} from '@/host/fake-host';
import {withHost} from '@/host/story';
import type {TwinBindingInput} from '@/types/twin';

import type {Meta, StoryObj} from '@storybook/react-vite';

const IMAGE_ID = '33333333-3333-4333-8333-333333333333';

/** 라이브러리 창 하나. 고르는 칸마다 그리므로 창마다 자기 알림 · 지우기 확인을 든다. */
function ManagedScreenImageLibrary(props: ScreenImageLibrarySlotProps) {
  const library = useScreenImageLibrary();
  return library ? <ScreenImageLibrary {...props} {...library} canManage /> : null;
}

/** host 의 화면 그림을 훅으로 읽어 고르는 칸과 라이브러리 슬롯에 넘긴다. 편집기가 하는 조립과 같다. */
function ComposedBindingPanel() {
  const library = useScreenImageLibrary();
  const [bindings, setBindings] = useState<TwinBindingInput[]>([
    {
      nodeId: 'n1',
      slot: 'screen',
      kind: 'screen_image',
      target: {imageId: IMAGE_ID},
      rules: {},
    },
  ]);
  return (
    <div className="w-80 rounded-lg border bg-card">
      <BindingPanel
        nodeId="n1"
        bindings={bindings}
        hasScreen
        screenImages={
          library && {
            images: library.images,
            phase: library.phase,
            renderLibrary: props => <ManagedScreenImageLibrary {...props} />,
          }
        }
        onChange={setBindings}
      />
    </div>
  );
}

const meta = {
  title: 'editor/composed/BindingPanel',
  component: ComposedBindingPanel,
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
} satisfies Meta<typeof ComposedBindingPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 디스플레이 패널에 화면 그림을 건다. '관리' 가 올리기 · 지우기를 연다. */
export const ScreenImage: Story = {};

/** 화면 그림 묶음이 없는 host — 화면 이미지 종류와 '관리' 단추가 없다. */
export const WithoutScreenImages: Story = {
  decorators: [withHost(createFakeHost({}, {screenImages: undefined}))],
};
