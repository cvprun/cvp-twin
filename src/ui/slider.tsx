import {type ComponentPropsWithoutRef, type ElementRef, forwardRef} from 'react';

import * as SliderPrimitive from '@radix-ui/react-slider';

import {cn} from '@/ui/cn';

const Slider = forwardRef<
  ElementRef<typeof SliderPrimitive.Root>,
  ComponentPropsWithoutRef<typeof SliderPrimitive.Root>
>(({className, value, defaultValue, 'aria-label': ariaLabel, ...props}, ref) => {
  // Radix pairs thumbs with values by index — a range slider needs one thumb per
  // value or its upper bound becomes undraggable.
  const thumbCount = (value ?? defaultValue)?.length ?? 1;
  // 조작 대상은 손잡이(role="slider")다. 뿌리에 단 이름은 손잡이에 닿지 않으므로 손잡이로 옮긴다.
  // 손잡이가 여럿이면 순번을 붙인다.
  return (
    <SliderPrimitive.Root
      ref={ref}
      className={cn(
        'relative flex w-full touch-none select-none items-center',
        className
      )}
      value={value}
      defaultValue={defaultValue}
      {...props}
    >
      <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-primary/20">
        <SliderPrimitive.Range className="absolute h-full bg-primary" />
      </SliderPrimitive.Track>
      {Array.from({length: thumbCount}, (_, index) => (
        <SliderPrimitive.Thumb
          key={index}
          aria-label={
            ariaLabel && thumbCount > 1 ? `${ariaLabel} ${index + 1}` : ariaLabel
          }
          className="block h-4 w-4 rounded-full border border-primary/50 bg-background shadow transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
        />
      ))}
    </SliderPrimitive.Root>
  );
});
Slider.displayName = SliderPrimitive.Root.displayName;

export {Slider};
