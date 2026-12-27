import type { VariantProps } from 'class-variance-authority';
import type { ComponentProps, ReactElement } from 'react';

import { mergeProps } from '@base-ui/react/merge-props';
import { useRender } from '@base-ui/react/use-render';

import { Separator } from '#components/ui/separator';
import { cn } from '#lib/utils';

import { itemMediaVariants, itemVariants } from './item-variants';

type ItemProps = useRender.ComponentProps<'div'> & VariantProps<typeof itemVariants>;
type ItemMediaProps = ComponentProps<'div'> & VariantProps<typeof itemMediaVariants>;

/*
 * A `ul`, so each item in it renders as an `li` through its `render` prop. Only a small item
 * narrows the gap: a small avatar or switch inside a row has the same `data-size`.
 */
export function ItemGroup({ className, ...props }: ComponentProps<'ul'>): ReactElement {
  return (
    <ul
      data-slot="item-group"
      {...props}
      className={cn(
        'group/item-group flex w-full flex-col gap-4 has-data-[size=xs]:gap-2 has-[[data-slot=item][data-size=sm]]:gap-2.5',
        className,
      )}
    />
  );
}

export function ItemSeparator({
  className,
  ...props
}: ComponentProps<typeof Separator>): ReactElement {
  return (
    <Separator
      data-slot="item-separator"
      orientation="horizontal"
      {...props}
      className={cn('my-2', className)}
    />
  );
}

export function Item({
  className,
  render,
  size = 'default',
  variant = 'default',
  ...props
}: ItemProps): ReactElement {
  const classes = cn(itemVariants({ className, size, variant }));

  return useRender({
    defaultTagName: 'div',
    props: mergeProps<'div'>({ className: classes }, props),
    render,
    state: { size, slot: 'item', variant },
  });
}

export function ItemMedia({
  className,
  variant = 'default',
  ...props
}: ItemMediaProps): ReactElement {
  return (
    <div
      data-slot="item-media"
      {...props}
      className={cn(itemMediaVariants({ className, variant }))}
      data-variant={variant}
    />
  );
}

export function ItemContent({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-slot="item-content"
      {...props}
      className={cn('flex flex-1 flex-col [&+[data-slot=item-content]]:flex-none', className)}
    />
  );
}

export function ItemTitle({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-slot="item-title"
      {...props}
      className={cn(
        'flex w-fit items-center gap-2 overflow-hidden text-sm font-medium underline-offset-4',
        className,
      )}
    />
  );
}

export function ItemDescription({ className, ...props }: ComponentProps<'p'>): ReactElement {
  return (
    <p
      data-slot="item-description"
      {...props}
      className={cn(
        'line-clamp-2 text-left text-sm font-normal text-balance text-muted-foreground group-data-[size=xs]/item:text-xs',
        '[&>a]:underline [&>a]:underline-offset-4 [&>a:hover]:text-primary',
        className,
      )}
    />
  );
}

export function ItemActions({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div data-slot="item-actions" {...props} className={cn('flex items-center gap-2', className)} />
  );
}

export function ItemHeader({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-slot="item-header"
      {...props}
      className={cn('flex min-w-0 basis-full items-center justify-between gap-2', className)}
    />
  );
}

export function ItemFooter({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-slot="item-footer"
      {...props}
      className={cn('flex basis-full items-center justify-between gap-2', className)}
    />
  );
}
