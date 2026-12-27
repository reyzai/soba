// Brings a row of the sidebar into view in its own list. `scrollIntoView` would also slide the two lists.
export function scrollToRow(row: Element): void {
  const list = row.closest('[data-slot=sidebar-content]');

  if (list === null) {
    return;
  }

  const { bottom, top } = row.getBoundingClientRect();
  const { bottom: listBottom, top: listTop } = list.getBoundingClientRect();

  if (top < listTop) {
    list.scrollTop -= listTop - top;
  } else if (bottom > listBottom) {
    list.scrollTop += bottom - listBottom;
  }
}
