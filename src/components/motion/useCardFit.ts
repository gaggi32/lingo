import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";
import {
  currentMonitor,
  getCurrentWindow,
  LogicalSize,
  PhysicalPosition,
} from "@tauri-apps/api/window";
import { latestOnly, topFor } from "../../lib/windowFit";
import { motionOn } from "./motionOn";

/** How long the card takes to glide to a new height. */
const GLIDE_MS = 240;
/** The window follows a shrinking card only once the card has settled. */
const SHRINK_AFTER_MS = GLIDE_MS + 60;

/**
 * Keeps a pop-up window as tall as its card, and lets the card glide to each
 * new height.
 *
 * `inner` holds the content at its natural height and is what gets measured,
 * so the gliding `card` around it never counts. Always `offsetHeight`: the
 * bounding box includes transforms, and measuring during an entrance once
 * made the window a thin strip.
 *
 * Returns a function that sends the size again whatever was sent before.
 * Call it on every show, so a window left wrong can't stay wrong.
 */
export function useCardFit(
  card: RefObject<HTMLElement | null>,
  inner: RefObject<HTMLElement | null>,
  { width, pad }: { width: number; pad: number },
): () => void {
  const refit = useRef<() => void>(() => {});

  useLayoutEffect(() => {
    const shell = card.current;
    const content = inner.current;
    if (!shell || !content) return;

    const win = getCurrentWindow();
    /** Where the top edge belongs, and where it was last put. */
    let home = 0;
    let placed: number | null = null;

    const push = latestOnly(async (height: number) => {
      await win.setSize(new LogicalSize(width, height));
      const [monitor, at] = await Promise.all([currentMonitor(), win.outerPosition()]);
      if (!monitor) return;
      // Somewhere else than it was put: it was dragged or placed anew.
      if (placed === null || at.y !== placed) home = at.y;
      const area = monitor.workArea;
      const y = topFor(
        home,
        Math.ceil(height * monitor.scaleFactor),
        area.position.y,
        area.position.y + area.size.height,
      );
      if (y !== at.y) await win.setPosition(new PhysicalPosition(at.x, y));
      placed = y;
    });

    let sent = 0;
    let settled = 0;
    let shrink = 0;
    let glide: Animation | null = null;

    const send = (height: number) => {
      sent = height;
      push(height);
    };

    const measure = () => {
      const borders = shell.offsetHeight - shell.clientHeight;
      const target = content.offsetHeight + borders;

      if (settled && target !== settled) {
        const from = glide?.playState === "running" ? shell.offsetHeight : settled;
        glide?.cancel();
        glide = null;
        if (motionOn() && shell.closest('[data-phase="in"]')) {
          glide = shell.animate([{ height: `${from}px` }, { height: `${target}px` }], {
            duration: GLIDE_MS,
            easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
          });
        }
      }
      settled = target;

      // Taller goes at once, so nothing is ever cut off.
      window.clearTimeout(shrink);
      const height = target + pad * 2;
      if (height > sent) send(height);
      else if (height < sent) shrink = window.setTimeout(() => send(height), SHRINK_AFTER_MS);
    };

    refit.current = () => {
      placed = null;
      sent = 0;
      measure();
    };

    const observer = new ResizeObserver(measure);
    observer.observe(content);
    measure();
    return () => {
      observer.disconnect();
      window.clearTimeout(shrink);
      glide?.cancel();
      refit.current = () => {};
    };
  }, [card, inner, width, pad]);

  return useCallback(() => refit.current(), []);
}
