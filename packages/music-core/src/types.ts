/**
 * Musical data model.
 *
 * Tick positions and durations are non-negative integers at 960 PPQ.
 * Region positions are relative to the project timeline. Note positions are
 * relative to their containing region. MIDI pitch is an integer from 0 to 127.
 * Velocity is a normalized number from 0 (silent) to 1 (maximum).
 */
export interface Note {
  id: string;
  /** MIDI key number, integer in [0, 127]. */
  pitch: number;
  /** Normalized MIDI velocity in [0, 1]. */
  velocity: number;
  /** Start position in integer ticks relative to the containing region. */
  startTick: number;
  /** Duration in integer ticks, greater than zero. */
  durationTicks: number;
}

/** A MIDI region positioned on the project timeline. */
export interface MidiRegion {
  id: string;
  name: string;
  /** Start position in integer ticks relative to the project timeline. */
  startTick: number;
  /** Duration in integer ticks, greater than zero. */
  durationTicks: number;
  notes: Note[];
}

export interface MidiTrack {
  id: string;
  name: string;
  regions: MidiRegion[];
}

export interface Project {
  id: string;
  name: string;
  /** Constant tempo in beats per minute, greater than zero. */
  bpm: number;
  /** Meter numerator and power-of-two denominator, both positive integers. */
  timeSignature: {
    numerator: number;
    denominator: number;
  };
  tracks: MidiTrack[];
}
