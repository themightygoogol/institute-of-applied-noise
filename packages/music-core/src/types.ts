/**
 * Musical data model.
 *
 * Tick positions and durations are non-negative integers at 960 PPQ.
 * Region positions are relative to the project timeline. Note positions are
 * relative to their containing region. MIDI pitch is an integer from 0 to 127.
 * Velocity is a normalized number from 0 (silent) to 1 (maximum).
 */
export interface Note {
  readonly id: string
  /** MIDI key number, integer in [0, 127]. */
  readonly pitch: number
  /** Normalized MIDI velocity in [0, 1]. */
  readonly velocity: number
  /** Start position in integer ticks relative to the containing region. */
  readonly startTick: number
  /** Duration in integer ticks, greater than zero. */
  readonly durationTicks: number
}

/** A MIDI region positioned on the project timeline. */
export interface MidiRegion {
  readonly id: string
  readonly name: string
  /** Start position in integer ticks relative to the project timeline. */
  readonly startTick: number
  /** Duration in integer ticks, greater than zero. */
  readonly durationTicks: number
  /** Signed source-timeline offset at the visible left boundary; omitted means zero. */
  readonly sourceOffsetTicks?: number
  readonly notes: readonly Note[]
}

export interface MidiTrack {
  readonly id: string
  readonly name: string
  readonly regions: readonly MidiRegion[]
  /** Zero-based General MIDI program, omitted for legacy/unassigned tracks. */
  readonly program?: number
  /** Percussion uses a channel role, not a melodic program assignment. */
  readonly percussion?: boolean
  /** Persisted UI palette preference; omitted means automatic family colour. */
  readonly colorPreference?:
    | { readonly mode: 'auto' }
    | { readonly mode: 'manual'; readonly paletteId: string }
}

export interface Project {
  readonly id: string
  readonly name: string
  /** Constant tempo in beats per minute, greater than zero. */
  readonly bpm: number
  /** Meter numerator and power-of-two denominator, both positive integers. */
  readonly timeSignature: {
    readonly numerator: number
    readonly denominator: number
  }
  readonly tracks: readonly MidiTrack[]
}
