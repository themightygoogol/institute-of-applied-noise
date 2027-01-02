import type { PlaybackNote, Score } from './score'

export const defaultTiming = { intervalMs: 25, horizonMs: 100 }
export type Timing = typeof defaultTiming
export interface ScheduledNote extends PlaybackNote {
  readonly startFrame: number
  readonly endFrame: number
  readonly elapsedFrames: number
  readonly generation: number
}

export function diagnostics() {
  return {
    wakeDelayMs: 0,
    maxWakeDelayMs: 0,
    missedDeadlines: 0,
    recoveries: 0,
    lateEvents: 0,
    scheduledEvents: 0,
  }
}

// One cursor per uninterrupted run. Window endpoints and loop origins are
// integer context frames, so adjacent windows never own the same attack.
export class Scheduler {
  private readonly framesPerTick: number
  private readonly length: number
  private readonly origin: number
  private readonly firstFrame: number
  private until: number
  private lastWake?: number
  private readonly rate: number
  private readonly score: Score
  private readonly loop: boolean
  private readonly generation: number
  private readonly timing: Timing

  constructor(
    score: Score,
    rate: number,
    startFrame: number,
    tick: number,
    loop: boolean,
    generation: number,
    timing = defaultTiming,
  ) {
    this.score = score
    this.rate = rate
    this.framesPerTick = score.secondsPerTick * rate
    this.length = Math.max(1, Math.round(score.endTick * this.framesPerTick))
    if (!Number.isSafeInteger(this.length) || this.framesPerTick <= 0) {
      throw new RangeError('Project exceeds audio clock range')
    }
    this.origin = startFrame - Math.round(tick * this.framesPerTick)
    this.firstFrame = startFrame
    this.until = startFrame
    this.loop = loop
    this.generation = generation
    this.timing = timing
  }

  position(frame: number) {
    const elapsed = Math.max(frame, this.firstFrame) - this.origin
    if (!this.loop && elapsed >= this.length) {
      return this.score.endTick
    }

    return (elapsed % this.length) / this.framesPerTick
  }

  fill(
    now: number,
    stats: ReturnType<typeof diagnostics>,
    emit: (event: ScheduledNote) => void,
  ) {
    if (this.lastWake !== undefined) {
      stats.wakeDelayMs = Math.max(
        0,
        ((now - this.lastWake) * 1000) / this.rate - this.timing.intervalMs,
      )
      stats.maxWakeDelayMs = Math.max(stats.maxWakeDelayMs, stats.wakeDelayMs)
    }

    this.lastWake = now
    const missed = now > this.until
    if (missed) {
      stats.missedDeadlines++
      stats.recoveries++
    }

    const from = Math.max(now, this.until)
    const to = now + Math.ceil((this.rate * this.timing.horizonMs) / 1000)
    if (to <= from) {
      return
    }

    // Skip whole elapsed loops in constant time. Only chase notes that
    // weren't already queued (including long notes crossing a missed wake).
    let base =
      this.origin +
      (this.loop
        ? Math.floor((from - this.origin) / this.length) * this.length
        : 0)
    while (base < to) {
      const notes = this.score.notes
      let low = 0
      let high = notes.length
      if (!missed && this.until !== this.firstFrame) {
        while (low < high) {
          const mid = (low + high) >>> 1
          if (base + Math.round(notes[mid].start * this.framesPerTick) < from) {
            low = mid + 1
          } else {
            high = mid
          }
        }
      }
      for (let i = low; i < notes.length; i++) {
        const note = notes[i]
        const onset = base + Math.round(note.start * this.framesPerTick)
        if (onset >= to) {
          break
        }
        if (onset < this.until && this.until !== this.firstFrame) {
          continue
        }

        const endFrame =
          base +
          Math.min(this.length, Math.round(note.end * this.framesPerTick))
        const startFrame = Math.max(from, onset)
        if (endFrame <= startFrame) {
          continue
        }
        if (missed && onset < now) {
          stats.lateEvents++
        }

        emit({
          ...note,
          startFrame,
          endFrame,
          elapsedFrames: startFrame - onset,
          generation: this.generation,
        })
        stats.scheduledEvents++
      }
      if (!this.loop) {
        break
      }
      base += this.length
    }
    this.until = to
  }
}
