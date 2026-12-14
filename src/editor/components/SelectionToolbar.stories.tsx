import {useState} from 'react';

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
    <div className="relative h-40 rounded border bg-muted/30">
      <SelectionToolbar
        onDuplicate={() => {}}
        onDropToFloor={() => {}}
        onAlign={() => {}}
        onDelete={() => {}}
        onImportDxf={() => {}}
        drawing={drawing}
        onDrawingChange={setDrawing}
        underlayActive={underlay}
        onUnderlayToggle={() => setUnderlay(current => !current)}
      />
    </div>
  );
}

const meta = {
  title: 'editor/components/SelectionToolbar',
  component: Toolbar,
  args: {initialDrawing: false, initialUnderlay: false},
} satisfies Meta<typeof Toolbar>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 무엇을 고르면 캔버스 왼쪽 아래에 나온다. */
export const Default: Story = {};

/** 벽을 그리는 중이고 평면도 이미지가 깔려 있다. */
export const Drawing: Story = {args: {initialDrawing: true, initialUnderlay: true}};
