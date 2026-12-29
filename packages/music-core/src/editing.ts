/**
 * Editing operations accept valid project snapshots and never mutate supplied
 * model objects. Validate external data and establish ownership at its ingress
 * boundary; callers must otherwise treat model values as immutable.
 */
import type { MidiRegion, MidiTrack, Note, Project } from './types'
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

function validateTick(value: number, name: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative safe integer.`)
  }
}

function validateDuration(value: number, name: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive safe integer.`)
  }
}

function validateNote(note: Note): void {
  if (typeof note !== 'object' || note === null) {
    throw new TypeError('Note must be an object.')
  }
  validateText(note.id, 'Note ID')
  if (!Number.isSafeInteger(note.pitch) || note.pitch < 0 || note.pitch > 127) {
    throw new RangeError('Note pitch must be an integer from 0 through 127.')
  }
  if (
    !Number.isFinite(note.velocity) ||
    note.velocity < 0 ||
    note.velocity > 1
  ) {
    throw new RangeError(
      'Note velocity must be a finite number from 0 through 1.',
    )
  }
  validateTick(note.startTick, 'Note start tick')
  validateDuration(note.durationTicks, 'Note duration')
}

function validateRegion(region: MidiRegion): void {
  if (typeof region !== 'object' || region === null) {
    throw new TypeError('Region must be an object.')
  }
  validateText(region.id, 'Region ID')
  validateText(region.name, 'Region name')
  validateTick(region.startTick, 'Region start tick')
  validateDuration(region.durationTicks, 'Region duration')
  if (!Array.isArray(region.notes)) {
    throw new TypeError('Region notes must be an array.')
  }
  for (const note of region.notes) {
    validateNote(note)
  }
}

function findTrackIndex(project: Project, trackId: string): number {
  validateText(trackId, 'Track ID')
  const trackIndex = project.tracks.findIndex((track) => track.id === trackId)
  if (trackIndex === -1) {
    throw new RangeError(`Track ID "${trackId}" does not exist.`)
  }
  return trackIndex
}

function findRegionIndex(track: MidiTrack, regionId: string): number {
  validateText(regionId, 'Region ID')
  const regionIndex = track.regions.findIndex(
    (region) => region.id === regionId,
  )
  if (regionIndex === -1) {
    throw new RangeError(`Region ID "${regionId}" does not exist.`)
  }
  return regionIndex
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

/**
 * Add a validated region to a track. The project and track must already be
 * valid; region IDs must be unique within the addressed track.
 */
export function addRegion(
  project: Project,
  trackId: string,
  region: MidiRegion,
): Project {
  validateRegion(region)
  const trackIndex = findTrackIndex(project, trackId)
  const track = project.tracks[trackIndex]
  if (track.regions.some((existingRegion) => existingRegion.id === region.id)) {
    throw new RangeError(`Region ID "${region.id}" already exists in track.`)
  }

  return {
    ...project,
    tracks: project.tracks.map((existingTrack, index) =>
      index === trackIndex
        ? { ...existingTrack, regions: [...existingTrack.regions, region] }
        : existingTrack,
    ),
  }
}

/** Remove a region from the addressed track. */
export function removeRegion(
  project: Project,
  trackId: string,
  regionId: string,
): Project {
  const trackIndex = findTrackIndex(project, trackId)
  const track = project.tracks[trackIndex]
  const regionIndex = findRegionIndex(track, regionId)

  return {
    ...project,
    tracks: project.tracks.map((existingTrack, index) =>
      index === trackIndex
        ? {
            ...existingTrack,
            regions: existingTrack.regions.filter(
              (_, existingRegionIndex) => existingRegionIndex !== regionIndex,
            ),
          }
        : existingTrack,
    ),
  }
}

/** Rename a region without changing its timeline or note data. */
export function renameRegion(
  project: Project,
  trackId: string,
  regionId: string,
  name: string,
): Project {
  validateText(name, 'Region name')
  const trackIndex = findTrackIndex(project, trackId)
  const track = project.tracks[trackIndex]
  const regionIndex = findRegionIndex(track, regionId)
  const region = track.regions[regionIndex]
  if (region.name === name) {
    return project
  }

  return {
    ...project,
    tracks: project.tracks.map((existingTrack, existingTrackIndex) =>
      existingTrackIndex === trackIndex
        ? {
            ...existingTrack,
            regions: existingTrack.regions.map((existingRegion, index) =>
              index === regionIndex
                ? { ...existingRegion, name }
                : existingRegion,
            ),
          }
        : existingTrack,
    ),
  }
}

/** Move a region on the project timeline without changing region-relative notes. */
export function moveRegion(
  project: Project,
  trackId: string,
  regionId: string,
  startTick: number,
): Project {
  validateTick(startTick, 'Region start tick')
  const trackIndex = findTrackIndex(project, trackId)
  const track = project.tracks[trackIndex]
  const regionIndex = findRegionIndex(track, regionId)
  const region = track.regions[regionIndex]
  if (region.startTick === startTick) {
    return project
  }

  return {
    ...project,
    tracks: project.tracks.map((existingTrack, existingTrackIndex) =>
      existingTrackIndex === trackIndex
        ? {
            ...existingTrack,
            regions: existingTrack.regions.map((existingRegion, index) =>
              index === regionIndex
                ? { ...existingRegion, startTick }
                : existingRegion,
            ),
          }
        : existingTrack,
    ),
  }
}
