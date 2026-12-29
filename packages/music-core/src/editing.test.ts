import { describe, expect, it } from 'vitest'
import { addTrack, createProject, removeTrack, renameTrack } from './editing'
import type { MidiTrack, Project } from './types'

const sharedRegion = {
  id: 'region-1',
  name: 'Verse',
  startTick: 0,
  durationTicks: 960,
  notes: [],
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
