/**
 * Runs in the page of the window before the page's own code. The CSS rules stay out of the page's own
 * styles, and no Content Security Policy of a page refuses them. A board asks for the symbols of its pages
 * with the event `add-symbols`. A name that macOS does not have gets no variable.
 * Each new name costs a drawing and a rule, so a page can add only so many.
 *
 * @param {string} symbolRule The CSS rule with a variable per symbol.
 * @param {(name: string, onDraw: (picture: string | null) => void) => void} drawSymbol Calls the app.
 * @returns {void}
 */
export function addSymbols(symbolRule, drawSymbol) {
  const MOST_NAMES = 500;

  /** @type {Set<string>} */
  const addedNames = new Set();
  const styleSheet = new CSSStyleSheet();

  styleSheet.insertRule(symbolRule);
  document.adoptedStyleSheets.push(styleSheet);

  /** @param {string} name The name in SF Symbols. */
  function addSymbol(name) {
    if (addedNames.has(name) || addedNames.size === MOST_NAMES) {
      return;
    }

    addedNames.add(name);

    drawSymbol(name, (picture) => {
      if (picture !== null) {
        styleSheet.insertRule(`:root{--symbol-${name.replaceAll('.', '-')}:${picture}}`);
      }
    });
  }

  globalThis.addEventListener('add-symbols', (event) => {
    /** @type {unknown} */
    const names = event instanceof CustomEvent ? event.detail : null;

    for (const name of Array.isArray(names) ? names : []) {
      addSymbol(String(name));
    }
  });
}
