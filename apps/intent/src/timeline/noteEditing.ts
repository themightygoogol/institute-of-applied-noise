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
export function editable(region: MidiRegion, note: Note) {
  const { start, end } = noteWindow(region)
  return note.startTick >= start && note.startTick + note.durationTicks <= end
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
  let earliestDelta = -Infinity
  let latestDelta = Infinity
  let lowestPitchDelta = -127
  let highestPitchDelta = 127

  for (const note of notes) {
    earliestDelta = Math.max(
      earliestDelta,
      resize ? 1 - note.durationTicks : start - note.startTick,
    )
    latestDelta = Math.min(
      latestDelta,
      end - note.startTick - note.durationTicks,
    )
    lowestPitchDelta = Math.max(lowestPitchDelta, -note.pitch)
    highestPitchDelta = Math.min(highestPitchDelta, 127 - note.pitch)
  }

  const ticks = clamp(delta, earliestDelta, latestDelta)
  return notes.map((note) =>
    resize
      ? { ...note, durationTicks: note.durationTicks + ticks }
      : {
          ...note,
          startTick: note.startTick + ticks,
          pitch:
            note.pitch + clamp(pitches, lowestPitchDelta, highestPitchDelta),
        },
  )
}

// A gesture supplies only affected notes. The caller commits the result once.
export function editNotes(
  project: Project,
  reference: RegionReference,
  notes: readonly Note[],
  remove = false,
) {
  const { trackId, regionId } = reference
  const region = project.tracks
    .find((track) => track.id === trackId)
    ?.regions.find((candidate) => candidate.id === regionId)
  if (!region) {
    return project
  }

  let next = project
  for (const note of notes) {
    const original = region.notes.find((item) => item.id === note.id)
    if (!editable(region, note) || (original && !editable(region, original))) {
      return project
    }

    if (remove) {
      next = removeNote(next, trackId, regionId, note.id)
    } else if (!original) {
      next = addNote(next, trackId, regionId, note)
    } else {
      if (original.startTick !== note.startTick) {
        next = moveNote(next, trackId, regionId, note.id, note.startTick)
      }
      if (original.pitch !== note.pitch) {
        next = updateNotePitch(next, trackId, regionId, note.id, note.pitch)
      }
      if (original.durationTicks !== note.durationTicks) {
        next = resizeNote(next, trackId, regionId, note.id, note.durationTicks)
      }
      if (original.velocity !== note.velocity) {
        next = updateNoteVelocity(
          next,
          trackId,
          regionId,
          note.id,
          note.velocity,
        )
      }
    }
  }
  return next
}
