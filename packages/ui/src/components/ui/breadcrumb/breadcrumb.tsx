import type { ComponentProps, ReactElement } from 'react';

import { mergeProps } from '@base-ui/react/merge-props';
import { useRender } from '@base-ui/react/use-render';

import { cn } from '#lib/utils';

type BreadcrumbProps = ComponentProps<'nav'> & { 'aria-label': string };

export function Breadcrumb({ className, ...props }: BreadcrumbProps): ReactElement {
  return <nav data-slot="breadcrumb" {...props} className={cn(className)} />;
}

export function BreadcrumbList({ className, ...props }: ComponentProps<'ol'>): ReactElement {
  return (
    <ol
      data-slot="breadcrumb-list"
      {...props}
      className={cn(
        'flex flex-wrap items-center gap-1 text-sm wrap-break-word text-muted-foreground',
        className,
      )}
    />
  );
}

export function BreadcrumbItem({ className, ...props }: ComponentProps<'li'>): ReactElement {
  return (
    <li
      data-slot="breadcrumb-item"
      {...props}
      className={cn('inline-flex items-center gap-1', className)}
    />
  );
}

export function BreadcrumbLink({
  className,
  render,
  ...props
}: useRender.ComponentProps<'a'>): ReactElement {
  return useRender({
    defaultTagName: 'a',
    props: mergeProps<'a'>(
      { className: cn('transition-colors hover:text-foreground', className) },
      props,
    ),
    render,
    state: { slot: 'breadcrumb-link' },
  });
}

export function BreadcrumbPage({ className, ...props }: ComponentProps<'span'>): ReactElement {
  return (
    <span
      aria-current="page"
      data-slot="breadcrumb-page"
      {...props}
      className={cn('font-normal text-foreground', className)}
    />
  );
}

export function BreadcrumbSeparator({ className, ...props }: ComponentProps<'li'>): ReactElement {
  return (
    <li
      aria-hidden="true"
      data-slot="breadcrumb-separator"
      role="presentation"
      {...props}
      className={cn(className)}
    />
  );
}
