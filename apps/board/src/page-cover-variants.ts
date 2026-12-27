import { cva } from 'class-variance-authority';

export const pageCoverVariants = cva(
  'pointer-events-auto absolute inset-0 outline-none in-data-[mode=hand]:hidden',
  { variants: { action: { comment: 'cursor-crosshair', edit: 'cursor-text' } } },
);
