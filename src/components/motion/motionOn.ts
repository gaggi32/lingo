/** Whether the system allows motion. Effects run from script ask first. */
export function motionOn(): boolean {
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
