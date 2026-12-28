# @soba/ui

> The components of the board: buttons, menus, dialogs, fields and the sidebar.

```css
@import '@soba/ui/theme.css';
```

```tsx
import { Button } from '@soba/ui/components/ui/button';
```

- They are copies of [shadcn/ui](https://ui.shadcn.com) and of the free part of [ReUI](https://reui.io), on
  [Base UI](https://base-ui.com). [`third-party-notices.json`](third-party-notices.json) holds their licenses.
- `BoardIcon` shows an SF Symbol that the Mac app draws. In a browser it shows the icon that the page sets in the
  same variable.
- `theme.css` holds the scales and the shared colours. The app gives the colours of its page, its texts and its lines.
- `react-flow.css` fits React Flow to these colours. The canvas shows no mark of it, so the settings of the board name it.
- No component holds a text of its own. A person passes each one in.
