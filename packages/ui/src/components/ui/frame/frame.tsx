import type { VariantProps } from 'class-variance-authority';
import type { ComponentProps, ReactElement, ReactNode } from 'react';

import { useId } from 'react';

import { cn } from '#lib/utils';

import { frameVariants } from './frame-variants';

export function Frame({
  className,
  dense,
  spacing,
  stacked,
  variant,
  ...props
}: ComponentProps<'div'> & VariantProps<typeof frameVariants>): ReactElement {
  return (
    <div
      className={cn(frameVariants({ dense, spacing, stacked, variant }), className)}
      data-slot="frame"
      data-spacing={spacing ?? 'default'}
      {...props}
    />
  );
}

export function FramePanel({
  className,
  fit = false,
  ...props
}: ComponentProps<'div'> & { fit?: boolean }): ReactElement {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-(--frame-panel-radius) border border-(--frame-panel-border-color) bg-(--frame-panel-bg) bg-clip-padding shadow-xs',
        { grow: !fit },
        'before:pointer-events-none before:absolute before:inset-0 before:rounded-[calc(var(--frame-panel-radius)-1px)] before:shadow-black/5',
        'dark:bg-clip-border dark:before:shadow-white/5',
        'px-(--frame-panel-px) py-(--frame-panel-py)',
        className,
      )}
      data-slot="frame-panel"
      {...props}
    />
  );
}

export function FrameHeader({ className, ...props }: ComponentProps<'header'>): ReactElement {
  return (
    <header
      className={cn(
        'flex flex-col gap-(--frame-panel-header-gap) px-(--frame-panel-header-px) py-(--frame-panel-header-py)',
        className,
      )}
      data-slot="frame-panel-header"
      {...props}
    />
  );
}

export function FrameTitle({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      className={cn('text-sm font-medium', className)}
      data-slot="frame-panel-title"
      {...props}
    />
  );
}

export function FrameDescription({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      className={cn('text-sm text-muted-foreground', className)}
      data-slot="frame-panel-description"
      {...props}
    />
  );
}

export function FrameFooter({ className, ...props }: ComponentProps<'footer'>): ReactElement {
  return (
    <footer
      className={cn(
        'flex flex-col gap-(--frame-panel-footer-gap) px-(--frame-panel-footer-px) py-(--frame-panel-footer-py)',
        className,
      )}
      data-slot="frame-panel-footer"
      {...props}
    />
  );
}

interface FrameSectionProps {
  readonly actions?: ReactNode;
  readonly children: ReactNode;
  readonly description: ReactNode;
  readonly title: string;
}

/*
 * The title names the section landmark. The actions sit at the end of the header.
 */
export function FrameSection({
  actions,
  children,
  description,
  title,
}: FrameSectionProps): ReactElement {
  const titleId = useId();

  return (
    <section aria-labelledby={titleId}>
      <Frame spacing="xs">
        <FrameHeader className="flex-row items-start justify-between gap-x-4 gap-y-2 max-sm:flex-wrap">
          <div className="flex min-w-0 flex-col">
            <FrameTitle id={titleId}>{title}</FrameTitle>
            <FrameDescription>{description}</FrameDescription>
          </div>

          {actions}
        </FrameHeader>

        {children}
      </Frame>
    </section>
  );
}
