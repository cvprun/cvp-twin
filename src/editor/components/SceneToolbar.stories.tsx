import {useState} from 'react';

import SceneToolbar from '@/editor/components/SceneToolbar';
import SelectionToolbar from '@/editor/components/SelectionToolbar';

import type {Meta, StoryObj} from '@storybook/react-vite';

function Toolbar({
  initialDrawing,
  initialUnderlay,
}: {
  initialDrawing: boolean;
  initialUnderlay: boolean;
}) {
  const [drawing, setDrawing] = useState(initialDrawing);
  const [underlay, setUnderlay] = useState(initialUnderlay);
  return (
    <SceneToolbar
      onImportDxf={() => {}}
      drawing={drawing}
      onDrawingChange={setDrawing}
      underlayActive={underlay}
      onUnderlayToggle={() => setUnderlay(current => !current)}
    />
  );
}

const meta = {
  title: 'editor/components/SceneToolbar',
  component: Toolbar,
  args: {initialDrawing: false, initialUnderlay: false},
} satisfies Meta<typeof Toolbar>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 고른 것이 없어도 캔버스 왼쪽 아래에 있다. */
export const Default: Story = {};

/** 벽을 그리는 중이고 평면도 이미지가 깔려 있다. */
export const Drawing: Story = {args: {initialDrawing: true, initialUnderlay: true}};

/**
 * 본문이 두 막대를 놓는 자리(`TwinSceneEditorBody`). 캔버스가 좁으면 선택 도구가 다음 줄로 가고 캔버스 밖으로 나가지
 * 않는다.
 */
export const WithSelectionInNarrowCanvas: Story = {
  render: args => (
    <div className="relative h-48 w-72 overflow-hidden rounded border bg-muted/30">
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-end gap-2">
        <div className="pointer-events-auto">
          <Toolbar {...args} />
        </div>
        <SelectionToolbar
          className="pointer-events-auto"
          onDuplicate={() => {}}
          onDropToFloor={() => {}}
          onAlign={() => {}}
          onDelete={() => {}}
        />
      </div>
    </div>
  ),
};
