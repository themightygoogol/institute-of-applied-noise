import { PPQ } from '@ian/music-core'

function validateZoom(pixelsPerQuarterNote: number): void {
  if (!Number.isFinite(pixelsPerQuarterNote) || pixelsPerQuarterNote <= 0) {
    throw new RangeError('Zoom must be a finite positive number of pixels.')
  }
}

function validatePositiveInteger(value: number, name: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive safe integer.`)
  }
}

/** Convert a non-negative integer tick position to timeline-relative pixels. */
export function tickToPixel(
  ticks: number,
  pixelsPerQuarterNote: number,
): number {
  if (!Number.isSafeInteger(ticks) || ticks < 0) {
    throw new RangeError('Ticks must be a non-negative safe integer.')
  }
  validateZoom(pixelsPerQuarterNote)

  const pixels = (ticks / PPQ) * pixelsPerQuarterNote
  if (!Number.isFinite(pixels)) {
    throw new RangeError('Pixel position must be finite.')
  }

  return pixels
}

/** Convert a non-negative tick interval into shared pixel boundary positions. */
export function tickRangeToPixels(
  startTick: number,
  durationTicks: number,
  pixelsPerQuarterNote: number,
): { start: number; end: number; width: number } {
  if (!Number.isSafeInteger(startTick) || startTick < 0) {
    throw new RangeError('Start tick must be a non-negative safe integer.')
  }
  if (!Number.isSafeInteger(durationTicks) || durationTicks <= 0) {
    throw new RangeError('Duration ticks must be a positive safe integer.')
  }
  validateZoom(pixelsPerQuarterNote)

  const start = tickToPixel(startTick, pixelsPerQuarterNote)
  const endTick = startTick + durationTicks
  const end = Number.isSafeInteger(endTick)
    ? tickToPixel(endTick, pixelsPerQuarterNote)
    : start + tickToPixel(durationTicks, pixelsPerQuarterNote)

  if (!Number.isFinite(end)) {
    throw new RangeError('Pixel end position must be finite.')
  }

  return { start, end, width: end - start }
}

/**
 * Convert timeline-relative pixels to the nearest integer tick. Half ticks
 * round toward the next greater tick, matching Math.round for non-negative
 * coordinates.
 */
export function pixelToTick(
  pixels: number,
  pixelsPerQuarterNote: number,
): number {
  if (!Number.isFinite(pixels) || pixels < 0) {
    throw new RangeError('Pixels must be a finite non-negative number.')
  }
  validateZoom(pixelsPerQuarterNote)

  const ticks = Math.round((pixels / pixelsPerQuarterNote) * PPQ)
  if (!Number.isSafeInteger(ticks)) {
    throw new RangeError('Tick position must be a safe integer.')
  }

  return ticks
}

/** Compute scrollLeft that keeps a timeline point under a viewport point while zooming. */
export function scrollLeftForAnchoredZoom(
  scrollLeft: number,
  viewportX: number,
  timelineOriginX: number,
  currentZoom: number,
  nextZoom: number,
): number {
  if (![scrollLeft, viewportX, timelineOriginX].every(Number.isFinite)) {
    throw new RangeError('Zoom anchor coordinates must be finite.')
  }
  validateZoom(currentZoom)
  validateZoom(nextZoom)
  const timelinePosition = scrollLeft + viewportX - timelineOriginX
  const scaledPosition = (timelinePosition / currentZoom) * nextZoom
  return Math.max(0, timelineOriginX + scaledPosition - viewportX)
}

/** Return the pixel width of one denominator-note beat at the supplied zoom. */
export function pixelsPerBeat(
  pixelsPerQuarterNote: number,
  denominator: number,
): number {
  validateZoom(pixelsPerQuarterNote)
  validatePositiveInteger(denominator, 'Time signature denominator')
  if (!Number.isInteger(Math.log2(denominator))) {
    throw new RangeError('Time signature denominator must be a power of two.')
  }

  const ticks = (PPQ * 4) / denominator
  const pixels = (ticks / PPQ) * pixelsPerQuarterNote
  if (!Number.isFinite(pixels) || pixels <= 0) {
    throw new RangeError('Beat width must be finite and positive.')
  }

  return pixels
}

/** Return the pixel width of one measure for the supplied time signature. */
export function pixelsPerBar(
  pixelsPerQuarterNote: number,
  numerator: number,
  denominator: number,
): number {
  pixelsPerBeat(pixelsPerQuarterNote, denominator)
  validatePositiveInteger(numerator, 'Time signature numerator')
  const ticksPerBar = ((PPQ * 4) / denominator) * numerator
  const pixels = (ticksPerBar / PPQ) * pixelsPerQuarterNote
  if (!Number.isFinite(pixels) || pixels <= 0) {
    throw new RangeError('Bar width must be finite and positive.')
  }

  return pixels
}
