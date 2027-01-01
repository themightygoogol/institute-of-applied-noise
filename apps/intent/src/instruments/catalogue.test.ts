import { describe, expect, it } from 'vitest'
import {
  GM_INSTRUMENTS,
  familyForProgram,
  instrumentForProgram,
} from './catalogue'
import { TRACK_PALETTE, colorForFamily, colorForTrack } from './palette'

describe('General MIDI catalogue', () => {
  it('contains all 128 canonical zero-based programs in 16 groups of eight', () => {
    expect(GM_INSTRUMENTS).toHaveLength(16)
    expect(GM_INSTRUMENTS.flatMap((family) => family.instruments)).toHaveLength(
      128,
    )
    expect(instrumentForProgram(0)?.name).toBe('Acoustic Grand Piano')
    expect(instrumentForProgram(127)?.name).toBe('Gunshot')
    expect(familyForProgram(80)?.name).toBe('Synth Lead')
    expect(instrumentForProgram(128)).toBeUndefined()
  })

  it('uses family defaults and preserves explicit palette overrides', () => {
    expect(TRACK_PALETTE).toHaveLength(12)
    expect(colorForFamily(0).id).toBe('blue')
    expect(colorForTrack(80, false, { mode: 'auto' }).id).toBe('violet')
    expect(
      colorForTrack(80, false, { mode: 'manual', paletteId: 'rose' }).id,
    ).toBe('rose')
    expect(colorForTrack(undefined, true, { mode: 'auto' }).id).toBe(
      'terracotta',
    )
  })
})
