import type { JSX, ReactNode } from 'react';

import { SidebarProvider } from '@soba/ui/components/ui/sidebar';
import { startTransition, useEffect, useRef, useState } from 'react';

import { isDesktopApp } from './is-desktop-app.ts';
import { watchLayers } from './layers.ts';
import { SidebarResizer } from './sidebar-resizer.tsx';
import { SidebarToggle } from './sidebar-toggle.tsx';
import { saveSidebarWidth, showSidebarWidth, useSidebarWidth } from './sidebar-width.ts';
import { SkipButton } from './skip-button.tsx';

// Each start is a new object, because a second start turns the sidebar round and has an end of its own.
interface SidebarMotion {
  readonly kind: 'animation' | 'drag';
}

interface BoardLayoutProps {
  // The sidebar, the panel beside it, and what floats over both.
  readonly children: ReactNode;
  readonly onSkip: () => void;
}

// `sidebar-motion.css` keeps the size of the canvas while the sidebar moves.
export function BoardLayout({ children, onSkip }: BoardLayoutProps): JSX.Element {
  const wrapper = useRef<HTMLDivElement>(null);
  const draggedWidth = useRef<number>(null);
  const [isOpen, setIsOpen] = useState(true);
  const [motion, setMotion] = useState<SidebarMotion>();
  const width = useSidebarWidth();

  useEffect(watchLayers, []);

  useEffect(() => {
    const panel = wrapper.current?.querySelector('[data-slot="sidebar-inset"]');
    let isLast = true;

    if (motion?.kind === 'animation') {
      startTransition(async () => {
        const animations = panel?.getAnimations() ?? [];

        await Promise.allSettled(animations.map(async ({ finished }) => finished));

        if (isLast) {
          setMotion(undefined);
        }
      });
    }

    return (): void => {
      isLast = false;
    };
  }, [motion]);

  function startAnimation(): void {
    const isReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

    setMotion(isReduced ? undefined : { kind: 'animation' });
  }

  function saveDraggedWidth(): void {
    if (draggedWidth.current !== null) {
      saveSidebarWidth(draggedWidth.current);
      draggedWidth.current = null;
    }
  }

  function changeOpen(willOpen: boolean): void {
    // A closed sidebar has no edge, so a drag of it ends here.
    saveDraggedWidth();
    setIsOpen(willOpen);
    startAnimation();
  }

  return (
    <SidebarProvider
      className="h-svh overflow-clip"
      data-sidebar-motion={motion?.kind}
      onOpenChange={changeOpen}
      open={isOpen}
      ref={wrapper}
      style={{ '--sidebar-width': `${width}px` }}
    >
      <SkipButton onPress={onSkip} />

      {/* Beside the traffic lights, also while the sidebar is closed. The panel would carry it along. */}
      {isDesktopApp() && (
        <div className="fixed top-0 left-titlebar-start z-sidebar-edge flex h-titlebar-row items-center">
          <SidebarToggle />
        </div>
      )}

      {isOpen && (
        <SidebarResizer
          onDrag={(newWidth) => {
            if (newWidth !== (draggedWidth.current ?? width)) {
              draggedWidth.current = newWidth;
              setMotion({ kind: 'drag' });
              showSidebarWidth(newWidth);
            }
          }}
          onDragEnd={() => {
            if (draggedWidth.current !== null) {
              saveDraggedWidth();
              setMotion(undefined);
            }
          }}
          onResize={(newWidth) => {
            if (newWidth !== width) {
              startAnimation();
              saveSidebarWidth(newWidth);
            }
          }}
          width={width}
        />
      )}

      {children}
    </SidebarProvider>
  );
}
