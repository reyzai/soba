// The Mac app tells the board its state in attributes of the root element.
export function watchRootAttribute(attribute: string, onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);

  observer.observe(document.documentElement, { attributeFilter: [attribute] });

  return (): void => {
    observer.disconnect();
  };
}
