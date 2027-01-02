import { describe, it, expect } from 'vitest'
import type { Project, MidiRegion } from '@ian/music-core'
import { compileScore } from './score'

const note = {
  id: 'n',
  pitch: 60,
  startTick: 40,
  durationTicks: 80,
  velocity: 0.75,
}
const region: MidiRegion = {
  id: 'r',
  name: 'Clip',
  startTick: 480,
  durationTicks: 100,
  notes: [note],
}
const project: Project = {
  id: 'p',
  name: 'Test',
  timeSignature: { numerator: 4, denominator: 4 },
  bpm: 120,
  tracks: [{ id: 't', name: 'A', program: 42, regions: [region] }],
}

describe('playable source windows', () => {
  it.each([
    [0, 520, 580],
    [60, 480, 540],
    [-30, 550, 580],
    [45, 480, 555],
  ])(
    'clips both boundaries at signed offset %i',
    (sourceOffsetTicks, start, end) => {
      const input = {
        ...project,
        tracks: [
          { ...project.tracks[0], regions: [{ ...region, sourceOffsetTicks }] },
        ],
      }
      const copy = structuredClone(input)
      const score = compileScore(input)

      expect(score.notes).toMatchObject([
        {
          start,
          end,
          pitch: 60,
          velocity: 0.75,
          program: 42,
          percussion: false,
        },
      ])
      expect(score.endTick).toBe(580)
      expect(score.secondsPerTick * 960).toBeCloseTo(0.5)
      expect(input).toEqual(copy)
    },
  )

  it('excludes silent events and notes touching only the outside of an edge', () => {
    const regions = [
      { ...region, sourceOffsetTicks: 120 },
      { ...region, id: 'r2', sourceOffsetTicks: -60 },
      { ...region, id: 'r3', notes: [{ ...note, velocity: 0 }] },
    ]
    const score = compileScore({
      ...project,
      tracks: [{ ...project.tracks[0], regions }],
    })

    expect(score.notes).toEqual([])
    expect(score.endTick).toBe(580)
  })

  it('keeps unisons distinct and deterministically orders simultaneous percussion and melody', () => {
    const tracks = [
      ...project.tracks,
      {
        id: 'd',
        name: 'Kit',
        percussion: true,
        regions: [
          { ...region, notes: [note, { ...note, id: 'kick', pitch: 36 }] },
        ],
      },
    ]
    const score = compileScore({ ...project, tracks })
    const reversed = compileScore({ ...project, tracks: [...tracks].reverse() })

    expect(score).toEqual(reversed)
    expect(score.notes.map((note) => note.pitch)).toEqual([36, 60, 60])
    expect(new Set(score.notes.map((note) => note.id)).size).toBe(3)
    expect(score.notes[0]).toMatchObject({ percussion: true, trackId: 'd' })
  })
})
