import {useResizableSidebar} from '@/ui/useResizableSidebar';
import EditorSidebar from '@/editor/components/EditorSidebar';

import type {Meta, StoryObj} from '@storybook/react-vite';

/** 구분선을 끌면 폭이 바뀐다(넓은 화면에서만 보인다). */
function Frame() {
  const sidebar = useResizableSidebar({defaultWidth: 288, min: 220, max: 640});
  return (
    <div className="flex h-80 rounded border">
      <div className="flex-1 bg-muted/30" />
      <EditorSidebar width={sidebar.width} onResizeStart={sidebar.startResize}>
        <p className="p-3 text-sm text-muted-foreground">오브젝트 목록</p>
      </EditorSidebar>
    </div>
  );
}

const meta = {
  title: 'editor/components/EditorSidebar',
  component: Frame,
  parameters: {layout: 'fullscreen'},
} satisfies Meta<typeof Frame>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
