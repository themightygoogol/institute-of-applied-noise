import { describe, it, expect } from 'vitest'
import { updateRegion } from '@ian/music-core'
import { createDemoProject } from '../demoProject'
import { createProjectStore } from '../state/projectStore'
import { noteWindow, editable, previewNotes, editNotes } from './noteEditing'

const reference = { trackId: 'track-drums', regionId: 'region-groove-a' }
const firstNote = {
  id: 'a',
  startTick: 240,
  durationTicks: 120,
  pitch: 60,
  velocity: 0.75,
}
const secondNote = { ...firstNote, id: 'b', startTick: 480, pitch: 126 }
const hiddenNote = { ...firstNote, id: 'hidden', startTick: 12 }
const region = {
  id: reference.regionId,
  name: 'Test',
  startTick: 960,
  sourceOffsetTicks: 180,
  durationTicks: 480,
  notes: [hiddenNote, firstNote, secondNote],
}
const project = updateRegion(createDemoProject(), reference.trackId, region)
describe('piano roll', () => {
  it('keeps the source origin separate from the project start', () => {
    const extended = { ...region, sourceOffsetTicks: -120 }

    expect(noteWindow(extended)).toEqual({ offset: -120, start: 0, end: 360 })
    expect(editable(extended, firstNote)).toBe(true)
    expect(editable(region, { ...firstNote, startTick: 160 })).toBe(false)
    expect(editable(region, { ...secondNote, durationTicks: 181 })).toBe(false)
  })

  it('limits group edits without changing intervals', () => {
    const moved = previewNotes(region, [firstNote, secondNote], 240, 4)
    const resized = previewNotes(region, [firstNote, secondNote], -200, 0, true)

    expect(moved.map((note) => [note.startTick, note.pitch])).toEqual([
      [300, 61],
      [540, 127],
    ])
    expect(resized.map((note) => note.durationTicks)).toEqual([1, 1])
    expect(
      previewNotes(region, [firstNote, secondNote], -240, -100)[0],
    ).toMatchObject({
      startTick: 180,
      pitch: 0,
    })
  })

  it('commits once and shares unaffected source data through history', () => {
    const store = createProjectStore(project)
    const moved = previewNotes(region, [firstNote, secondNote], 30, -2)
    const next = store.update((current) => editNotes(current, reference, moved))

    expect(next.tracks[0].regions[0].notes).toEqual([hiddenNote, ...moved])
    expect(next.tracks[0].regions[0].notes[0]).toBe(hiddenNote)
    expect(next.tracks[1]).toBe(project.tracks[1])
    expect(store.undo()).toBe(project)
    expect(store.canUndo()).toBe(false)
    expect(store.redo()).toBe(next)
  })

  it('protects trimmed content and skips unchanged or missing targets', () => {
    expect(editNotes(project, reference, [hiddenNote], true)).toBe(project)
    expect(editNotes(project, reference, [firstNote])).toBe(project)
    expect(
      editNotes(project, { ...reference, regionId: 'gone' }, [firstNote]),
    ).toBe(project)
  })

  it('adds, resizes, changes velocity and removes a fresh copy', () => {
    const copy = { ...firstNote, id: 'copy', startTick: 360 }
    const added = editNotes(project, reference, [copy])
    const changed = editNotes(added, reference, [
      { ...copy, velocity: 0, durationTicks: 30 },
    ])
    const removed = editNotes(changed, reference, [copy], true)

    expect(changed.tracks[0].regions[0].notes.at(-1)).toMatchObject({
      velocity: 0,
      durationTicks: 30,
    })
    expect(removed).toEqual(project)
  })
})
