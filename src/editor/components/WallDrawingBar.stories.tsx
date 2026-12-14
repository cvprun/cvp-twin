import {useState} from 'react';

import WallDrawingBar from '@/editor/components/WallDrawingBar';

import type {Meta, StoryObj} from '@storybook/react-vite';

function Bar({withUnderlay}: {withUnderlay: boolean}) {
  const [height, setHeight] = useState(3);
  const [thickness, setThickness] = useState(0.15);
  const [width, setWidth] = useState(20);
  return (
    <div className="relative h-32 rounded border bg-muted/30">
      <WallDrawingBar
        height={height}
        onHeightChange={setHeight}
        thickness={thickness}
        onThicknessChange={setThickness}
        underlayWidth={withUnderlay ? width : undefined}
        onUnderlayWidthChange={setWidth}
      />
    </div>
  );
}

const meta = {
  title: 'editor/components/WallDrawingBar',
  component: Bar,
  args: {withUnderlay: false},
} satisfies Meta<typeof Bar>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 벽을 그리는 중 — 높이와 두께. */
export const Default: Story = {};

/** 평면도 이미지가 깔려 있으면 그 폭 칸이 더해진다. */
export const WithUnderlay: Story = {args: {withUnderlay: true}};
