import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {Copy} from 'lucide-react';
import {describe, expect, it, vi} from 'vitest';

import ToolButton from '@/editor/components/ToolButton';
import {TooltipProvider} from '@/ui/tooltip';

function renderButton(props: Partial<Parameters<typeof ToolButton>[0]> = {}) {
  const onClick = vi.fn();
  render(
    <TooltipProvider>
      <ToolButton label="복제" icon={Copy} onClick={onClick} {...props} />
    </TooltipProvider>
  );
  return onClick;
}

describe('ToolButton', () => {
  it('이름이 aria-label 과 툴팁에 함께 쓰이고, 누르면 인자 없이 부른다', async () => {
    const onClick = renderButton();
    const user = userEvent.setup();
    const button = screen.getByRole('button', {name: '복제'});

    await user.hover(button);
    expect(await screen.findByRole('tooltip')).toHaveTextContent('복제');
    await user.click(button);

    expect(onClick).toHaveBeenCalledWith();
  });

  it('pressed 를 주면 누름 상태를 알리고, 없으면 누름 상태가 없다', () => {
    renderButton({pressed: true});
    expect(screen.getByRole('button', {name: '복제'})).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('실행 버튼은 aria-pressed 가 없다', () => {
    renderButton();
    expect(screen.getByRole('button', {name: '복제'})).not.toHaveAttribute(
      'aria-pressed'
    );
  });
});
