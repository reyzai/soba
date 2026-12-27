import { cva } from 'class-variance-authority';

import { cn } from '#lib/utils';

// A square's radius is about a quarter of its size, so it reads as a square at every size.
export const avatarVariants = cva(
  cn(
    'group/avatar relative flex size-8 shrink-0 select-none data-[size=2xl]:size-24 data-[size=lg]:size-10 data-[size=sm]:size-6 data-[size=xl]:size-14 data-[size=xs]:size-4',
    'after:absolute after:inset-0 after:border after:border-border after:mix-blend-darken dark:after:mix-blend-lighten',
  ),
  {
    defaultVariants: { variant: 'circle' },

    variants: {
      variant: {
        circle: 'rounded-full after:rounded-full',
        square: cn(
          'rounded-md after:rounded-md',
          'data-[size=xs]:rounded-2xs data-[size=xs]:after:rounded-2xs',
          'data-[size=sm]:rounded-sm data-[size=sm]:after:rounded-sm',
          'data-[size=lg]:rounded-lg data-[size=lg]:after:rounded-lg',
          'data-[size=xl]:rounded-xl data-[size=xl]:after:rounded-xl',
          'data-[size=2xl]:rounded-3xl data-[size=2xl]:after:rounded-3xl',
        ),
      },
    },
  },
);
