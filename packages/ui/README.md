# @soba/ui

> The components of the board: buttons, menus, dialogs, fields and the sidebar.

```css
@import '@soba/ui/theme.css';
```

```tsx
import { Button } from '@soba/ui/components/ui/button';
```

- They are copies of [shadcn/ui](https://ui.shadcn.com) and of the free part of [ReUI](https://reui.io), on
  [Base UI](https://base-ui.com). [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md) holds their licenses.
- `BoardIcon` shows an SF Symbol that the Mac app draws. In a browser its box stays empty.
- `theme.css` holds the scales and the shared colours. The app gives the colours of its page, its texts and its lines.
- `react-flow.css` fits React Flow to these colours. Its mark stays on the canvas.
- No component holds a text of its own. A person passes each one in.
