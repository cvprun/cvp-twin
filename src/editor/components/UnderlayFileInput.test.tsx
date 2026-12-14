import {createRef} from 'react';

import {render} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import UnderlayFileInput from '@/editor/components/UnderlayFileInput';

describe('UnderlayFileInput', () => {
  it('숨은 그림 입력을 ref 로 주고, 고른 파일을 알린 뒤 입력을 비운다', async () => {
    const ref = createRef<HTMLInputElement>();
    const onFile = vi.fn();
    render(<UnderlayFileInput ref={ref} onFile={onFile} />);
    const input = ref.current;
    if (!input) {
      throw new Error('입력이 ref 로 오지 않았다');
    }
    expect(input).toHaveAttribute('accept', 'image/*');
    expect(input).toHaveClass('hidden');

    const file = new File(['png'], 'plan.png', {type: 'image/png'});
    await userEvent.setup().upload(input, file);

    expect(onFile).toHaveBeenCalledWith(file);
    expect(input.value).toBe('');
  });
});
