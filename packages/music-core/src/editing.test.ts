import { describe, expect, it } from 'vitest'
import {
  addNote,
  addRegion,
  addTrack,
  createProject,
  moveNote,
  moveRegion,
  removeNote,
  removeRegion,
  removeTrack,
  resizeNote,
  renameRegion,
  renameTrack,
  updateNotePitch,
  updateNoteVelocity,
  updateTrack,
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
const otherNote: Note = {
  id: 'note-2',
  pitch: 64,
  velocity: 0.5,
  startTick: 360,
  durationTicks: 120,
}

function projectWithTracks(...tracks: MidiTrack[]): Project {
  return { ...createProject({ id: 'project-1', name: 'Session' }), tracks }
}

function projectWithRegionNotes(notes: readonly Note[] = [sharedNote]) {
  const region: MidiRegion = { ...sharedRegion, notes }
  const track: MidiTrack = { ...firstTrack, regions: [region] }
  return { project: projectWithTracks(track, secondTrack), track, region }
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

describe('track configuration', () => {
  it('preserves existing unassigned tracks and validates zero-based MIDI programs', () => {
    const project = projectWithTracks(firstTrack)
    const assigned = updateTrack(project, {
      ...firstTrack,
      program: 80,
      colorPreference: { mode: 'manual', paletteId: 'violet' },
    })

    expect(assigned.tracks[0]?.program).toBe(80)
    expect(assigned.tracks[0]?.colorPreference).toEqual({
      mode: 'manual',
      paletteId: 'violet',
    })
    expect(() => updateTrack(project, { ...firstTrack, program: 128 })).toThrow(
      RangeError,
    )
    expect(() =>
      updateTrack(project, { ...firstTrack, percussion: true, program: 0 }),
    ).toThrow(RangeError)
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

  it('supports signed source offsets and rejects non-integer or unsafe values', () => {
    const project = projectWithTracks(firstTrack)
    const extended = addRegion(project, firstTrack.id, {
      ...addedRegion,
      sourceOffsetTicks: -240,
    })

    expect(extended.tracks[0].regions[1]?.sourceOffsetTicks).toBe(-240)
    for (const sourceOffsetTicks of [1.5, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() =>
        addRegion(project, firstTrack.id, {
          ...addedRegion,
          sourceOffsetTicks,
        }),
      ).toThrow(RangeError)
    }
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

describe('addNote', () => {
  it('appends a note while sharing all unaffected data', () => {
    const { project, track, region } = projectWithRegionNotes()
    const nextProject = addNote(project, track.id, region.id, otherNote)

    expect(nextProject).not.toBe(project)
    expect(nextProject.tracks).not.toBe(project.tracks)
    expect(nextProject.tracks[0]).not.toBe(track)
    expect(nextProject.tracks[0].regions).not.toBe(track.regions)
    expect(nextProject.tracks[0].regions[0]).not.toBe(region)
    expect(nextProject.tracks[0].regions[0].notes).toEqual([
      sharedNote,
      otherNote,
    ])
    expect(nextProject.tracks[0].regions[0].notes[0]).toBe(sharedNote)
    expect(nextProject.tracks[0].regions[0].notes[1]).toBe(otherNote)
    expect(nextProject.tracks[1]).toBe(secondTrack)
    expect(project.tracks[0].regions[0].notes).toEqual([sharedNote])
  })

  it('enforces note ID uniqueness within a region', () => {
    const { project, track, region } = projectWithRegionNotes()

    expect(() =>
      addNote(project, track.id, region.id, {
        ...otherNote,
        id: sharedNote.id,
      }),
    ).toThrow(RangeError)
    expect(project.tracks[0].regions[0].notes).toEqual([sharedNote])
  })

  it('allows the same note ID in a different region', () => {
    const otherRegion: MidiRegion = {
      ...sharedRegion,
      id: 'region-2',
      notes: [],
    }
    const track: MidiTrack = {
      ...firstTrack,
      regions: [sharedRegion, otherRegion],
    }
    const project = projectWithTracks(track)
    const nextProject = addNote(project, track.id, otherRegion.id, sharedNote)

    expect(nextProject.tracks[0].regions[0]).toBe(sharedRegion)
    expect(nextProject.tracks[0].regions[1].notes).toEqual([sharedNote])
  })

  it('rejects missing target IDs and invalid address values', () => {
    const { project, track, region } = projectWithRegionNotes()

    expect(() => addNote(project, 'missing', region.id, otherNote)).toThrow(
      RangeError,
    )
    expect(() => addNote(project, track.id, 'missing', otherNote)).toThrow(
      RangeError,
    )
    expect(() => addNote(project, ' ', region.id, otherNote)).toThrow(TypeError)
    expect(() => addNote(project, track.id, ' ', otherNote)).toThrow(TypeError)
  })

  it('rejects invalid note IDs and musical values', () => {
    const { project, track, region } = projectWithRegionNotes()

    expect(() =>
      addNote(project, track.id, region.id, { ...otherNote, id: ' ' }),
    ).toThrow(TypeError)
    for (const note of [
      { ...otherNote, pitch: -1 },
      { ...otherNote, pitch: 127.5 },
      { ...otherNote, pitch: 128 },
      { ...otherNote, pitch: Number.NaN },
      { ...otherNote, velocity: -0.01 },
      { ...otherNote, velocity: 1.01 },
      { ...otherNote, velocity: Number.NaN },
      { ...otherNote, velocity: Number.POSITIVE_INFINITY },
      { ...otherNote, startTick: -1 },
      { ...otherNote, startTick: 1.5 },
      { ...otherNote, startTick: Number.MAX_SAFE_INTEGER + 1 },
      { ...otherNote, durationTicks: 0 },
      { ...otherNote, durationTicks: -1 },
      { ...otherNote, durationTicks: 1.5 },
      { ...otherNote, durationTicks: Number.MAX_SAFE_INTEGER + 1 },
    ]) {
      expect(() => addNote(project, track.id, region.id, note)).toThrow(
        RangeError,
      )
    }
  })

  it('rejects note end tick overflow', () => {
    const { project, track, region } = projectWithRegionNotes()
    const note: Note = {
      ...otherNote,
      startTick: Number.MAX_SAFE_INTEGER,
      durationTicks: 1,
    }

    expect(() => addNote(project, track.id, region.id, note)).toThrow(
      RangeError,
    )
  })

  it('allows notes to extend beyond the region duration without changing the region', () => {
    const { project, track, region } = projectWithRegionNotes()
    const note: Note = { ...otherNote, startTick: 900, durationTicks: 300 }
    const nextProject = addNote(project, track.id, region.id, note)

    expect(nextProject.tracks[0].regions[0].durationTicks).toBe(
      region.durationTicks,
    )
    expect(nextProject.tracks[0].regions[0].notes[1]).toBe(note)
  })

  it('rejects a non-object note', () => {
    const { project, track, region } = projectWithRegionNotes()

    // @ts-expect-error Exercise malformed runtime note data.
    expect(() => addNote(project, track.id, region.id, null)).toThrow(TypeError)
  })
})

describe('removeNote', () => {
  it('removes the requested note and preserves unaffected references', () => {
    const { project, track, region } = projectWithRegionNotes([
      sharedNote,
      otherNote,
    ])
    const nextProject = removeNote(project, track.id, region.id, sharedNote.id)

    expect(nextProject).not.toBe(project)
    expect(nextProject.tracks[0]).not.toBe(track)
    expect(nextProject.tracks[0].regions[0]).not.toBe(region)
    expect(nextProject.tracks[0].regions[0].notes).not.toBe(region.notes)
    expect(nextProject.tracks[0].regions[0].notes).toEqual([otherNote])
    expect(nextProject.tracks[0].regions[0].notes[0]).toBe(otherNote)
    expect(nextProject.tracks[1]).toBe(secondTrack)
    expect(project.tracks[0].regions[0].notes).toEqual([sharedNote, otherNote])
  })

  it('rejects missing tracks, regions and notes', () => {
    const { project, track, region } = projectWithRegionNotes()

    expect(() =>
      removeNote(project, 'missing', region.id, sharedNote.id),
    ).toThrow(RangeError)
    expect(() =>
      removeNote(project, track.id, 'missing', sharedNote.id),
    ).toThrow(RangeError)
    expect(() => removeNote(project, track.id, region.id, 'missing')).toThrow(
      RangeError,
    )
  })

  it('rejects blank note IDs', () => {
    const { project, track, region } = projectWithRegionNotes()

    expect(() => removeNote(project, track.id, region.id, ' ')).toThrow(
      TypeError,
    )
  })
})

describe('moveNote', () => {
  it('moves a note within its region and preserves unrelated values', () => {
    const { project, track, region } = projectWithRegionNotes([
      sharedNote,
      otherNote,
    ])
    const nextProject = moveNote(
      project,
      track.id,
      region.id,
      sharedNote.id,
      360,
    )
    const movedNote = nextProject.tracks[0].regions[0].notes[0]

    expect(nextProject).not.toBe(project)
    expect(nextProject.tracks[0]).not.toBe(track)
    expect(nextProject.tracks[0].regions[0]).not.toBe(region)
    expect(nextProject.tracks[0].regions[0].notes).not.toBe(region.notes)
    expect(movedNote).toEqual({ ...sharedNote, startTick: 360 })
    expect(movedNote).not.toBe(sharedNote)
    expect(nextProject.tracks[0].regions[0].notes[1]).toBe(otherNote)
    expect(nextProject.tracks[1]).toBe(secondTrack)
    expect(project.tracks[0].regions[0].notes[0]).toBe(sharedNote)
  })

  it('returns the original project when the start tick is unchanged', () => {
    const { project, track, region } = projectWithRegionNotes()

    expect(
      moveNote(
        project,
        track.id,
        region.id,
        sharedNote.id,
        sharedNote.startTick,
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
    const { project, track, region } = projectWithRegionNotes()

    expect(() =>
      moveNote(project, track.id, region.id, sharedNote.id, startTick),
    ).toThrow(RangeError)
  })

  it('rejects a move whose resulting end tick is unsafe', () => {
    const { project, track, region } = projectWithRegionNotes()

    expect(() =>
      moveNote(
        project,
        track.id,
        region.id,
        sharedNote.id,
        Number.MAX_SAFE_INTEGER - 100,
      ),
    ).toThrow(RangeError)
  })

  it('accepts a move whose end tick is exactly the maximum safe integer', () => {
    const { project, track, region } = projectWithRegionNotes()
    const startTick = Number.MAX_SAFE_INTEGER - sharedNote.durationTicks
    const nextProject = moveNote(
      project,
      track.id,
      region.id,
      sharedNote.id,
      startTick,
    )

    expect(
      nextProject.tracks[0].regions[0].notes[0].startTick +
        nextProject.tracks[0].regions[0].notes[0].durationTicks,
    ).toBe(Number.MAX_SAFE_INTEGER)
  })

  it('allows a moved note to extend past the region duration', () => {
    const { project, track, region } = projectWithRegionNotes()
    const nextProject = moveNote(
      project,
      track.id,
      region.id,
      sharedNote.id,
      840,
    )

    expect(nextProject.tracks[0].regions[0].durationTicks).toBe(
      region.durationTicks,
    )
    expect(nextProject.tracks[0].regions[0].notes[0].startTick).toBe(840)
  })
})

describe('resizeNote', () => {
  it('changes duration while preserving start and unaffected references', () => {
    const { project, track, region } = projectWithRegionNotes([
      sharedNote,
      otherNote,
    ])
    const nextProject = resizeNote(
      project,
      track.id,
      region.id,
      sharedNote.id,
      480,
    )
    const resizedNote = nextProject.tracks[0].regions[0].notes[0]

    expect(nextProject).not.toBe(project)
    expect(nextProject.tracks[0]).not.toBe(track)
    expect(nextProject.tracks[0].regions[0]).not.toBe(region)
    expect(resizedNote).toEqual({ ...sharedNote, durationTicks: 480 })
    expect(resizedNote).not.toBe(sharedNote)
    expect(nextProject.tracks[0].regions[0].notes[1]).toBe(otherNote)
    expect(nextProject.tracks[1]).toBe(secondTrack)
    expect(project.tracks[0].regions[0].notes[0]).toBe(sharedNote)
  })

  it('returns the original project when duration is unchanged', () => {
    const { project, track, region } = projectWithRegionNotes()

    expect(
      resizeNote(
        project,
        track.id,
        region.id,
        sharedNote.id,
        sharedNote.durationTicks,
      ),
    ).toBe(project)
  })

  it.each([
    0,
    -1,
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.MAX_SAFE_INTEGER + 1,
  ])('rejects invalid durations: %s', (durationTicks) => {
    const { project, track, region } = projectWithRegionNotes()

    expect(() =>
      resizeNote(project, track.id, region.id, sharedNote.id, durationTicks),
    ).toThrow(RangeError)
  })

  it('rejects a resize whose resulting end tick is unsafe', () => {
    const { project, track, region } = projectWithRegionNotes()

    expect(() =>
      resizeNote(
        project,
        track.id,
        region.id,
        sharedNote.id,
        Number.MAX_SAFE_INTEGER,
      ),
    ).toThrow(RangeError)
  })

  it('allows a resized note to extend past the region duration', () => {
    const { project, track, region } = projectWithRegionNotes()
    const nextProject = resizeNote(
      project,
      track.id,
      region.id,
      sharedNote.id,
      1000,
    )

    expect(nextProject.tracks[0].regions[0].durationTicks).toBe(
      region.durationTicks,
    )
    expect(nextProject.tracks[0].regions[0].notes[0].durationTicks).toBe(1000)
  })
})

describe('updateNotePitch', () => {
  it('updates pitch while preserving other note and project references', () => {
    const { project, track, region } = projectWithRegionNotes([
      sharedNote,
      otherNote,
    ])
    const nextProject = updateNotePitch(
      project,
      track.id,
      region.id,
      sharedNote.id,
      127,
    )

    expect(nextProject).not.toBe(project)
    expect(nextProject.tracks[0].regions[0].notes[0]).toEqual({
      ...sharedNote,
      pitch: 127,
    })
    expect(nextProject.tracks[0].regions[0].notes[0]).not.toBe(sharedNote)
    expect(nextProject.tracks[0].regions[0].notes[1]).toBe(otherNote)
    expect(nextProject.tracks[1]).toBe(secondTrack)
    expect(project.tracks[0].regions[0].notes[0]).toBe(sharedNote)
  })

  it('returns the original project when pitch is unchanged', () => {
    const { project, track, region } = projectWithRegionNotes()

    expect(
      updateNotePitch(
        project,
        track.id,
        region.id,
        sharedNote.id,
        sharedNote.pitch,
      ),
    ).toBe(project)
  })

  it.each([-1, 127.5, 128, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects invalid pitches: %s',
    (pitch) => {
      const { project, track, region } = projectWithRegionNotes()

      expect(() =>
        updateNotePitch(project, track.id, region.id, sharedNote.id, pitch),
      ).toThrow(RangeError)
    },
  )
})

describe('updateNoteVelocity', () => {
  it('updates velocity while preserving other note and project references', () => {
    const { project, track, region } = projectWithRegionNotes([
      sharedNote,
      otherNote,
    ])
    const nextProject = updateNoteVelocity(
      project,
      track.id,
      region.id,
      sharedNote.id,
      1,
    )

    expect(nextProject).not.toBe(project)
    expect(nextProject.tracks[0].regions[0].notes[0]).toEqual({
      ...sharedNote,
      velocity: 1,
    })
    expect(nextProject.tracks[0].regions[0].notes[0]).not.toBe(sharedNote)
    expect(nextProject.tracks[0].regions[0].notes[1]).toBe(otherNote)
    expect(nextProject.tracks[1]).toBe(secondTrack)
    expect(project.tracks[0].regions[0].notes[0]).toBe(sharedNote)
  })

  it('returns the original project when velocity is unchanged', () => {
    const { project, track, region } = projectWithRegionNotes()

    expect(
      updateNoteVelocity(
        project,
        track.id,
        region.id,
        sharedNote.id,
        sharedNote.velocity,
      ),
    ).toBe(project)
  })

  it.each([-0.01, 1.01, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects invalid velocities: %s',
    (velocity) => {
      const { project, track, region } = projectWithRegionNotes()

      expect(() =>
        updateNoteVelocity(
          project,
          track.id,
          region.id,
          sharedNote.id,
          velocity,
        ),
      ).toThrow(RangeError)
    },
  )
})

describe('note target validation', () => {
  it.each([
    (project: Project) =>
      removeNote(project, 'missing', sharedRegion.id, sharedNote.id),
    (project: Project) =>
      removeNote(project, firstTrack.id, 'missing', sharedNote.id),
    (project: Project) =>
      removeNote(project, firstTrack.id, sharedRegion.id, 'missing'),
    (project: Project) =>
      moveNote(project, 'missing', sharedRegion.id, sharedNote.id, 0),
    (project: Project) =>
      moveNote(project, firstTrack.id, 'missing', sharedNote.id, 0),
    (project: Project) =>
      moveNote(project, firstTrack.id, sharedRegion.id, 'missing', 0),
    (project: Project) =>
      resizeNote(project, 'missing', sharedRegion.id, sharedNote.id, 1),
    (project: Project) =>
      resizeNote(project, firstTrack.id, 'missing', sharedNote.id, 1),
    (project: Project) =>
      resizeNote(project, firstTrack.id, sharedRegion.id, 'missing', 1),
    (project: Project) =>
      updateNotePitch(project, 'missing', sharedRegion.id, sharedNote.id, 60),
    (project: Project) =>
      updateNotePitch(project, firstTrack.id, 'missing', sharedNote.id, 60),
    (project: Project) =>
      updateNotePitch(project, firstTrack.id, sharedRegion.id, 'missing', 60),
    (project: Project) =>
      updateNoteVelocity(
        project,
        'missing',
        sharedRegion.id,
        sharedNote.id,
        0.5,
      ),
    (project: Project) =>
      updateNoteVelocity(project, firstTrack.id, 'missing', sharedNote.id, 0.5),
    (project: Project) =>
      updateNoteVelocity(
        project,
        firstTrack.id,
        sharedRegion.id,
        'missing',
        0.5,
      ),
  ])('rejects missing targets', (operation) => {
    const project = projectWithTracks(firstTrack)

    expect(() => operation(project)).toThrow(RangeError)
  })
})
