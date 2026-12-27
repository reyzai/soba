import { cn } from '@soba/ui/lib/utils';
import { cva } from 'class-variance-authority';

// An icon at the foot of the sidebar. It has no box, and it is quiet until the pointer comes or it is on.
export const footIconVariants = cva(
  cn(
    'flex h-7 min-w-7 shrink-0 items-center justify-center gap-0.5 rounded-full text-foreground/60 transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring',
    'aria-pressed:bg-raised aria-pressed:text-foreground aria-pressed:shadow-raised contrast-more:text-foreground',
  ),
);
