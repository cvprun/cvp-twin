import {useState} from 'react';

import FloorplanImportDialog from '@/editor/components/FloorplanImportDialog';
import {useFloorplanImport} from '@/editor/hooks/useFloorplanImport';
import {Button} from '@/ui/button';

import type {Meta, StoryObj} from '@storybook/react-vite';

/**
 * 훅(`useFloorplanImport`)이 DXF 를 읽고 해석하며 창은 그리기만 한다. host 를 부르지 않는다. 가져오면 창을 닫고 받은
 * 노드 수를 아래에 적는다.
 */
function ComposedFloorplanImportDialog() {
  const [open, setOpen] = useState(true);
  const [count, setCount] = useState<number | null>(null);
  const floorplan = useFloorplanImport({
    open,
    onImport: nodes => {
      setCount(nodes.length);
      setOpen(false);
    },
  });
  return (
    <div className="space-y-2">
      <Button variant="outline" onClick={() => setOpen(true)}>
        DXF
      </Button>
      {count !== null && <p className="text-sm">{count}</p>}
      <FloorplanImportDialog {...floorplan} open={open} onOpenChange={setOpen} />
    </div>
  );
}

const meta = {
  title: 'editor/composed/FloorplanImportDialog',
  component: ComposedFloorplanImportDialog,
} satisfies Meta<typeof ComposedFloorplanImportDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
