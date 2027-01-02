import { describe, it, expect } from 'vitest'
import { updateRegion } from '@ian/music-core'
import { createDemoProject } from '../demoProject'
import { createProjectStore } from '../state/projectStore'
import { noteWindow, editable, previewNotes, editNotes } from './noteEditing'

const ref = { trackId: 'track-drums', regionId: 'region-groove-a' }
const a = {
  id: 'a',
  startTick: 240,
  durationTicks: 120,
  pitch: 60,
  velocity: 0.75,
}
const b = { ...a, id: 'b', startTick: 480, pitch: 126 }
const hidden = { ...a, id: 'hidden', startTick: 12 }
const region = {
  id: ref.regionId,
  name: 'Test',
  startTick: 960,
  sourceOffsetTicks: 180,
  durationTicks: 480,
  notes: [hidden, a, b],
}
const project = updateRegion(createDemoProject(), ref.trackId, region)
describe('piano roll', () => {
  it('keeps the source origin separate from the project start', () => {
    const extended = { ...region, sourceOffsetTicks: -120 }

    expect(noteWindow(extended)).toEqual({ offset: -120, start: 0, end: 360 })
    expect(editable(extended, a)).toBe(true)
    expect(editable(region, { ...a, startTick: 160 })).toBe(false)
    expect(editable(region, { ...b, durationTicks: 181 })).toBe(false)
  })
  it('limits group edits without changing intervals', () => {
    const moved = previewNotes(region, [a, b], 240, 4)
    const resized = previewNotes(region, [a, b], -200, 0, true)

    expect(moved.map((n) => [n.startTick, n.pitch])).toEqual([
      [300, 61],
      [540, 127],
    ])
    expect(resized.map((n) => n.durationTicks)).toEqual([1, 1])
    expect(previewNotes(region, [a, b], -240, -100)[0]).toMatchObject({
      startTick: 180,
      pitch: 0,
    })
  })
  it('commits once and shares unaffected source data through history', () => {
    const store = createProjectStore(project)
    const moved = previewNotes(region, [a, b], 30, -2)
    const next = store.update((current) => editNotes(current, ref, moved))

    expect(next.tracks[0].regions[0].notes).toEqual([hidden, ...moved])
    expect(next.tracks[0].regions[0].notes[0]).toBe(hidden)
    expect(next.tracks[1]).toBe(project.tracks[1])
    expect(store.undo()).toBe(project)
    expect(store.canUndo()).toBe(false)
    expect(store.redo()).toBe(next)
  })
  it('protects trimmed content and skips unchanged or missing targets', () => {
    expect(editNotes(project, ref, [hidden], true)).toBe(project)
    expect(editNotes(project, ref, [a])).toBe(project)
    expect(editNotes(project, { ...ref, regionId: 'gone' }, [a])).toBe(project)
  })
  it('adds, resizes, changes velocity and removes a fresh copy', () => {
    const copy = { ...a, id: 'copy', startTick: 360 }
    const added = editNotes(project, ref, [copy])
    const changed = editNotes(added, ref, [
      { ...copy, velocity: 0, durationTicks: 30 },
    ])
    const removed = editNotes(changed, ref, [copy], true)

    expect(changed.tracks[0].regions[0].notes.at(-1)).toMatchObject({
      velocity: 0,
      durationTicks: 30,
    })
    expect(removed).toEqual(project)
  })
})
