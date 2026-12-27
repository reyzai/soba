import type { VariantProps } from 'class-variance-authority';
import type { ComponentProps, ReactElement } from 'react';

import { mergeProps } from '@base-ui/react/merge-props';
import { useRender } from '@base-ui/react/use-render';

import { Tooltip, TooltipContent, TooltipTrigger } from '#components/ui/tooltip';
import { cn } from '#lib/utils';

import { useSidebar } from './sidebar-context';
import { sidebarMenuButtonVariants } from './sidebar-variants';

type SidebarMenuButtonProps = useRender.ComponentProps<'button'> &
  VariantProps<typeof sidebarMenuButtonVariants> & {
    readonly isActive?: boolean;
    readonly tooltip?: ComponentProps<typeof TooltipContent>;
  };

export function SidebarGroup({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-sidebar="group"
      data-slot="sidebar-group"
      {...props}
      className={cn('relative flex w-full min-w-0 flex-col px-2 py-1', className)}
    />
  );
}

export function SidebarGroupLabel({
  className,
  render,
  ...props
}: useRender.ComponentProps<'div'>): ReactElement {
  const labelClassName = cn(
    'flex h-8 shrink-0 items-center rounded-md px-2 text-xs font-medium text-sidebar-foreground ring-sidebar-ring outline-hidden transition-margin-opacity duration-200 ease-linear',
    'group-data-[collapsible=icon]:-mt-8 group-data-[collapsible=icon]:opacity-0 focus-visible:ring-2 [&>svg]:size-4 [&>svg]:shrink-0',
    className,
  );

  return useRender({
    defaultTagName: 'div',
    props: mergeProps<'div'>({ className: labelClassName }, props),
    render,
    state: { sidebar: 'group-label', slot: 'sidebar-group-label' },
  });
}

export function SidebarGroupContent({ className, ...props }: ComponentProps<'div'>): ReactElement {
  return (
    <div
      data-sidebar="group-content"
      data-slot="sidebar-group-content"
      {...props}
      className={cn('w-full text-sm', className)}
    />
  );
}

export function SidebarMenu({ className, ...props }: ComponentProps<'ul'>): ReactElement {
  return (
    <ul
      data-sidebar="menu"
      data-slot="sidebar-menu"
      {...props}
      className={cn('flex w-full min-w-0 flex-col gap-px', className)}
    />
  );
}

export function SidebarMenuItem({ className, ...props }: ComponentProps<'li'>): ReactElement {
  return (
    <li
      data-sidebar="menu-item"
      data-slot="sidebar-menu-item"
      {...props}
      className={cn('group/menu-item relative', className)}
    />
  );
}

// The tooltip shows only while the sidebar is collapsed to icons, unless `tooltip.hidden` says otherwise.
export function SidebarMenuButton({
  className,
  isActive = false,
  render,
  size = 'default',
  tooltip,
  ...props
}: SidebarMenuButtonProps): ReactElement {
  const { isMobile, state } = useSidebar();
  const buttonClassName = cn(sidebarMenuButtonVariants({ size }), className);

  const button = useRender({
    defaultTagName: 'button',
    props: mergeProps<'button'>({ className: buttonClassName }, props),
    render: tooltip === undefined ? render : <TooltipTrigger render={render} />,
    state: { active: isActive, sidebar: 'menu-button', size, slot: 'sidebar-menu-button' },
  });

  if (tooltip === undefined) {
    return button;
  }

  return (
    <Tooltip>
      {button}

      <TooltipContent
        align="center"
        hidden={state !== 'collapsed' || isMobile}
        side="right"
        {...tooltip}
      />
    </Tooltip>
  );
}
