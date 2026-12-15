/**
 * Click handler for a real `<a href target="_blank">`. The web build lets the browser open its
 * normal tab; the desktop app sends the link to the system browser instead of a new app window.
 */
export const followExternalLink = (event: MouseEvent, url: string) => {
  if (!window.electron) return;
  event.preventDefault();
  void window.pipelab?.openExternal(url);
};
