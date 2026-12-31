function toPath({ hash, pathname, search }: URL): string {
  return `${pathname}${search}${hash}`;
}

// Older versions of WebKit do not tell of a navigation before it starts.
function findNavigation(): Navigation | undefined {
  return 'navigation' in globalThis ? globalThis.navigation : undefined;
}

function findLink(event: Event): HTMLAnchorElement | undefined {
  return event
    .composedPath()
    .find(
      (part): part is HTMLAnchorElement => part instanceof HTMLAnchorElement && part.href !== '',
    );
}

function findSection(hash: string): Element | null {
  try {
    const id = decodeURIComponent(hash.slice(1));

    return document.querySelector(`#${CSS.escape(id)}`);
  } catch {
    return null;
  }
}

// The page stands at another path in the Storybook than in the app. So a path without a slash starts at the root.
function readAddress(link: HTMLAnchorElement): URL | null {
  return URL.parse(link.getAttribute('href') ?? '', `${location.origin}/`);
}

/*
 * A story shows one page alone, and the Storybook has no file at the address of another one. So the page stays, and the
 * board gets the path that a link of the app names. A router of the story keeps its own links, and a link to another
 * site is no part of the board.
 */
export function watchLinks(onLink: (path: string) => void): void {
  // The Mac app and a router can answer a press too, so this one comes after the elements of the page.
  document.addEventListener('click', (event) => {
    const link = findLink(event);

    if (link === undefined || event.defaultPrevented || link.hasAttribute('download')) {
      return;
    }

    const href = link.getAttribute('href') ?? '';

    if (href.startsWith('#')) {
      event.preventDefault();

      const section = findSection(href);

      if (section !== null) {
        section.scrollIntoView();
      } else if (href !== '#') {
        onLink(href);
      }

      return;
    }

    const address = readAddress(link);

    if (address?.origin === location.origin) {
      event.preventDefault();
      onLink(toPath(address));
    }
  });

  // A script or a form of the page can also go to another address.
  findNavigation()?.addEventListener('navigate', (event) => {
    const { destination, navigationType } = event;
    const address = URL.parse(destination.url);

    if (
      !event.cancelable ||
      destination.sameDocument ||
      navigationType === 'reload' ||
      address?.origin !== location.origin
    ) {
      return;
    }

    event.preventDefault();

    // A page can do so with no press of the person, and the board then stays where it is.
    if (navigator.userActivation.isActive) {
      onLink(toPath(address));
    }
  });
}
