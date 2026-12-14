import {useState} from 'react';

import ModelImportDialog from '@/editor/components/ModelImportDialog';
import {useModelImport} from '@/editor/hooks/useModelImport';
import {withHost} from '@/host/story';
import {Button} from '@/ui/button';

import type {Meta, StoryObj} from '@storybook/react-vite';

/**
 * 훅(`useModelImport`)이 검사 · 올리기를 하고 창은 그리기만 한다. 고른 GLB 를 실제로 검사하고 가짜 host 의 메모리에
 * 올린다. 가져오면 창을 닫고 받은 모델을 아래에 적는다.
 */
function ComposedModelImportDialog() {
  const [open, setOpen] = useState(true);
  const [imported, setImported] = useState<string | null>(null);
  const modelImport = useModelImport({
    open,
    onImported: (model, scale) => {
      setImported(`${model.name} × ${scale}`);
      setOpen(false);
    },
  });
  return (
    <div className="space-y-2">
      <Button variant="outline" onClick={() => setOpen(true)}>
        GLB
      </Button>
      {imported && <p className="text-sm">{imported}</p>}
      <ModelImportDialog {...modelImport} open={open} onOpenChange={setOpen} />
    </div>
  );
}

const meta = {
  title: 'editor/composed/ModelImportDialog',
  component: ComposedModelImportDialog,
  // 올리기는 host 의 `models.useImportModel` 이다(가짜 host 는 메모리에 둔다).
  decorators: [withHost()],
} satisfies Meta<typeof ComposedModelImportDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
