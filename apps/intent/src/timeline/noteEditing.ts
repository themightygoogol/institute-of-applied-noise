import {
  addNote,
  moveNote,
  resizeNote,
  updateNoteVelocity,
  updateNotePitch,
  removeNote,
} from '@ian/music-core'
import type { Project, Note, MidiRegion } from '@ian/music-core'
import type { RegionReference } from '../state/editorStore'

export function noteWindow(region: MidiRegion) {
  const offset = region.sourceOffsetTicks ?? 0
  return {
    offset,
    start: Math.max(0, offset),
    end: Math.min(Number.MAX_SAFE_INTEGER, offset + region.durationTicks),
  }
}
export function editable(region: MidiRegion, n: Note) {
  const { start, end } = noteWindow(region)
  return n.startTick >= start && n.startTick + n.durationTicks <= end
}
export function clamp(x: number, min: number, max: number) {
  return Math.max(min, Math.min(x, max))
}

export function previewNotes(
  region: MidiRegion,
  notes: readonly Note[],
  delta: number,
  pitches: number,
  resize = false,
) {
  const { start, end } = noteWindow(region)
  let low = -Infinity,
    high = Infinity,
    bottom = -127,
    top = 127
  for (const n of notes) {
    low = Math.max(low, resize ? 1 - n.durationTicks : start - n.startTick)
    high = Math.min(high, end - n.startTick - n.durationTicks)
    bottom = Math.max(bottom, -n.pitch)
    top = Math.min(top, 127 - n.pitch)
  }
  const ticks = clamp(delta, low, high)
  return notes.map((n) =>
    resize
      ? { ...n, durationTicks: n.durationTicks + ticks }
      : {
          ...n,
          startTick: n.startTick + ticks,
          pitch: n.pitch + clamp(pitches, bottom, top),
        },
  )
}

// A gesture supplies only affected notes. The caller commits the result once.
export function editNotes(
  project: Project,
  ref: RegionReference,
  notes: readonly Note[],
  remove = false,
) {
  const { trackId, regionId } = ref
  const region = project.tracks
    .find((t) => t.id === trackId)
    ?.regions.find((r) => r.id === regionId)
  if (!region) return project
  let next = project
  for (const n of notes) {
    const old = region.notes.find((item) => item.id === n.id)
    if (!editable(region, n) || (old && !editable(region, old))) return project
    if (remove) next = removeNote(next, trackId, regionId, n.id)
    else if (!old) next = addNote(next, trackId, regionId, n)
    else {
      if (old.startTick !== n.startTick)
        next = moveNote(next, trackId, regionId, n.id, n.startTick)
      if (old.pitch !== n.pitch)
        next = updateNotePitch(next, trackId, regionId, n.id, n.pitch)
      if (old.durationTicks !== n.durationTicks)
        next = resizeNote(next, trackId, regionId, n.id, n.durationTicks)
      if (old.velocity !== n.velocity)
        next = updateNoteVelocity(next, trackId, regionId, n.id, n.velocity)
    }
  }
  return next
}
