import CharCount from '@/ui/CharCount';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'inputs/CharCount',
  component: CharCount,
  tags: ['autodocs'],
} satisfies Meta<typeof CharCount>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  args: {value: '', max: 256},
};

export const PartiallyFilled: Story = {
  args: {value: 'My Project', max: 256},
};

export const AtTheLimit: Story = {
  args: {value: 'a'.repeat(64), max: 64},
};

/** 이모지는 UTF-16 2단위지만 1자로 센다 — postgres char_length()와 맞춘다. */
export const CountsCodePoints: Story = {
  args: {value: '🙂🙂🙂', max: 64},
};
