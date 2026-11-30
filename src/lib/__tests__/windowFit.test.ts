import { afterEach, describe, expect, it, vi } from "vitest";
import { latestOnly, topFor } from "../windowFit";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("latestOnly", () => {
  it("ends on the newest size even when the first call is the slowest", async () => {
    vi.useFakeTimers();
    // What used to happen: 31 (measured mid-entrance) landed after 205.
    const delay: Record<number, number> = { 31: 50, 205: 1 };
    const landed: number[] = [];
    const send = latestOnly<number>(async (h) => {
      await new Promise((r) => setTimeout(r, delay[h]));
      landed.push(h);
    });
    send(31);
    send(205);
    await vi.runAllTimersAsync();
    expect(landed).toEqual([31, 205]);
  });

  it("skips what was overtaken while a call was running", async () => {
    const landed: number[] = [];
    const send = latestOnly<number>(async (h) => {
      await Promise.resolve();
      landed.push(h);
    });
    [1, 2, 3, 4].forEach((h) => send(h));
    await new Promise((r) => setTimeout(r, 5));
    expect(landed).toEqual([1, 4]);
  });

  it("goes on after a call that fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const landed: number[] = [];
    const send = latestOnly<number>(async (h) => {
      if (h === 1) throw new Error("no window");
      landed.push(h);
    });
    send(1);
    send(2);
    await new Promise((r) => setTimeout(r, 5));
    send(3);
    await new Promise((r) => setTimeout(r, 5));
    expect(landed).toEqual([2, 3]);
  });

  it("goes on after a call that never answers", async () => {
    vi.useFakeTimers();
    const landed: number[] = [];
    const send = latestOnly<number>(async (h) => {
      if (h === 1) await new Promise(() => {});
      landed.push(h);
    });
    send(1);
    send(2);
    await vi.runAllTimersAsync();
    expect(landed).toEqual([2]);
  });
});

describe("topFor", () => {
  it("stays at home while there is room", () => {
    expect(topFor(300, 400, 0, 1540)).toBe(300);
    expect(topFor(300, 1240, 0, 1540)).toBe(300);
  });

  it("lifts just enough to fit", () => {
    expect(topFor(1400, 300, 0, 1540)).toBe(1240);
  });

  it("never goes above the screen", () => {
    expect(topFor(300, 2000, 40, 1540)).toBe(40);
  });

  it("works on a screen above the main one", () => {
    expect(topFor(-300, 400, -1080, 0)).toBe(-400);
  });
});
