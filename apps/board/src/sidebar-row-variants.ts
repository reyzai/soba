import { cva } from 'class-variance-authority';

export const sidebarRowVariants = cva(
  'py-0 pr-2 data-active:bg-raised data-active:font-normal data-active:shadow-raised data-active:hover:bg-raised',
  {
    defaultVariants: { variant: 'default' },

    variants: {
      variant: {
        // Two lines: the name of a branch, and what is new on it.
        branch: 'h-10 items-start py-1 pl-row-start text-paragraph-0-8125rem',
        default: 'h-7 pl-row-start text-paragraph-0-8125rem',
        section: 'h-6 pl-row-start text-xs font-medium text-muted-foreground',
        // The name starts under the name of its page, on the other side of the line of the level.
        state: 'h-7 pl-3.5 text-paragraph-0-8125rem text-muted-foreground',
      },
    },
  },
);
