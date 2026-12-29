import { describe, expect, it } from 'vitest'
import {
  addRegion,
  addTrack,
  createProject,
  moveRegion,
  removeRegion,
  removeTrack,
  renameRegion,
  renameTrack,
} from './editing'
import type { MidiRegion, MidiTrack, Note, Project } from './types'

const sharedNote: Note = {
  id: 'note-1',
  pitch: 60,
  velocity: 0.75,
  startTick: 120,
  durationTicks: 240,
}
const sharedRegion: MidiRegion = {
  id: 'region-1',
  name: 'Verse',
  startTick: 0,
  durationTicks: 960,
  notes: [sharedNote],
}
const firstTrack: MidiTrack = {
  id: 'track-1',
  name: 'Keys',
  regions: [sharedRegion],
}
const secondTrack: MidiTrack = { id: 'track-2', name: 'Bass', regions: [] }

function projectWithTracks(...tracks: MidiTrack[]): Project {
  return { ...createProject({ id: 'project-1', name: 'Session' }), tracks }
}

describe('createProject', () => {
  it('creates an empty project with default session settings', () => {
    const project = createProject({ id: 'project-1', name: 'Session' })

    expect(project).toEqual({
      id: 'project-1',
      name: 'Session',
      bpm: 120,
      timeSignature: { numerator: 4, denominator: 4 },
      tracks: [],
    })
  })

  it('uses supplied settings without retaining the time signature object', () => {
    const timeSignature = { numerator: 7, denominator: 8 }
    const project = createProject({
      id: 'project-1',
      name: 'Odd meter',
      bpm: 96,
      timeSignature,
    })

    expect(project.bpm).toBe(96)
    expect(project.timeSignature).toEqual(timeSignature)
    expect(project.timeSignature).not.toBe(timeSignature)
    expect(project.tracks).toEqual([])
  })

  it.each(['', '   '])('rejects an invalid project ID: %s', (id) => {
    expect(() => createProject({ id, name: 'Session' })).toThrow(TypeError)
  })

  it.each(['', '   '])('rejects an invalid project name: %s', (name) => {
    expect(() => createProject({ id: 'project-1', name })).toThrow(TypeError)
  })

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects an invalid BPM: %s',
    (bpm) => {
      expect(() =>
        createProject({ id: 'project-1', name: 'Session', bpm }),
      ).toThrow(RangeError)
    },
  )

  it.each([
    { numerator: 0, denominator: 4 },
    { numerator: 4.5, denominator: 4 },
    { numerator: 4, denominator: 0 },
    { numerator: 4, denominator: 3 },
    { numerator: 4, denominator: Number.POSITIVE_INFINITY },
  ])('rejects an invalid time signature: %o', (timeSignature) => {
    expect(() =>
      createProject({ id: 'project-1', name: 'Session', timeSignature }),
    ).toThrow(RangeError)
  })
})

describe('addTrack', () => {
  it('appends the supplied track while preserving existing project references', () => {
    const project = projectWithTracks(firstTrack)
    const nextProject = addTrack(project, secondTrack)

    expect(nextProject).not.toBe(project)
    expect(nextProject.tracks).not.toBe(project.tracks)
    expect(nextProject.tracks).toEqual([firstTrack, secondTrack])
    expect(nextProject.tracks[0]).toBe(firstTrack)
    expect(nextProject.tracks[0].regions).toBe(firstTrack.regions)
    expect(nextProject.tracks[0].regions[0]).toBe(sharedRegion)
    expect(nextProject.tracks[0].regions[0].notes).toBe(sharedRegion.notes)
    expect(nextProject.timeSignature).toBe(project.timeSignature)
    expect(project.tracks).toEqual([firstTrack])
  })

  it('rejects a duplicate track ID without changing the project', () => {
    const project = projectWithTracks(firstTrack)

    expect(() =>
      addTrack(project, { ...secondTrack, id: firstTrack.id }),
    ).toThrow(RangeError)
    expect(project.tracks).toEqual([firstTrack])
  })

  it('rejects a malformed track', () => {
    const project = projectWithTracks()

    // @ts-expect-error Exercise malformed runtime track data.
    const malformedTrack: MidiTrack = { ...firstTrack, regions: null }

    expect(() => addTrack(project, malformedTrack)).toThrow(TypeError)
  })

  it.each([
    { ...secondTrack, id: '' },
    { ...secondTrack, name: ' ' },
  ])('rejects a track with invalid identity fields: %o', (track) => {
    const project = projectWithTracks()

    expect(() => addTrack(project, track)).toThrow(TypeError)
  })
})

describe('removeTrack', () => {
  it('removes the requested track and preserves remaining track references', () => {
    const project = projectWithTracks(firstTrack, secondTrack)
    const nextProject = removeTrack(project, firstTrack.id)

    expect(nextProject).not.toBe(project)
    expect(nextProject.tracks).not.toBe(project.tracks)
    expect(nextProject.tracks).toEqual([secondTrack])
    expect(nextProject.tracks[0]).toBe(secondTrack)
    expect(project.tracks).toEqual([firstTrack, secondTrack])
  })

  it('rejects a missing track ID without changing the project', () => {
    const project = projectWithTracks(firstTrack)

    expect(() => removeTrack(project, 'missing')).toThrow(RangeError)
    expect(project.tracks).toEqual([firstTrack])
  })

  it.each(['', '   '])('rejects an invalid track ID: %s', (trackId) => {
    const project = projectWithTracks(firstTrack)

    expect(() => removeTrack(project, trackId)).toThrow(TypeError)
  })
})

describe('renameTrack', () => {
  it('renames only the requested track and preserves other references', () => {
    const project = projectWithTracks(firstTrack, secondTrack)
    const nextProject = renameTrack(project, firstTrack.id, 'Synth')

    expect(nextProject).not.toBe(project)
    expect(nextProject.tracks).not.toBe(project.tracks)
    expect(nextProject.tracks[0]).toEqual({ ...firstTrack, name: 'Synth' })
    expect(nextProject.tracks[0]).not.toBe(firstTrack)
    expect(nextProject.tracks[0].regions).toBe(firstTrack.regions)
    expect(nextProject.tracks[1]).toBe(secondTrack)
    expect(project.tracks[0]).toBe(firstTrack)
  })

  it('returns the original project when the name is unchanged', () => {
    const project = projectWithTracks(firstTrack)
    const nextProject = renameTrack(project, firstTrack.id, firstTrack.name)

    expect(nextProject).toBe(project)
  })

  it('rejects a missing track ID without changing the project', () => {
    const project = projectWithTracks(firstTrack)

    expect(() => renameTrack(project, 'missing', 'Synth')).toThrow(RangeError)
    expect(project.tracks).toEqual([firstTrack])
  })

  it.each(['', '   '])('rejects an invalid track name: %s', (name) => {
    const project = projectWithTracks(firstTrack)

    expect(() => renameTrack(project, firstTrack.id, name)).toThrow(TypeError)
  })
})

const addedRegion: MidiRegion = {
  id: 'region-2',
  name: 'Chorus',
  startTick: 480,
  durationTicks: 960,
  notes: [
    {
      id: 'note-2',
      pitch: 64,
      velocity: 0.8,
      startTick: 60,
      durationTicks: 120,
    },
  ],
}

describe('addRegion', () => {
  it('adds an overlapping region and shares unaffected project data', () => {
    const project = projectWithTracks(firstTrack, secondTrack)
    const nextProject = addRegion(project, firstTrack.id, addedRegion)

    expect(nextProject).not.toBe(project)
    expect(nextProject.tracks).not.toBe(project.tracks)
    expect(nextProject.tracks[0]).not.toBe(firstTrack)
    expect(nextProject.tracks[0].regions).not.toBe(firstTrack.regions)
    expect(nextProject.tracks[0].regions).toEqual([sharedRegion, addedRegion])
    expect(nextProject.tracks[0].regions[0]).toBe(sharedRegion)
    expect(nextProject.tracks[0].regions[0].notes).toBe(sharedRegion.notes)
    expect(nextProject.tracks[1]).toBe(secondTrack)
    expect(project.tracks[0]).toBe(firstTrack)
    expect(project.tracks[0].regions).toEqual([sharedRegion])
  })

  it('rejects a region ID already used on the addressed track', () => {
    const project = projectWithTracks(firstTrack)

    expect(() =>
      addRegion(project, firstTrack.id, {
        ...addedRegion,
        id: sharedRegion.id,
      }),
    ).toThrow(RangeError)
    expect(project.tracks[0]).toBe(firstTrack)
  })

  it('allows the same region ID on a different track', () => {
    const project = projectWithTracks(firstTrack, secondTrack)
    const region = { ...addedRegion, id: sharedRegion.id }
    const nextProject = addRegion(project, secondTrack.id, region)

    expect(nextProject.tracks[1].regions).toEqual([region])
  })

  it('rejects a missing target track', () => {
    const project = projectWithTracks(firstTrack)

    expect(() => addRegion(project, 'missing', addedRegion)).toThrow(RangeError)
  })

  it.each([
    { ...addedRegion, id: '' },
    { ...addedRegion, name: ' ' },
  ])('rejects invalid region identity fields: %o', (region) => {
    const project = projectWithTracks(firstTrack)

    expect(() => addRegion(project, firstTrack.id, region)).toThrow(TypeError)
  })

  it.each([
    { ...addedRegion, startTick: -1 },
    { ...addedRegion, startTick: 1.5 },
    { ...addedRegion, startTick: Number.MAX_SAFE_INTEGER + 1 },
  ])('rejects invalid region start ticks: %o', (region) => {
    const project = projectWithTracks(firstTrack)

    expect(() => addRegion(project, firstTrack.id, region)).toThrow(RangeError)
  })

  it.each([
    { ...addedRegion, durationTicks: 0 },
    { ...addedRegion, durationTicks: -1 },
    { ...addedRegion, durationTicks: 1.5 },
    { ...addedRegion, durationTicks: Number.MAX_SAFE_INTEGER + 1 },
  ])('rejects invalid region durations: %o', (region) => {
    const project = projectWithTracks(firstTrack)

    expect(() => addRegion(project, firstTrack.id, region)).toThrow(RangeError)
  })

  it.each([
    { ...sharedNote, id: '' },
    { ...sharedNote, pitch: -1 },
    { ...sharedNote, pitch: 127.5 },
    { ...sharedNote, pitch: 128 },
    { ...sharedNote, velocity: -0.01 },
    { ...sharedNote, velocity: Number.NaN },
    { ...sharedNote, velocity: 1.01 },
    { ...sharedNote, startTick: -1 },
    { ...sharedNote, startTick: 0.5 },
    { ...sharedNote, startTick: Number.MAX_SAFE_INTEGER + 1 },
    { ...sharedNote, durationTicks: 0 },
    { ...sharedNote, durationTicks: -1 },
    { ...sharedNote, durationTicks: 1.5 },
    { ...sharedNote, durationTicks: Number.MAX_SAFE_INTEGER + 1 },
  ])('rejects invalid nested note data: %o', (note) => {
    const project = projectWithTracks(firstTrack)

    expect(() =>
      addRegion(project, firstTrack.id, { ...addedRegion, notes: [note] }),
    ).toThrow()
  })

  it('rejects a non-array notes value', () => {
    const project = projectWithTracks(firstTrack)
    // @ts-expect-error Exercise malformed runtime region data.
    const region: MidiRegion = { ...addedRegion, notes: null }

    expect(() => addRegion(project, firstTrack.id, region)).toThrow(TypeError)
  })

  it('rejects a non-object note', () => {
    const project = projectWithTracks(firstTrack)
    // @ts-expect-error Exercise malformed runtime note data.
    const region: MidiRegion = { ...addedRegion, notes: [null] }

    expect(() => addRegion(project, firstTrack.id, region)).toThrow(TypeError)
  })
})

describe('removeRegion', () => {
  it('removes only the addressed region and preserves other references', () => {
    const project = projectWithTracks(
      { ...firstTrack, regions: [sharedRegion, addedRegion] },
      secondTrack,
    )
    const nextProject = removeRegion(project, firstTrack.id, sharedRegion.id)

    expect(nextProject).not.toBe(project)
    expect(nextProject.tracks[0]).not.toBe(project.tracks[0])
    expect(nextProject.tracks[0].regions).toEqual([addedRegion])
    expect(nextProject.tracks[0].regions[0]).toBe(addedRegion)
    expect(nextProject.tracks[1]).toBe(secondTrack)
    expect(project.tracks[0].regions).toEqual([sharedRegion, addedRegion])
  })

  it('rejects a missing track or region', () => {
    const project = projectWithTracks(firstTrack)

    expect(() => removeRegion(project, 'missing', sharedRegion.id)).toThrow(
      RangeError,
    )
    expect(() => removeRegion(project, firstTrack.id, 'missing')).toThrow(
      RangeError,
    )
  })

  it('rejects an invalid region ID', () => {
    const project = projectWithTracks(firstTrack)

    expect(() => removeRegion(project, firstTrack.id, ' ')).toThrow(TypeError)
  })
})

describe('renameRegion', () => {
  it('renames only the addressed region and preserves its notes', () => {
    const project = projectWithTracks(firstTrack, secondTrack)
    const nextProject = renameRegion(
      project,
      firstTrack.id,
      sharedRegion.id,
      'Bridge',
    )

    expect(nextProject).not.toBe(project)
    expect(nextProject.tracks[0]).not.toBe(firstTrack)
    expect(nextProject.tracks[0].regions).not.toBe(firstTrack.regions)
    expect(nextProject.tracks[0].regions[0]).not.toBe(sharedRegion)
    expect(nextProject.tracks[0].regions[0].name).toBe('Bridge')
    expect(nextProject.tracks[0].regions[0].notes).toBe(sharedRegion.notes)
    expect(nextProject.tracks[0].regions[0].notes[0]).toBe(sharedNote)
    expect(nextProject.tracks[1]).toBe(secondTrack)
    expect(project.tracks[0].regions[0]).toBe(sharedRegion)
  })

  it('returns the original project when the name is unchanged', () => {
    const project = projectWithTracks(firstTrack)

    expect(
      renameRegion(project, firstTrack.id, sharedRegion.id, sharedRegion.name),
    ).toBe(project)
  })

  it('rejects invalid names and missing targets', () => {
    const project = projectWithTracks(firstTrack)

    expect(() =>
      renameRegion(project, firstTrack.id, sharedRegion.id, ' '),
    ).toThrow(TypeError)
    expect(() =>
      renameRegion(project, 'missing', sharedRegion.id, 'Bridge'),
    ).toThrow(RangeError)
    expect(() =>
      renameRegion(project, firstTrack.id, 'missing', 'Bridge'),
    ).toThrow(RangeError)
  })
})

describe('moveRegion', () => {
  it('moves a region and preserves relative notes and unrelated references', () => {
    const project = projectWithTracks(firstTrack, secondTrack)
    const nextProject = moveRegion(
      project,
      firstTrack.id,
      sharedRegion.id,
      1440,
    )

    expect(nextProject).not.toBe(project)
    expect(nextProject.tracks[0]).not.toBe(firstTrack)
    expect(nextProject.tracks[0].regions).not.toBe(firstTrack.regions)
    expect(nextProject.tracks[0].regions[0]).not.toBe(sharedRegion)
    expect(nextProject.tracks[0].regions[0].startTick).toBe(1440)
    expect(nextProject.tracks[0].regions[0].notes).toBe(sharedRegion.notes)
    expect(nextProject.tracks[0].regions[0].notes[0]).toBe(sharedNote)
    expect(nextProject.tracks[1]).toBe(secondTrack)
    expect(project.tracks[0].regions[0]).toBe(sharedRegion)
  })

  it('returns the original project when the start tick is unchanged', () => {
    const project = projectWithTracks(firstTrack)

    expect(
      moveRegion(
        project,
        firstTrack.id,
        sharedRegion.id,
        sharedRegion.startTick,
      ),
    ).toBe(project)
  })

  it.each([
    -1,
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.MAX_SAFE_INTEGER + 1,
  ])('rejects invalid start ticks: %s', (startTick) => {
    const project = projectWithTracks(firstTrack)

    expect(() =>
      moveRegion(project, firstTrack.id, sharedRegion.id, startTick),
    ).toThrow(RangeError)
  })

  it('rejects missing targets', () => {
    const project = projectWithTracks(firstTrack)

    expect(() => moveRegion(project, 'missing', sharedRegion.id, 120)).toThrow(
      RangeError,
    )
    expect(() => moveRegion(project, firstTrack.id, 'missing', 120)).toThrow(
      RangeError,
    )
  })
})
