import { useCallback, useEffect, useRef, useState, type AnimationEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

/** "gone": nothing drawn, the window may be hidden. */
export type Phase = "gone" | "in" | "out";

/** Getting ready may never keep the card from showing for longer than this. */
const READY_MS = 250;

interface Names {
  /** Rust has shown the window, with the card not drawn yet. */
  open: string;
  /** Rust wants it gone; the payload numbers this close. */
  close: string;
  /** Command: the exit has played, the window can hide. */
  closed: string;
  /** Command: is it meant to be open? */
  isOpen: string;
}

/**
 * Showing and hiding a pop-up, animated in the page instead of by the system.
 *
 * Rust shows the window before anything is drawn, `prepare` gets the content
 * ready, and only then the card comes in. Closing plays the exit and hides
 * the window once an empty frame has been painted, so every show starts from
 * nothing: a window shown on its old frame is what flickers.
 */
export function usePopPhase<T>(
  names: Names,
  prepare: (payload: T | null) => void | Promise<void>,
): { phase: Phase; onAnimationEnd: (e: AnimationEvent<HTMLElement>) => void } {
  const [phase, setPhase] = useState<Phase>("gone");
  /** Counts opens and closes; one that isn't the newest has nothing to say. */
  const turn = useRef(0);
  /** The close being played, 0 when none. */
  const closing = useRef(0);
  const prepareNow = useRef(prepare);
  prepareNow.current = prepare;
  const { open, close, closed, isOpen } = names;

  // Subscribed once: subscribing again leaves a gap in which an open is lost.
  useEffect(() => {
    let live = true;

    const show = async (payload: T | null) => {
      const mine = ++turn.current;
      closing.current = 0;
      try {
        await Promise.race([
          prepareNow.current(payload),
          new Promise((done) => setTimeout(done, READY_MS)),
        ]);
      } catch (err) {
        console.error("Could not get the pop-up ready:", err);
      }
      if (live && mine === turn.current) setPhase("in");
    };

    const subscribed = Promise.all([
      listen<T>(open, (e) => void show(e.payload)),
      listen<number>(close, (e) => {
        turn.current++;
        closing.current = e.payload;
        // Not drawn yet: nothing to play, Rust hides it by itself.
        setPhase((p) => (p === "in" ? "out" : p));
      }),
    ]);

    // Loaded after the hotkey had already opened it.
    void subscribed
      .then(() => invoke<boolean>(isOpen))
      .then((already) => {
        if (live && already && turn.current === 0) void show(null);
      })
      .catch(() => {});

    return () => {
      live = false;
      void subscribed.then((offs) => offs.forEach((off) => off()));
    };
  }, [open, close, isOpen]);

  const onAnimationEnd = useCallback(
    (e: AnimationEvent<HTMLElement>) => {
      if (e.target !== e.currentTarget || e.animationName !== "card-out") return;
      const gen = closing.current;
      if (!gen) return;
      // Two frames, so the empty one has reached the screen.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (closing.current === gen) void invoke(closed, { gen }).catch(() => {});
        }),
      );
    },
    [closed],
  );

  return { phase, onAnimationEnd };
}
