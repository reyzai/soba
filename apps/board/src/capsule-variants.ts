import { cn } from '@soba/ui/lib/utils';
import { cva } from 'class-variance-authority';

// The shape and the material of each button of the board. A capsule as wide as it is high is a circle.
export const capsuleVariants = cva('rounded-full', {
  defaultVariants: { variant: 'raised' },

  variants: {
    variant: {
      // A choice in the track of a segmented control.
      choice: cn(
        'aria-pressed:bg-raised aria-pressed:shadow-raised',
        'dark:aria-pressed:border-transparent dark:aria-pressed:bg-raised',
      ),
      // It keeps the fill of its own variant, such as the accent.
      filled: 'bg-clip-border font-semibold shadow-raised active:brightness-90',
      // It lies on a raised part, so it has a fill only under the pointer or while it is on.
      plain: cn(
        'hover:bg-hover active:bg-raised-pressed aria-pressed:bg-muted aria-pressed:hover:bg-muted',
        'dark:hover:bg-hover dark:active:bg-raised-pressed dark:aria-pressed:hover:bg-muted',
      ),
      raised: cn(
        'border-transparent bg-raised bg-clip-border font-semibold shadow-raised hover:bg-raised-hover active:bg-raised-pressed aria-expanded:bg-raised-pressed',
        'dark:border-transparent dark:bg-raised dark:hover:bg-raised-hover dark:active:bg-raised-pressed',
      ),
    },
  },
});
