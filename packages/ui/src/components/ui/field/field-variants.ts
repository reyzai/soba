import { cva } from 'class-variance-authority';

import { cn } from '#lib/utils';

export const fieldVariants = cva(
  'group/field flex w-full gap-1 data-[invalid=true]:text-destructive',
  {
    defaultVariants: { orientation: 'vertical' },

    variants: {
      orientation: {
        // A choice control sits 8 px before its label, and a label 4 px before its control.
        horizontal: cn(
          'flex-row items-center gap-2 has-[>[data-slot=field-content]]:items-start has-[>[data-slot=field-label]:first-child]:gap-1 *:data-[slot=field-label]:flex-auto',
          'has-[>[data-slot=field-content]]:[&>[role=checkbox],[role=radio]]:translate-y-px',
        ),
        responsive: cn(
          'flex-col *:w-full @md/field-group:flex-row @md/field-group:items-center @md/field-group:*:w-auto',
          '@md/field-group:has-[>[data-slot=field-content]]:items-start @md/field-group:*:data-[slot=field-label]:flex-auto',
          '[&>.sr-only]:w-auto @md/field-group:has-[>[data-slot=field-content]]:[&>[role=checkbox],[role=radio]]:translate-y-px',
          '@max-md/field-group:*:data-[slot=field-label]:-mb-0.5',
        ),
        // A label sits 2 px above its control, so it pulls the next part 2 px closer.
        vertical: 'flex-col *:w-full *:data-[slot=field-label]:-mb-0.5 [&>.sr-only]:w-auto',
      },
    },
  },
);

export const fieldLegendVariants = cva('mb-1.5 font-medium', {
  variants: {
    variant: {
      label: 'text-sm',
      legend: 'text-base',
    },
  },
});
