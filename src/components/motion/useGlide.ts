import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";

/**
 * One highlight that glides to the chosen item, instead of every item
 * switching its own on and off. Put `mark` (class `fx-mark`) first inside
 * `box` (positioned) and `data-on="true"` on the chosen item.
 */
export function useGlide<B extends HTMLElement>(): {
  box: RefObject<B>;
  mark: RefObject<HTMLSpanElement>;
} {
  const box = useRef<B>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const shown = useRef(false);

  const place = useCallback((glide: boolean) => {
    const b = box.current;
    const m = mark.current;
    if (!b || !m) return;
    const on = b.querySelector<HTMLElement>('[data-on="true"]');
    if (!on) {
      m.style.opacity = "0";
      shown.current = false;
      return;
    }
    const from = b.getBoundingClientRect();
    const to = on.getBoundingClientRect();
    // From nowhere it appears in place; only between two items it glides.
    m.style.transitionDuration = glide && shown.current ? "" : "0s";
    m.style.translate = `${to.left - from.left - b.clientLeft + b.scrollLeft}px ${
      to.top - from.top - b.clientTop + b.scrollTop
    }px`;
    m.style.width = `${on.offsetWidth}px`;
    m.style.height = `${on.offsetHeight}px`;
    m.style.opacity = "1";
    shown.current = true;
  }, []);

  useLayoutEffect(() => place(true));

  useLayoutEffect(() => {
    if (!box.current) return;
    let first = true;
    const observer = new ResizeObserver(() => {
      // It always reports once on its own, which must not cut a glide short.
      if (!first) place(false);
      first = false;
    });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [place]);

  return { box, mark };
}
