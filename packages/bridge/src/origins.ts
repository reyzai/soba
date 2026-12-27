// The pages have an origin of their own, so the browser can give them a process of their own. The page
// finds the origin of the one board it may talk to from its own address.
const PAGES_LABEL = 'pages.';

// `https://design.example.com` gives `https://pages.design.example.com`.
export function toPagesOrigin(boardOrigin: string): string {
  const { host, protocol } = new URL(boardOrigin);

  return `${protocol}//${PAGES_LABEL}${host}`;
}

// Undefined for an address that is no page of a board.
export function findBoardOrigin(pageOrigin: string): string | undefined {
  const { host, protocol } = new URL(pageOrigin);

  return host.startsWith(PAGES_LABEL)
    ? `${protocol}//${host.slice(PAGES_LABEL.length)}`
    : undefined;
}
