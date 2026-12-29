/**
 * Editing operations accept valid project snapshots and never mutate supplied
 * model objects. Validate external data and establish ownership at its ingress
 * boundary; callers must otherwise treat model values as immutable.
 */
import type { MidiTrack, Project } from './types'
export interface CreateProjectOptions {
  readonly id: string
  readonly name: string
  readonly bpm?: number
  readonly timeSignature?: Project['timeSignature']
}

function validateText(value: unknown, name: string): asserts value is string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new TypeError(`${name} must be a non-empty string.`)
  }
}

function validateBpm(bpm: number): void {
  if (!Number.isFinite(bpm) || bpm <= 0) {
    throw new RangeError('BPM must be a finite number greater than zero.')
  }
}

function validateTimeSignature(timeSignature: Project['timeSignature']): void {
  if (typeof timeSignature !== 'object' || timeSignature === null) {
    throw new TypeError('Time signature must be an object.')
  }
  const { numerator, denominator } = timeSignature
  if (!Number.isSafeInteger(numerator) || numerator <= 0) {
    throw new RangeError('Time signature numerator must be a positive integer.')
  }
  if (
    !Number.isSafeInteger(denominator) ||
    denominator <= 0 ||
    !Number.isInteger(Math.log2(denominator))
  ) {
    throw new RangeError(
      'Time signature denominator must be a positive power of two.',
    )
  }
}

function validateTrack(track: MidiTrack): void {
  if (typeof track !== 'object' || track === null) {
    throw new TypeError('Track must be an object.')
  }
  validateText(track.id, 'Track ID')
  validateText(track.name, 'Track name')
  if (!Array.isArray(track.regions)) {
    throw new TypeError('Track regions must be an array.')
  }
}

/** Create an empty project with caller-supplied identity and default session settings. */
export function createProject({
  id,
  name,
  bpm = 120,
  timeSignature = { numerator: 4, denominator: 4 },
}: CreateProjectOptions): Project {
  validateText(id, 'Project ID')
  validateText(name, 'Project name')
  validateBpm(bpm)
  validateTimeSignature(timeSignature)

  return {
    id,
    name,
    bpm,
    timeSignature: { ...timeSignature },
    tracks: [],
  }
}

/**
 * Return a project with a new track appended, leaving the input unchanged.
 * `project` must already be valid; this operation validates the supplied track
 * and ensures its ID is unique within the project.
 */
export function addTrack(project: Project, track: MidiTrack): Project {
  validateTrack(track)
  if (project.tracks.some((existingTrack) => existingTrack.id === track.id)) {
    throw new RangeError(`Track ID "${track.id}" already exists.`)
  }

  return { ...project, tracks: [...project.tracks, track] }
}

/** Return a valid project without the identified track. */
export function removeTrack(project: Project, trackId: string): Project {
  validateText(trackId, 'Track ID')
  const trackIndex = project.tracks.findIndex((track) => track.id === trackId)
  if (trackIndex === -1) {
    throw new RangeError(`Track ID "${trackId}" does not exist.`)
  }

  return {
    ...project,
    tracks: project.tracks.filter((track) => track.id !== trackId),
  }
}

/** Return a valid project with the identified track renamed. */
export function renameTrack(
  project: Project,
  trackId: string,
  name: string,
): Project {
  validateText(trackId, 'Track ID')
  validateText(name, 'Track name')
  const trackIndex = project.tracks.findIndex((track) => track.id === trackId)
  if (trackIndex === -1) {
    throw new RangeError(`Track ID "${trackId}" does not exist.`)
  }
  if (project.tracks[trackIndex].name === name) {
    return project
  }

  return {
    ...project,
    tracks: project.tracks.map((track, index) =>
      index === trackIndex ? { ...track, name } : track,
    ),
  }
}
