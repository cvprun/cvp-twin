import {useRef, useState} from 'react';

import UnderlayFileInput from '@/editor/components/UnderlayFileInput';
import {Button} from '@/ui/button';

import type {Meta, StoryObj} from '@storybook/react-vite';

/** 숨은 입력이라 단추가 대신 누른다(편집기의 "평면도 깔기" 와 같다). */
function Picker() {
  const input = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-3 text-sm">
      <Button variant="outline" onClick={() => input.current?.click()}>
        그림 고르기
      </Button>
      <span className="text-muted-foreground">{name ?? '고른 그림 없음'}</span>
      <UnderlayFileInput ref={input} onFile={file => setName(file.name)} />
    </div>
  );
}

const meta = {
  title: 'editor/components/UnderlayFileInput',
  component: Picker,
} satisfies Meta<typeof Picker>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
