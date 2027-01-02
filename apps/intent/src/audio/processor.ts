import { Synth } from './synth'
import type { Command } from './synth'

// Worklet globals are supplied by AudioWorkletGlobalScope, outside lib.dom.
declare const currentFrame: number
declare const sampleRate: number
declare class AudioWorkletProcessor {
  readonly port: MessagePort
}
declare function registerProcessor(
  name: string,
  ctor: typeof IntentProcessor,
): void

class IntentProcessor extends AudioWorkletProcessor {
  private readonly synth = new Synth(sampleRate)
  private reportAt = 0
  private lastActive = -1
  private lastLate = -1
  private lastExpired = -1
  private lastOverflow = -1
  private lastStolen = -1
  private lastGeneration = -1
  private lastClipped = -1

  constructor() {
    super()
    this.port.onmessage = (event: MessageEvent<Command>) =>
      this.synth.receive(event.data)
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]) {
    if (this.synth.disposed) {
      return false
    }

    const channel = outputs[0]?.[0]
    if (channel) {
      this.synth.render(channel, currentFrame)
    }

    if (currentFrame >= this.reportAt) {
      const report = this.synth.report
      if (
        this.lastActive !== report.active ||
        this.lastLate !== report.late ||
        this.lastExpired !== report.expired ||
        this.lastOverflow !== report.queueOverflow ||
        this.lastStolen !== report.stolen ||
        this.lastGeneration !== report.generation ||
        this.lastClipped !== report.clipped ||
        report.peak > 0
      ) {
        this.port.postMessage(report)
        this.lastActive = report.active
        this.lastLate = report.late
        this.lastExpired = report.expired
        this.lastOverflow = report.queueOverflow
        this.lastStolen = report.stolen
        this.lastGeneration = report.generation
        this.lastClipped = report.clipped
      }
      this.reportAt = currentFrame + sampleRate / 10
    }
    return true
  }
}
registerProcessor('intent-synth', IntentProcessor)
