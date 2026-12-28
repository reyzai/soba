import { cva } from 'class-variance-authority';

export type SwitchPlace = 'path' | 'sidebar';

export const projectSwitchVariants = cva(
  'flex min-w-0 items-center text-left text-paragraph-0-8125rem font-semibold select-none',
  {
    variants: {
      isButton: {
        false: '',
        true: 'outline-none hover:bg-hover focus-visible:ring-3 focus-visible:ring-ring aria-expanded:bg-hover',
      },
      place: {
        path: '-mr-1 -ml-2 h-7 max-w-72 gap-1.5 rounded-full pr-1 pl-2 @max-4xl/header:mr-0 @max-4xl/header:pr-2',
        // The tile stands over the icons of the rows below it.
        sidebar: 'h-10 w-full gap-2 rounded-lg pr-2 pl-row-start',
      },
    },
  },
);
