type OldDocument = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
type OldElement = HTMLElement & { webkitRequestFullscreen?: () => void };

export const FULLSCREEN_EVENTS = ['fullscreenchange', 'webkitfullscreenchange'] as const;

export const isFullscreen = (): boolean => Boolean(document.fullscreenElement ?? (document as OldDocument).webkitFullscreenElement);

/** The whole page goes full screen, so messages and wallet windows still show over the game. Needs a recent click. */
export async function enterFullscreen(): Promise<boolean> {
  if (isFullscreen()) return true;
  const page = document.documentElement as OldElement;
  try {
    if (page.requestFullscreen) await page.requestFullscreen({ navigationUI: 'hide' });
    else if (page.webkitRequestFullscreen) page.webkitRequestFullscreen();
    else return false;
  } catch {
    return false;
  }
  // Where the browser allows it, Esc pauses the game instead of closing full screen; holding it still leaves
  const { keyboard } = navigator as Navigator & { keyboard?: { lock?: (keys: string[]) => Promise<void> } };
  void keyboard?.lock?.(['Escape']).catch(() => undefined);
  return true;
}

export async function leaveFullscreen(): Promise<void> {
  if (!isFullscreen()) return;
  try {
    if (document.exitFullscreen) await document.exitFullscreen();
    else (document as OldDocument).webkitExitFullscreen?.();
  } catch {
    // Already closed
  }
}

/** Calls back on every change; returns the clean-up. */
export function watchFullscreen(changed: (on: boolean) => void): () => void {
  const tell = () => changed(isFullscreen());
  FULLSCREEN_EVENTS.forEach((e) => document.addEventListener(e, tell));
  return () => FULLSCREEN_EVENTS.forEach((e) => document.removeEventListener(e, tell));
}
