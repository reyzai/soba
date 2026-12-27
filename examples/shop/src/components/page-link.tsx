import type { JSX, ReactNode } from 'react';

interface PageLinkProps {
  readonly children: ReactNode;
  readonly className?: string;
  readonly page: 'cart' | 'order' | 'orders' | 'product' | 'products';
}

// A story shows one page alone, so a press on a link stays there.
export function PageLink({ children, className, page }: PageLinkProps): JSX.Element {
  return (
    <a className={className} href={`#${page}`}>
      {children}
    </a>
  );
}
