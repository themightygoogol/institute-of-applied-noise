import { describe, expect, it } from 'vitest'
import {
  pixelToTick,
  pixelsPerBeat,
  pixelsPerBar,
  scrollLeftForAnchoredZoom,
  tickRangeToPixels,
  tickToPixel,
} from './coordinates'

describe('timeline coordinates', () => {
  it('converts between ticks and pixels using pixels per quarter note', () => {
    expect(tickToPixel(480, 120)).toBe(60)
    expect(pixelToTick(60, 120)).toBe(480)
    expect(pixelToTick(tickToPixel(777, 88), 88)).toBe(777)
  })

  it('rounds pixel positions to the nearest tick, with half ticks rounding up', () => {
    const pixelsPerTick = 120 / 960

    expect(pixelToTick(pixelsPerTick * 1.49, 120)).toBe(1)
    expect(pixelToTick(pixelsPerTick * 1.5, 120)).toBe(2)
  })

  it('computes beat and bar widths from the time signature denominator', () => {
    expect(pixelsPerBeat(96, 4)).toBe(96)
    expect(pixelsPerBeat(96, 8)).toBe(48)
    expect(pixelsPerBar(96, 7, 8)).toBe(336)
  })

  it('preserves fractional coordinates and shares boundaries between adjacent ranges', () => {
    const zoom = 91.35
    const firstRegion = tickRangeToPixels(0, 777, zoom)
    const secondRegion = tickRangeToPixels(777, 991, zoom)

    expect(firstRegion.end).toBe(secondRegion.start)
    expect(firstRegion.width).toBe(firstRegion.end - firstRegion.start)
    expect(firstRegion.end % 1).not.toBe(0)
  })

  it('keeps the musical point under a pointer stationary while zooming', () => {
    const nextScroll = scrollLeftForAnchoredZoom(300, 400, 192, 100, 200)
    const before = 300 + 400 - 192
    const after = 192 + (before / 100) * 200 - nextScroll

    expect(after).toBe(400)
  })

  it.each([
    [-1, 100],
    [0.5, 100],
    [Number.MAX_SAFE_INTEGER + 1, 100],
    [100, 0],
    [100, Number.POSITIVE_INFINITY],
  ])(
    'rejects invalid tick-to-pixel inputs: %s ticks at %s px/qn',
    (ticks, zoom) => {
      expect(() => tickToPixel(ticks, zoom)).toThrow(RangeError)
    },
  )

  it.each([
    [-1, 100],
    [Number.NaN, 100],
    [100, 0],
    [100, Number.POSITIVE_INFINITY],
  ])(
    'rejects invalid pixel-to-tick inputs: %s pixels at %s px/qn',
    (pixels, zoom) => {
      expect(() => pixelToTick(pixels, zoom)).toThrow(RangeError)
    },
  )

  it('rejects conversions that produce unsafe or non-finite coordinates', () => {
    expect(() => pixelToTick(Number.MAX_VALUE, 1)).toThrow(RangeError)
    expect(() =>
      tickToPixel(Number.MAX_SAFE_INTEGER, Number.MAX_VALUE),
    ).toThrow(RangeError)
  })

  it('rejects invalid meter values for beat and bar widths', () => {
    expect(() => pixelsPerBeat(96, 0)).toThrow(RangeError)
    expect(() => pixelsPerBeat(96, 3)).toThrow(RangeError)
    expect(() => pixelsPerBar(96, 0, 4)).toThrow(RangeError)
    expect(() => pixelsPerBar(0, 4, 4)).toThrow(RangeError)
    expect(() => pixelsPerBar(96, 4, 3)).toThrow(RangeError)
  })
})
