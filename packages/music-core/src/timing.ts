/** Number of musical ticks in one quarter note. */
export const PPQ = 960;

function finite(value: number, name: string): void {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${name} must be finite.`);
  }
}

function nonNegative(value: number, name: string): void {
  finite(value, name);
  if (value < 0) {
    throw new RangeError(`${name} must be non-negative.`);
  }
}

function positiveBpm(bpm: number): void {
  finite(bpm, "BPM");
  if (bpm <= 0) {
    throw new RangeError("BPM must be greater than zero.");
  }
}

/** Convert non-negative quarter-note beats to the nearest integer tick. */
export function beatsToTicks(beats: number): number {
  nonNegative(beats, "Beats");
  return Math.round(beats * PPQ);
}

/** Convert non-negative integer ticks to quarter-note beats. */
export function ticksToBeats(ticks: number): number {
  nonNegative(ticks, "Ticks");
  if (!Number.isInteger(ticks)) {
    throw new RangeError("Ticks must be an integer.");
  }
  return ticks / PPQ;
}

/** Convert non-negative integer ticks to seconds at a constant BPM. */
export function ticksToSeconds(ticks: number, bpm: number): number {
  positiveBpm(bpm);
  return (ticksToBeats(ticks) * 60) / bpm;
}

/** Convert non-negative seconds to the nearest integer tick at a constant BPM. */
export function secondsToTicks(seconds: number, bpm: number): number {
  nonNegative(seconds, "Seconds");
  positiveBpm(bpm);
  return Math.round((seconds * bpm * PPQ) / 60);
}
