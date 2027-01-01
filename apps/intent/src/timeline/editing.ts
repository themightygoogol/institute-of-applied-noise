import { PPQ, addRegion, removeRegion, updateRegion } from '@ian/music-core'
import type { MidiRegion, Project } from '@ian/music-core'
import type { RegionReference } from '../state/editorStore'

export type SnapResolution = 'bar' | 'beat' | 'eighth' | 'sixteenth' | 'off'
export type RegionResizeBoundary = 'left' | 'right' | 'move'

/** Pick a resize target in a fixed CSS-pixel zone near the lower corners. */
export function regionResizeBoundaryAt(
  x: number,
  y: number,
  width: number,
  height: number,
  targetSize = 20,
  tolerance = 2,
): RegionResizeBoundary {
  if (
    ![x, y, width, height, targetSize, tolerance].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0 ||
    y < height - targetSize
  )
    return 'move'
  if (width <= targetSize * 2 + tolerance * 2) {
    return x < width / 2 ? 'left' : 'right'
  }
  if (x <= targetSize + tolerance) return 'left'
  if (x >= width - targetSize - tolerance) return 'right'
  return 'move'
}

export function ticksPerSnap(project: Project, snap: SnapResolution): number {
  if (snap === 'off') return 1
  if (snap === 'bar') {
    return (
      (PPQ * 4 * project.timeSignature.numerator) /
      project.timeSignature.denominator
    )
  }
  if (snap === 'beat') return (PPQ * 4) / project.timeSignature.denominator
  return snap === 'eighth' ? PPQ / 2 : PPQ / 4
}

export function snapTick(
  project: Project,
  tick: number,
  snap: SnapResolution,
): number {
  if (!Number.isFinite(tick) || tick < 0) {
    throw new RangeError('Snap position must be a finite non-negative tick.')
  }
  const resolution = ticksPerSnap(project, snap)
  return Math.max(0, Math.round(Math.round(tick / resolution) * resolution))
}

export function regionCreationInterval(
  project: Project,
  anchorTick: number,
  pointerTick: number,
  snap: SnapResolution,
): { readonly startTick: number; readonly durationTicks: number } {
  const anchor = snapTick(project, anchorTick, snap)
  const pointer = snapTick(project, pointerTick, snap)
  const minimumDuration = Math.max(1, Math.round(ticksPerSnap(project, snap)))
  const startTick = Math.min(anchor, pointer)
  return {
    startTick,
    durationTicks: Math.max(
      minimumDuration,
      Math.max(anchor, pointer) - startTick,
    ),
  }
}

export interface RegionMovePreview {
  readonly deltaTicks: number
  readonly destinations: readonly {
    readonly reference: RegionReference
    readonly region: MidiRegion
    readonly startTick: number
  }[]
  readonly trims: readonly {
    readonly reference: RegionReference
    readonly region: MidiRegion
    readonly startTick: number
    readonly durationTicks: number
    readonly sourceOffsetTicks: number
    readonly trimmedTicks: number
    readonly edge: 'left' | 'right'
  }[]
  readonly error?: string
}

export function previewRegionMove(
  project: Project,
  references: readonly RegionReference[],
  deltaTicks: number,
): RegionMovePreview {
  if (!Number.isSafeInteger(deltaTicks)) {
    throw new RangeError('Region movement must use an integer tick delta.')
  }
  const selected = new Set(
    references.map((item) => `${item.trackId}\u0000${item.regionId}`),
  )
  let minimumStart = Number.POSITIVE_INFINITY
  const destinations = references.map((reference) => {
    const track = project.tracks.find((item) => item.id === reference.trackId)
    const region = track?.regions.find((item) => item.id === reference.regionId)
    if (!region) throw new RangeError('Selected region no longer exists.')
    minimumStart = Math.min(minimumStart, region.startTick)
    return { reference, region, startTick: region.startTick + deltaTicks }
  })
  const clampedDelta = Math.max(deltaTicks, -minimumStart)
  const moved = destinations.map((item) => ({
    ...item,
    startTick: item.region.startTick + clampedDelta,
  }))
  const trims: RegionMovePreview['trims'][number][] = []
  const trimmed = new Set<string>()

  for (const destination of moved) {
    const destinationEnd =
      destination.startTick + destination.region.durationTicks
    const track = project.tracks.find(
      (item) => item.id === destination.reference.trackId,
    )
    if (!track) throw new RangeError('Selected track no longer exists.')
    for (const existing of track.regions) {
      if (selected.has(`${track.id}\u0000${existing.id}`)) continue
      const existingEnd = existing.startTick + existing.durationTicks
      if (
        destination.startTick >= existingEnd ||
        destinationEnd <= existing.startTick
      )
        continue

      const key = `${track.id}\u0000${existing.id}`
      if (trimmed.has(key)) {
        return {
          deltaTicks: clampedDelta,
          destinations: moved,
          trims: [],
          error: `Cannot place ${destination.region.name}: more than one moving region overlaps ${existing.name}.`,
        }
      }
      if (
        destination.startTick > existing.startTick &&
        destination.startTick < existingEnd &&
        destinationEnd >= existingEnd
      ) {
        const durationTicks = destination.startTick - existing.startTick
        trims.push({
          reference: { trackId: track.id, regionId: existing.id },
          region: existing,
          startTick: existing.startTick,
          durationTicks,
          sourceOffsetTicks: existing.sourceOffsetTicks ?? 0,
          trimmedTicks: existing.durationTicks - durationTicks,
          edge: 'right',
        })
        trimmed.add(key)
      } else if (
        destination.startTick <= existing.startTick &&
        destinationEnd > existing.startTick &&
        destinationEnd < existingEnd
      ) {
        const trimmedTicks = destinationEnd - existing.startTick
        trims.push({
          reference: { trackId: track.id, regionId: existing.id },
          region: existing,
          startTick: destinationEnd,
          durationTicks: existingEnd - destinationEnd,
          sourceOffsetTicks: (existing.sourceOffsetTicks ?? 0) + trimmedTicks,
          trimmedTicks,
          edge: 'left',
        })
        trimmed.add(key)
      } else {
        return {
          deltaTicks: clampedDelta,
          destinations: moved,
          trims: [],
          error: `Cannot place ${destination.region.name}: full coverage, containment, or splitting ${existing.name} is not supported.`,
        }
      }
    }
  }

  return { deltaTicks: clampedDelta, destinations: moved, trims }
}

export function commitRegionMove(
  project: Project,
  preview: RegionMovePreview,
): Project {
  if (preview.error) throw new RangeError(preview.error)
  let next = project
  for (const trim of preview.trims) {
    next = updateRegion(next, trim.reference.trackId, {
      ...trim.region,
      startTick: trim.startTick,
      durationTicks: trim.durationTicks,
      sourceOffsetTicks: trim.sourceOffsetTicks,
    })
  }
  for (const destination of preview.destinations) {
    next = updateRegion(next, destination.reference.trackId, {
      ...destination.region,
      startTick: destination.startTick,
    })
  }
  return next
}

/** Preview placing or resizing one region against same-track stationary regions. */
export function previewRegionPlacement(
  project: Project,
  trackId: string,
  region: MidiRegion,
): RegionMovePreview {
  const track = project.tracks.find((item) => item.id === trackId)
  if (!track) throw new RangeError('Track no longer exists.')
  const exists = track.regions.some((item) => item.id === region.id)
  const candidateProject = exists
    ? updateRegion(project, trackId, region)
    : addRegion(project, trackId, region)
  return previewRegionMove(
    candidateProject,
    [{ trackId, regionId: region.id }],
    0,
  )
}

export function duplicateRegionSelection(
  project: Project,
  references: readonly RegionReference[],
  duplicateIds: readonly string[],
): {
  readonly project: Project
  readonly references: readonly RegionReference[]
} {
  const uniqueReferences = references.filter(
    (reference, index) =>
      references.findIndex(
        (item) =>
          item.trackId === reference.trackId &&
          item.regionId === reference.regionId,
      ) === index,
  )
  if (uniqueReferences.length !== duplicateIds.length) {
    throw new RangeError('Each selected region needs one unique duplicate ID.')
  }
  if (uniqueReferences.length === 0) {
    return { project, references: [] }
  }

  const selected = uniqueReferences.map((reference) => {
    const track = project.tracks.find((item) => item.id === reference.trackId)
    const region = track?.regions.find((item) => item.id === reference.regionId)
    if (!region) throw new RangeError('Selected region no longer exists.')
    return { reference, region }
  })
  const earliestStart = Math.min(
    ...selected.map(({ region }) => region.startTick),
  )
  const latestEnd = Math.max(
    ...selected.map(({ region }) => region.startTick + region.durationTicks),
  )
  const duplicateDelta = latestEnd - earliestStart
  const nextReferences = selected.map(({ reference }, index) => {
    const regionId = duplicateIds[index]
    if (regionId === undefined) {
      throw new RangeError(
        'Each selected region needs one unique duplicate ID.',
      )
    }
    return { trackId: reference.trackId, regionId }
  })
  let nextProject = project
  for (const [index, item] of selected.entries()) {
    const duplicateId = duplicateIds[index]
    if (duplicateId === undefined) {
      throw new RangeError(
        'Each selected region needs one unique duplicate ID.',
      )
    }
    nextProject = addRegion(nextProject, item.reference.trackId, {
      ...item.region,
      id: duplicateId,
      name: `${item.region.name} copy`,
      startTick: item.region.startTick + duplicateDelta,
    })
  }
  return { project: nextProject, references: nextReferences }
}

export function deleteRegionSelection(
  project: Project,
  references: readonly RegionReference[],
): Project {
  let next = project
  const uniqueReferences = references.filter(
    (reference, index) =>
      references.findIndex(
        (item) =>
          item.trackId === reference.trackId &&
          item.regionId === reference.regionId,
      ) === index,
  )
  for (const reference of uniqueReferences) {
    next = removeRegion(next, reference.trackId, reference.regionId)
  }
  return next
}

export function resizeRegionBoundary(
  project: Project,
  reference: RegionReference,
  boundary: 'left' | 'right',
  edgeTick: number,
): Project {
  if (!Number.isSafeInteger(edgeTick) || edgeTick < 0) {
    throw new RangeError('Region boundary must be a non-negative tick count.')
  }
  const track = project.tracks.find((item) => item.id === reference.trackId)
  const region = track?.regions.find((item) => item.id === reference.regionId)
  if (!region) throw new RangeError('Region no longer exists.')
  const endTick = region.startTick + region.durationTicks
  if (boundary === 'right') {
    const durationTicks = edgeTick - region.startTick
    if (durationTicks <= 0) {
      throw new RangeError('Region duration must be a positive tick count.')
    }
    if (durationTicks === region.durationTicks) return project
    return updateRegion(project, reference.trackId, {
      ...region,
      durationTicks,
    })
  }

  const sourceOffset = region.sourceOffsetTicks ?? 0
  const movement = edgeTick - region.startTick
  const nextSourceOffset = sourceOffset + movement
  const durationTicks = endTick - edgeTick
  if (durationTicks <= 0) {
    throw new RangeError('Region duration must be a positive tick count.')
  }
  if (edgeTick === region.startTick) return project
  return updateRegion(project, reference.trackId, {
    ...region,
    startTick: edgeTick,
    durationTicks,
    sourceOffsetTicks: nextSourceOffset,
  })
}

export function resizeRegion(
  project: Project,
  reference: RegionReference,
  durationTicks: number,
): Project {
  if (!Number.isSafeInteger(durationTicks) || durationTicks <= 0) {
    throw new RangeError('Region duration must be a positive tick count.')
  }
  const track = project.tracks.find((item) => item.id === reference.trackId)
  const region = track?.regions.find((item) => item.id === reference.regionId)
  if (!region) throw new RangeError('Region no longer exists.')
  return resizeRegionBoundary(
    project,
    reference,
    'right',
    region.startTick + durationTicks,
  )
}

export function describeTickDelta(
  project: Project,
  deltaTicks: number,
): string {
  if (deltaTicks === 0) return '0 ticks'
  const sign = deltaTicks > 0 ? '+' : '−'
  const remaining = Math.abs(deltaTicks)
  const bar = ticksPerSnap(project, 'bar')
  const beat = ticksPerSnap(project, 'beat')
  const bars = Math.floor(remaining / bar)
  const beats = Math.floor((remaining % bar) / beat)
  const subBeatTicks = remaining % beat
  const parts: string[] = []
  if (bars) parts.push(`${bars} bar${bars === 1 ? '' : 's'}`)
  if (beats) parts.push(`${beats} beat${beats === 1 ? '' : 's'}`)
  if (subBeatTicks) parts.push(`${subBeatTicks} ticks`)
  return `${sign}${parts.join(' ')}`
}

export function describeMusicalDuration(
  project: Project,
  durationTicks: number,
): string {
  const bar = ticksPerSnap(project, 'bar')
  const beat = ticksPerSnap(project, 'beat')
  const bars = Math.floor(durationTicks / bar)
  const beats = Math.floor((durationTicks % bar) / beat)
  const ticks = durationTicks % beat
  const parts: string[] = []
  if (bars) parts.push(`${bars} bar${bars === 1 ? '' : 's'}`)
  if (beats) parts.push(`${beats} beat${beats === 1 ? '' : 's'}`)
  if (ticks) parts.push(`${ticks} ticks`)
  return parts.join(' ') || 'Less than one beat'
}

export function describeMusicalPosition(
  project: Project,
  tick: number,
): string {
  if (!Number.isSafeInteger(tick) || tick < 0) {
    throw new RangeError('Position must be a non-negative safe integer tick.')
  }
  const barTicks = ticksPerSnap(project, 'bar')
  const beatTicks = ticksPerSnap(project, 'beat')
  const barIndex = Math.floor(tick / barTicks)
  const beatPosition = tick - barIndex * barTicks
  const beatIndex = Math.floor(beatPosition / beatTicks)
  const remainingTicks = Math.round(beatPosition - beatIndex * beatTicks)
  return `Bar ${barIndex + 1}, Beat ${beatIndex + 1}${remainingTicks ? ` + ${remainingTicks} ticks` : ''}`
}
