import {
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactNode,
  type RefObject,
} from "react";
import { motionOn } from "./motionOn";

/*
 * Things that go with an animation (as in Prep). React takes an element away
 * at once, so there would be nothing left to animate. This keeps it, showing
 * what it showed last, until its exit (motion.css, data-state="out") is over.
 * It can't be used from the start of the exit, so nobody waits for one.
 */

type Nothing = null | undefined | false | "" | 0;
/** "still": it was there from the start, or has come in. */
type PresenceState = "gone" | "in" | "still" | "out";

/** Longer than any exit: a window that isn't drawn plays none. */
const AT_MOST = 800;

function usePresence<T>(
  now: T | Nothing,
  ref: RefObject<HTMLElement | null>,
): { state: PresenceState; value: T | null } {
  const there = !!now;
  const last = useRef<T | null>(null);
  if (there) last.current = now as T;
  const [state, setState] = useState<PresenceState>(there ? "still" : "gone");
  // While drawing, so there is no frame in between.
  if (there && (state === "gone" || state === "out")) setState("in");
  if (!there && (state === "in" || state === "still")) {
    setState(motionOn() ? "out" : "gone");
  }

  useLayoutEffect(() => {
    if (state !== "in" && state !== "out") return;
    let current = true;
    const done = () => {
      if (!current) return;
      current = false;
      setState(state === "in" ? "still" : "gone");
    };
    const playing = ref.current?.getAnimations?.() ?? [];
    void Promise.allSettled(playing.map((a) => a.finished)).then(done);
    const timer = window.setTimeout(done, AT_MOST);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [state, ref]);

  return { state, value: there ? (now as T) : last.current };
}

type Props<T> = Omit<HTMLAttributes<HTMLDivElement>, "children"> & {
  when: T | Nothing;
  /** "pop" floats, "fold" makes room for itself, "own" has its own CSS. */
  motion: "pop" | "fold" | "own";
  /** A function gets what `when` was last, also while it goes. */
  children?: ReactNode | ((value: T) => ReactNode);
};

export function Presence<T>({
  when,
  motion,
  children,
  className = "",
  ...rest
}: Props<T>) {
  const box = useRef<HTMLDivElement>(null);
  const { state, value } = usePresence(when, box);

  // Set by hand: React 18 doesn't know `inert`.
  useLayoutEffect(() => {
    if (box.current) box.current.inert = state === "out";
  }, [state]);

  if (state === "gone") return null;
  const content = typeof children === "function" ? children(value as T) : children;
  return (
    <div
      ref={box}
      {...rest}
      className={`${className} ${motion === "own" ? "" : `fx-${motion}`}`.trim()}
      data-state={state}
    >
      {motion === "fold" ? <div className="fx-fold__in">{content}</div> : content}
    </div>
  );
}
