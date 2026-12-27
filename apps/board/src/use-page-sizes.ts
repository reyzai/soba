import type { PageHeight } from '@soba/bridge';
import type { Dimensions } from '@xyflow/react';

import { useEffect, useEffectEvent, useRef, useState } from 'react';

import type { Canvas, CanvasCard } from './canvas.ts';
import type { PageHeights } from './page-height.ts';
import type { PageMessageEvent } from './page-messages.ts';

import { measurePages, toHeightKey } from './page-height.ts';

const NO_HEIGHTS: PageHeights = new Map();

interface PageReport {
  readonly frame: HTMLIFrameElement;
  // Null for a page of an older Storybook, which ends its load and tells no height.
  readonly height: PageHeight | null;
}

export interface PageSizes {
  readonly readPageSize: (card: CanvasCard) => Dimensions;
}

// The size of each page on the canvas: that of the screen, or at full height that of its content.
export function usePageSizes({ build, cards }: Canvas, locale: string): PageSizes {
  // A new build or another language gives other content.
  const contentKey = `${build}|${locale}`;
  const [measured, setMeasured] = useState({ contentKey, heights: NO_HEIGHTS });
  const heights = measured.contentKey === contentKey ? measured.heights : NO_HEIGHTS;

  // The last report of each page, by the name of its card. A page tells its height once, also while a person
  // holds its edge or while the full height is off.
  const reports = useRef(new Map<string, PageReport>());

  const takeReports = useEffectEvent(() => {
    const told = new Map(
      [...reports.current].flatMap(([name, { frame, height }]) =>
        frame.isConnected ? [[name, height]] : [],
      ),
    );

    setMeasured((before) => {
      const known = before.contentKey === contentKey ? before.heights : NO_HEIGHTS;
      const changed = measurePages(known, cards, told);

      return changed === known ? before : { contentKey, heights: changed };
    });
  });

  const nextFrame = useRef<number>(null);

  // A story can send its height all the time, so the canvas changes once for each frame of the screen.
  const takeReportsSoon = useEffectEvent(() => {
    const frame =
      nextFrame.current ??
      requestAnimationFrame(() => {
        nextFrame.current = null;
        takeReports();
      });

    nextFrame.current = frame;
  });

  // The cards can have the size of a report that came before.
  useEffect(() => {
    takeReportsSoon();
  });

  useEffect(() => {
    const untilUnmount = new AbortController();

    function saveReport({ frame, message }: PageMessageEvent): void {
      const name = frame.closest<HTMLElement>('[data-card-name]')?.dataset['cardName'];
      const isFirst = name !== undefined && reports.current.get(name)?.frame !== frame;

      if (name !== undefined && message.type === 'page-height') {
        reports.current.set(name, { frame, height: message });
        takeReportsSoon();
      } else if (isFirst && message.type === 'load-end') {
        reports.current.set(name, { frame, height: null });
        takeReportsSoon();
      }
    }

    globalThis.addEventListener('page-message', saveReport, { signal: untilUnmount.signal });

    return (): void => {
      untilUnmount.abort();

      if (nextFrame.current !== null) {
        cancelAnimationFrame(nextFrame.current);
        nextFrame.current = null;
      }
    };
  }, []);

  return {
    readPageSize: (card) => {
      const { height, isFullHeight, width } = card.view.viewport;
      const contentHeight = heights.get(toHeightKey(card))?.height ?? height;

      return { height: isFullHeight ? Math.max(height, contentHeight) : height, width };
    },
  };
}
