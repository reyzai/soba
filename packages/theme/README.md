# @soba/theme

> The colours, the fonts and the app icon that the board of Soba and its Mac app share.

The window of the Mac app shows its start page first, and the board after it. Both take the look of macOS, so
they take these values from one file.

## Usage

Import it after Tailwind, because it adds to the theme of Tailwind:

```css
@import 'tailwindcss';
@import '@soba/theme/theme.css';
```

| Part | What it holds |
| --- | --- |
| `font-sans`, `font-mono` | The fonts of macOS: SF Pro and SF Mono. The app runs on the Mac only, so no other font follows. |
| `--text`, `--text-quiet`, `--divider` | The text and the lines, in light, in dark and in high contrast. |
| `--hue`, `--tint` | The app color as an angle, and how strongly it goes into the window. 0% is neutral. |
| `--tint-window`, `--tint-panel` | What a tint of 100% makes of the window, and of the panel on it. |
| `data-tinted` on `<html>` | The accent takes the hue too. |
| `bg-swatch` | A sample of the `--hue` of its element. |
| `--accent-fill`, `--accent-ring` | The blue fill under white text, and the blue that has the contrast of a text. |
| `bg-raised`, `shadow-raised` | A raised part, such as a button, the search field or the selected row. |
| `bg-hover` | A row under the pointer. |
| `app-icon/light.png`, `app-icon/dark.png` | The icon of the app, 256 pixels wide. |

An app mixes `--tint-window` into its own grey with `color-mix`, by the share of `--tint`. This file sets the
lightness and the chroma, and a person sets only the hue and the tint. So each text keeps a contrast of 4.5.

A colour that only one of the two uses stays in that app.
