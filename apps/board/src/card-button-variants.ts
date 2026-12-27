import { cva } from 'class-variance-authority';

// A button in the capsule beside the name of a card.
export const cardButtonVariants = cva(
  'flex size-6 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-hover hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring active:bg-raised-pressed data-popup-open:bg-muted data-popup-open:text-foreground',
);
