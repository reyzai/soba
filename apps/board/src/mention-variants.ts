import { cva } from 'class-variance-authority';

// The look of a mention, in the field and in a comment.
export const mentionVariants = cva('rounded-xs box-decoration-clone px-0.5 font-medium', {
  defaultVariants: { whom: 'other' },

  variants: {
    whom: {
      // The person of this board.
      me: 'bg-primary text-primary-foreground',
      other: 'bg-info/10 text-info-foreground dark:bg-info/30',
      // Somebody who does not come here any more.
      past: 'bg-muted text-muted-foreground',
    },
  },
});
