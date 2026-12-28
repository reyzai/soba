// What a computed style gives for an element without a colour.
const TRANSPARENT = 'rgba(0, 0, 0, 0)';

function hasBackground(element: Element): boolean {
  const { backgroundColor, backgroundImage } = getComputedStyle(element);

  return backgroundColor !== TRANSPARENT || backgroundImage !== 'none';
}

// Safari shows what stands behind a frame through a page without a background, and the board can be
// dark there. `Canvas` is the colour that the page has in a tab of its own.
export function fillBackground({ body, documentElement }: Document): void {
  if (!hasBackground(documentElement) && !hasBackground(body)) {
    documentElement.style.backgroundColor = 'Canvas';
  }
}
