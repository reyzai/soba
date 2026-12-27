import { cva } from 'class-variance-authority';

export const textOutlineVariants = cva('absolute outline-solid', {
  compoundVariants: [{ className: 'opacity-70', isHeld: false, isOpen: false }],
  variants: {
    // Another person edits the text now.
    isHeld: { false: 'outline-primary', true: 'outline-(--person)' },
    isOpen: { false: '', true: '' },
  },
});
