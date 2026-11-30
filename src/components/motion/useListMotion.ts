import { useLayoutEffect, useRef, type RefObject } from "react";
import { motionOn } from "./motionOn";

/*
 * Lists that move instead of jumping: new items rise in, the ones that stay
 * glide to their new place, and one taken away leaves as a copy that can't be
 * used. Nothing waits for any of it, and a new change picks up from wherever
 * the items are on the screen.
 *
 * Items need `data-flip` (a stable key). The list must be positioned, and
 * stay mounted when empty, or its last item has nowhere to leave from.
 *
 * `scene` names what the list shows. When it changes (another folder, filter
 * or search) nothing was taken away, so nothing leaves.
 */

const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";
/** A ticked item (`data-ticked`) stays this long, so the tick is seen. */
const TICK_MS = 420;
const LEAVE_MS = 200;
/** Enough to read as one movement; a cleared list of hundreds isn't copied. */
const MOST_LEAVING = 12;

interface Place {
  el: HTMLElement;
  x: number;
  y: number;
  w: number;
  h: number;
}

function measure(box: HTMLElement): Map<string, Place> {
  const places = new Map<string, Place>();
  for (const el of Array.from(box.children) as HTMLElement[]) {
    const key = el.dataset.flip;
    // Offsets, not bounding boxes: they leave out running animations.
    if (key && el.dataset.ghost === undefined) {
      places.set(key, {
        el,
        x: el.offsetLeft,
        y: el.offsetTop,
        w: el.offsetWidth,
        h: el.offsetHeight,
      });
    }
  }
  return places;
}

/** How far an animation is holding `el` from its place right now. */
function shift(el: HTMLElement): [number, number] {
  const [x = 0, y = 0] = getComputedStyle(el).translate.split(" ").map(parseFloat);
  return [x || 0, y || 0];
}

function leave(box: HTMLElement, { el, x, y, w, h }: Place, delay: number): void {
  const ghost = el.cloneNode(true) as HTMLElement;
  ghost.dataset.ghost = "";
  ghost.inert = true;
  ghost.setAttribute("aria-hidden", "true");
  Object.assign(ghost.style, {
    position: "absolute",
    left: `${x}px`,
    top: `${y}px`,
    width: `${w}px`,
    height: `${h}px`,
    margin: "0",
    pointerEvents: "none",
  });
  box.append(ghost);
  ghost.animate(
    [
      { opacity: 1, translate: "0 0" },
      { opacity: 0, translate: "20px 0" },
    ],
    { duration: LEAVE_MS, delay, easing: "ease-in", fill: "both" },
  );
  // By the clock: animations don't finish in a window that isn't drawn.
  window.setTimeout(() => ghost.remove(), delay + LEAVE_MS);
}

export function useListMotion(ref: RefObject<HTMLElement | null>, scene: string): void {
  const last = useRef<{
    box: HTMLElement;
    scene: string;
    order: string;
    places: Map<string, Place>;
  } | null>(null);
  const moving = useRef(new WeakMap<Element, Animation>());

  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const places = measure(box);
    const order = [...places.keys()].join("\n");
    const before = last.current;
    last.current = { box, scene, order, places };
    if (before && before.box === box && before.order === order) return;
    if (!motionOn()) return;

    const known = before?.box === box ? before.places : new Map<string, Place>();
    const left =
      before?.scene === scene
        ? [...known].filter(([key]) => !places.has(key)).map(([, place]) => place)
        : [];
    const isTicked = (p: Place) => p.el.querySelector("[data-ticked]") !== null;
    const hold = left.some(isTicked) ? TICK_MS : 0;

    const play = (el: HTMLElement, frames: Keyframe[], duration: number, delay: number) => {
      moving.current.get(el)?.cancel();
      moving.current.set(
        el,
        el.animate(frames, { duration, delay, easing: EASE, fill: "backwards" }),
      );
    };

    let fresh = 0;
    for (const [key, now] of places) {
      const was = known.get(key);
      if (!was) {
        play(
          now.el,
          [
            { opacity: 0, translate: "0 10px" },
            { opacity: 1, translate: "0 0" },
          ],
          360,
          hold + Math.min(fresh++, 7) * 35,
        );
        continue;
      }
      const dx = was.x - now.x;
      const dy = was.y - now.y;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      const [sx, sy] = shift(now.el);
      play(
        now.el,
        [{ translate: `${dx + sx}px ${dy + sy}px` }, { translate: "0 0" }],
        380,
        hold,
      );
    }

    for (const place of left.slice(0, MOST_LEAVING)) {
      leave(box, place, isTicked(place) ? TICK_MS : 0);
    }
  });

  // An item that grows, or a resized window, moves items without a render
  // here. Take note of it quietly, or the next change would glide from there.
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const observer = new ResizeObserver(() => {
      if (last.current?.box === box) last.current.places = measure(box);
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [ref]);
}
