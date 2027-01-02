import type { ScheduledNote } from './scheduler'

export type Command =
  | { type: 'reset'; generation: number }
  | { type: 'note'; note: ScheduledNote }
  | { type: 'dispose' }

export interface VoiceReport {
  generation: number
  active: number
  late: number
  expired: number
  queueOverflow: number
  stolen: number
  peak: number
  clipped: number
}

export const voiceLimit = 32
const capacity = 1024
const tau = Math.PI * 2

// One fixed-size FIFO and one voice pool per track. Messages arrive in
// nondecreasing onset order. Each attack carries its own absolute note-off.
export class Synth {
  readonly report: VoiceReport = {
    generation: 0,
    active: 0,
    late: 0,
    expired: 0,
    queueOverflow: 0,
    stolen: 0,
    peak: 0,
    clipped: 0,
  }
  private readonly queue = new Array<ScheduledNote | undefined>(capacity)
  private readonly voices = Array.from({ length: voiceLimit }, () => ({
    start: 0,
    end: 0,
    elapsed: 0,
    phaseStep: 0,
    level: 0,
    harmonic: 0,
    drum: 0,
    noise: 1,
    cancel: false,
    fadeUntil: 0,
    fadeLevel: 1,
  }))
  private head = 0
  private size = 0
  private readonly rate: number
  private readonly attack: number
  private readonly release: number
  private readonly fade: number
  private peak = 0
  private clipped = 0
  private readonly tails = Array.from({ length: voiceLimit }, () => ({
    start: 0,
    elapsed: 0,
    phaseStep: 0,
    level: 0,
    harmonic: 0,
    drum: 0,
    noise: 1,
    remaining: 0,
  }))
  private tailCursor = 0
  disposed = false

  constructor(rate: number) {
    this.rate = rate
    this.attack = rate * 0.004
    this.release = rate * 0.012
    this.fade = Math.max(1, Math.ceil(rate * 0.005))
  }

  receive(message: Command) {
    if (this.disposed) {
      return
    }

    if (message.type === 'note') {
      const note = message.note
      if (note.generation !== this.report.generation) {
        return
      }

      if (this.size === capacity) {
        this.report.queueOverflow++
        return
      }

      this.queue[(this.head + this.size) % capacity] = note
      this.size++
      return
    }

    if (message.type === 'reset') {
      if (message.generation <= this.report.generation) {
        return
      }
      this.report.generation = message.generation
    } else {
      this.disposed = true
    }

    if (message.type === 'reset') {
      this.head = 0
      this.size = 0
      this.queue.fill(undefined)
      for (const tail of this.tails) {
        tail.remaining = 0
      }
      for (const voice of this.voices) {
        if (voice.end > 0) {
          voice.cancel = true
        }
      }
      return
    }

    this.head = 0
    this.size = 0
    this.report.active = 0
    this.queue.fill(undefined)
    for (const voice of this.voices) {
      voice.end = 0
    }
  }

  private start(note: ScheduledNote, frame: number) {
    if (note.startFrame < frame) {
      this.report.late++
    }

    if (note.endFrame <= frame) {
      this.report.expired++
      return
    }

    const drum = !note.percussion
      ? 0
      : note.pitch === 35 || note.pitch === 36
        ? 1
        : note.pitch === 42 || note.pitch === 44 || note.pitch === 46
          ? 2
          : 3

    const elapsed = note.elapsedFrames + frame - note.startFrame
    const end = drum
      ? Math.min(
          note.endFrame,
          frame + Math.ceil(this.rate * (drum === 2 ? 0.09 : 0.32)) - elapsed,
        )
      : note.endFrame
    if (end <= frame) {
      this.report.expired++
      return
    }

    let slot = this.voices[0]
    for (let voiceIndex = 0; voiceIndex < voiceLimit; voiceIndex++) {
      const voice = this.voices[voiceIndex]
      if (voice.end <= frame) {
        slot = voice
        break
      }

      if (voice.start < slot.start) {
        slot = voice
      }
    }

    if (slot.end > frame) {
      this.report.stolen++
      const tail = this.tails[this.tailCursor]
      this.tailCursor = (this.tailCursor + 1) % this.tails.length
      const priorAge = frame - slot.start
      const priorEnvelope = Math.min(
        1,
        priorAge / this.attack,
        slot.fadeUntil
          ? (slot.fadeLevel * (slot.fadeUntil - frame)) / this.fade
          : (slot.end - frame) / this.release,
      )
      Object.assign(tail, {
        start: frame,
        elapsed: frame - slot.start + slot.elapsed,
        phaseStep: slot.phaseStep,
        level: slot.level * Math.max(0, priorEnvelope),
        harmonic: slot.harmonic,
        drum: slot.drum,
        noise: slot.noise,
        remaining: this.fade,
      })
    }

    slot.start = frame
    slot.cancel = false
    slot.fadeUntil = 0
    slot.fadeLevel = 1
    slot.elapsed = elapsed
    slot.end = end
    slot.drum = drum
    slot.noise = 1 + note.pitch
    slot.level = note.velocity * 0.13
    const hz =
      drum === 1 ? 52 : drum ? 185 : 440 * 2 ** ((note.pitch - 69) / 12)

    slot.phaseStep = (tau * hz) / this.rate
    // A small set of colours, not an emulation of GM presets.
    slot.harmonic =
      hz * 2 < this.rate / 2
        ? ((Math.floor((note.program ?? 0) / 8) % 4) + 1) * 0.09
        : 0
  }

  render(output: Float32Array, firstFrame: number) {
    output.fill(0)
    this.peak = 0
    this.clipped = 0
    if (this.disposed) {
      return
    }

    if (
      !this.report.active &&
      !this.size &&
      !this.tails.some((t) => t.remaining)
    ) {
      this.report.peak = 0
      return
    }

    for (const voice of this.voices) {
      if (voice.cancel) {
        const age = firstFrame - voice.start
        voice.fadeLevel = Math.max(
          0,
          Math.min(
            1,
            age / this.attack,
            (voice.end - firstFrame) / this.release,
          ),
        )
        voice.end = Math.min(voice.end, firstFrame + this.fade)
        voice.fadeUntil = firstFrame + this.fade
        voice.cancel = false
      }
    }

    const limit = firstFrame + output.length
    let frame = firstFrame
    while (frame < limit) {
      const next = this.size ? this.queue[this.head] : undefined
      if (next && next.startFrame <= frame) {
        this.queue[this.head] = undefined
        this.head = (this.head + 1) % capacity
        this.size--
        this.start(next, frame)
        continue
      }

      const until = next ? Math.min(next.startFrame, limit) : limit
      let active = 0
      for (let voiceIndex = 0; voiceIndex < voiceLimit; voiceIndex++) {
        const voice = this.voices[voiceIndex]
        if (voice.end <= frame) {
          continue
        }

        if (voice.end > until) {
          active++
        }
        const stop = Math.min(until, voice.end)
        for (let sampleFrame = frame; sampleFrame < stop; sampleFrame++) {
          const age = sampleFrame - voice.start
          const phase = (age + voice.elapsed) * voice.phaseStep
          const envelope = voice.fadeUntil
            ? Math.min(1, age / this.attack) *
              voice.fadeLevel *
              Math.max(0, (voice.fadeUntil - sampleFrame) / this.fade)
            : Math.min(
                1,
                age / this.attack,
                (voice.end - sampleFrame) / this.release,
              )

          let sample: number
          if (voice.drum) {
            const elapsedSeconds = (age + voice.elapsed) / this.rate
            voice.noise = (Math.imul(1664525, voice.noise) + 1013904223) | 0
            const noise = voice.noise / 2147483648
            sample =
              voice.drum === 1
                ? Math.sin(phase + 10 * (1 - Math.exp(-70 * elapsedSeconds))) *
                  Math.exp(-13 * elapsedSeconds)
                : voice.drum === 2
                  ? noise * Math.exp(-48 * elapsedSeconds)
                  : (noise * 0.75 + 0.25 * Math.sin(phase)) *
                    Math.exp(-16 * elapsedSeconds)
          } else {
            sample = Math.sin(phase) + voice.harmonic * Math.sin(2 * phase)
          }
          output[sampleFrame - firstFrame] += sample * envelope * voice.level
        }
      }

      for (let sampleFrame = frame; sampleFrame < until; sampleFrame++) {
        for (const tail of this.tails) {
          if (!tail.remaining) {
            continue
          }

          const age = sampleFrame - tail.start
          const phase = (age + tail.elapsed) * tail.phaseStep
          const envelope = tail.remaining / this.fade
          let sample: number
          if (tail.drum) {
            const elapsedSeconds = (age + tail.elapsed) / this.rate
            tail.noise = (Math.imul(1664525, tail.noise) + 1013904223) | 0
            const noise = tail.noise / 2147483648
            sample =
              tail.drum === 1
                ? Math.sin(phase + 10 * (1 - Math.exp(-70 * elapsedSeconds))) *
                  Math.exp(-13 * elapsedSeconds)
                : tail.drum === 2
                  ? noise * Math.exp(-48 * elapsedSeconds)
                  : (noise * 0.75 + 0.25 * Math.sin(phase)) *
                    Math.exp(-16 * elapsedSeconds)
          } else {
            sample = Math.sin(phase) + tail.harmonic * Math.sin(2 * phase)
          }
          output[sampleFrame - firstFrame] += sample * envelope * tail.level
          tail.remaining--
        }
        const value = output[sampleFrame - firstFrame]
        this.peak = Math.max(this.peak, Math.abs(value))
        if (Math.abs(value) > 1) {
          this.clipped++
        }
      }

      this.report.active = active
      frame = until
    }
    this.report.peak = this.peak
    this.report.clipped += this.clipped
  }
}
