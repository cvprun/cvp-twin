import {useState} from 'react';

import TransformToolbar from '@/editor/components/TransformToolbar';
import type {TransformMode} from '@/lib/modeler/types';

import type {Meta, StoryObj} from '@storybook/react-vite';

function Toolbar({
  initialMode,
  initialSnap,
}: {
  initialMode: TransformMode;
  initialSnap: boolean;
}) {
  const [mode, setMode] = useState(initialMode);
  const [snap, setSnap] = useState(initialSnap);
  return (
    <div className="relative h-40 rounded border bg-muted/30">
      <TransformToolbar
        mode={mode}
        onModeChange={setMode}
        snap={snap}
        onSnapChange={setSnap}
        onUndo={() => {}}
        onRedo={() => {}}
      />
    </div>
  );
}

const meta = {
  title: 'editor/components/TransformToolbar',
  component: Toolbar,
  args: {initialMode: 'translate', initialSnap: true},
} satisfies Meta<typeof Toolbar>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 캔버스 왼쪽 위 — 이동 모드, 스냅 켬. */
export const Default: Story = {};

/** 회전 모드, 스냅 끔. */
export const RotateWithoutSnap: Story = {
  args: {initialMode: 'rotate', initialSnap: false},
};
