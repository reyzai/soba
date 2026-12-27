import { useState } from 'react';

import type { View, ViewChoices } from './view.ts';

import { readSize } from './place.ts';
import { findLeader } from './room-state.ts';
import { useRoom } from './room.ts';
import { parseSizeName } from './screen-size.ts';
import { useSizeAddress } from './use-size-address.ts';
import { useSystemTheme } from './use-system-theme.ts';
import { readViewChoices, saveViewChoices, toView } from './view.ts';

interface ViewState {
  readonly changeView: (change: Partial<View>) => void;
  readonly resetView: () => void;
  readonly view: View;
}

// The view of the followed person. The place of that person is new many times a second, so each part
// comes alone and renders only when it changes. The size comes as its name, because each place has a new object.
function useLeaderView(): ViewChoices {
  const sizeName = useRoom((room) => findLeader(room)?.place?.view.viewport.name);

  return {
    locale: useRoom((room) => findLeader(room)?.place?.view.locale),
    theme: useRoom((room) => findLeader(room)?.place?.view.theme),
    viewport: sizeName === undefined ? undefined : parseSizeName(sizeName),
  };
}

// The size in the address wins over the saved one.
function readFirstChoices(): ViewChoices {
  const saved = readViewChoices();

  return { ...saved, viewport: readSize() ?? saved.viewport };
}

export function useView(): ViewState {
  const [choices, setChoices] = useState(readFirstChoices);
  const { locale, theme, viewport } = useLeaderView();
  const own = toView(choices, useSystemTheme());

  function saveChoices(changed: ViewChoices): void {
    saveViewChoices(changed);
    setChoices(changed);
  }

  function changeView(change: Partial<View>): void {
    saveChoices({ ...choices, ...change });
  }

  const view = {
    locale: locale ?? own.locale,
    theme: theme ?? own.theme,
    viewport: viewport ?? own.viewport,
  };

  useSizeAddress(view.viewport, (visited) => {
    changeView({ viewport: visited });
  });

  return {
    changeView,
    resetView: () => {
      saveChoices({});
    },
    view,
  };
}
