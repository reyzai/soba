import { cva } from 'class-variance-authority';

export const tooltipPopupVariants = cva([
  'z-50 inline-flex w-fit max-w-xs origin-(--transform-origin) items-center gap-1 rounded-lg bg-foreground px-2 py-1.5 text-xs text-card',
  'data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2',
  'data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
]);

// The arrow turns inside a square box, so it stays on the edge that faces the trigger.
export const tooltipArrowVariants = cva([
  // The box hangs over the trigger's edge, so a press there passes through to the trigger.
  'pointer-events-none flex size-3 items-start justify-center fill-foreground',
  'data-[side=bottom]:bottom-full data-[side=bottom]:rotate-180 data-[side=top]:top-full',
  'data-[side=inline-start]:top-1/2! data-[side=inline-start]:left-full data-[side=inline-start]:-translate-y-1/2 data-[side=inline-start]:-rotate-90',
  'data-[side=left]:top-1/2! data-[side=left]:left-full data-[side=left]:-translate-y-1/2 data-[side=left]:-rotate-90',
  'data-[side=inline-end]:top-1/2! data-[side=inline-end]:right-full data-[side=inline-end]:-translate-y-1/2 data-[side=inline-end]:rotate-90',
  'data-[side=right]:top-1/2! data-[side=right]:right-full data-[side=right]:-translate-y-1/2 data-[side=right]:rotate-90',
]);
