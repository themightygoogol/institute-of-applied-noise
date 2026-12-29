import { describe, expect, it } from "vitest";
import {
  PPQ,
  beatsToTicks,
  secondsToTicks,
  ticksToBeats,
  ticksToSeconds,
} from "./timing";

describe("timing conversions", () => {
  it("uses 960 ticks per quarter note and rounds beat positions", () => {
    expect(PPQ).toBe(960);
    expect(beatsToTicks(1)).toBe(960);
    expect(beatsToTicks(0.5)).toBe(480);
    expect(beatsToTicks(1 / 3)).toBe(320);
    expect(beatsToTicks(0.0006)).toBe(1);
    expect(beatsToTicks(0.0004)).toBe(0);
  });

  it("converts integer ticks to beats", () => {
    expect(ticksToBeats(480)).toBe(0.5);
    expect(ticksToBeats(960)).toBe(1);
  });

  it("converts ticks and seconds at a constant tempo", () => {
    expect(ticksToSeconds(960, 120)).toBe(0.5);
    expect(secondsToTicks(0.5, 120)).toBe(960);
    expect(secondsToTicks(0.25, 120)).toBe(480);
  });

  it("round-trips integer ticks within the supported numeric range", () => {
    for (const bpm of [40, 90, 120, 240]) {
      for (const ticks of [0, 1, 137, 480, 960, 123456]) {
        expect(secondsToTicks(ticksToSeconds(ticks, bpm), bpm)).toBe(ticks);
      }
    }
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -1])(
    "rejects invalid beat values: %s",
    (value) => {
      expect(() => beatsToTicks(value)).toThrow(RangeError);
    },
  );

  it.each([1.5, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects invalid ticks: %s",
    (value) => {
      expect(() => ticksToBeats(value)).toThrow(RangeError);
    },
  );

  it.each([-0.1, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects invalid seconds: %s",
    (value) => {
      expect(() => secondsToTicks(value, 120)).toThrow(RangeError);
    },
  );

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects invalid tempo: %s",
    (bpm) => {
      expect(() => ticksToSeconds(960, bpm)).toThrow(RangeError);
      expect(() => secondsToTicks(1, bpm)).toThrow(RangeError);
    },
  );
});
