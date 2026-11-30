/**
 * The rules behind a pop-up window that is as tall as its card, kept free of
 * Tauri so they can be tested.
 */

/** Longest one resize may hold up the next. */
const STUCK_MS = 1000;

/**
 * Runs `task` one call at a time, always ending on the newest value.
 *
 * Window calls are asynchronous and may land in any order: two sizes sent
 * side by side could end on the older one, which left the pop-up cut off.
 */
export function latestOnly<T>(task: (value: T) => Promise<void>): (value: T) => void {
  let busy = false;
  let next: { value: T } | null = null;
  return (value) => {
    next = { value };
    if (busy) return;
    busy = true;
    void (async () => {
      while (next) {
        const { value: current } = next;
        next = null;
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          await Promise.race([
            task(current),
            new Promise<void>((done) => {
              timer = setTimeout(done, STUCK_MS);
            }),
          ]);
        } catch (err) {
          console.error("Could not size the window:", err);
        } finally {
          clearTimeout(timer);
        }
      }
      busy = false;
    })();
  };
}

/**
 * The top edge for a window `height` tall that belongs at `home`: lifted just
 * enough to stay above `bottom`, never past `top`. All in physical pixels.
 */
export function topFor(home: number, height: number, top: number, bottom: number): number {
  return home + height <= bottom ? home : Math.max(top, bottom - height);
}
