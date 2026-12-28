// The app draws these questions with macOS. Here a picture of each one stands in, and a press anywhere closes it.
export function showSheet(name: 'sheet-access' | 'sheet-allow', onClose?: () => void): void {
  const look = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  const dialog = document.createElement('dialog');
  const picture = document.createElement('img');

  picture.alt = 'A question of the Mac app';
  picture.src = `/design/sheets/${name}-${document.documentElement.dataset['appearance'] ?? look}.png`;
  picture.style.height = 'min(80vh, 560px)';
  dialog.append(picture);
  dialog.style.cssText = 'margin: auto; border-radius: 24px; overflow: hidden;';

  dialog.addEventListener('close', () => {
    dialog.remove();
    onClose?.();
  });

  dialog.addEventListener('click', () => {
    dialog.close();
  });

  document.body.append(dialog);
  dialog.showModal();
}
