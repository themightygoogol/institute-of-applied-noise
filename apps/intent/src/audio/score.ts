import { ticksToSeconds } from '@ian/music-core'
import type { Project } from '@ian/music-core'

export interface PlaybackNote {
  readonly id: string
  readonly trackId: string
  readonly start: number
  readonly end: number
  readonly pitch: number
  readonly velocity: number
  readonly program: number | undefined
  readonly percussion: boolean
}

export interface Score {
  readonly notes: readonly PlaybackNote[]
  readonly endTick: number
  readonly secondsPerTick: number
}

// Intersect in source space before translating into project ticks.
export function compileScore(project: Project): Score {
  const notes: PlaybackNote[] = []
  let endTick = 0
  for (const track of project.tracks) {
    for (const region of track.regions) {
      const offset = region.sourceOffsetTicks ?? 0
      endTick = Math.max(endTick, region.startTick + region.durationTicks)
      for (const note of region.notes) {
        const start = Math.max(0, note.startTick - offset)
        const end = Math.min(
          region.durationTicks,
          note.startTick + note.durationTicks - offset,
        )
        if (start >= end || note.velocity === 0) {
          continue
        }

        notes.push({
          id: JSON.stringify([track.id, region.id, note.id]),
          trackId: track.id,
          start: region.startTick + start,
          end: region.startTick + end,
          pitch: note.pitch,
          velocity: note.velocity,
          program: track.program,
          percussion: track.percussion ?? false,
        })
      }
    }
  }

  notes.sort(
    (a, b) =>
      a.start - b.start ||
      a.pitch - b.pitch ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  )
  return { notes, endTick, secondsPerTick: ticksToSeconds(1, project.bpm) }
}
