import processorUrl from './processor.ts?worker&url'
import type { ScheduledNote } from './scheduler'
import type { Command, VoiceReport } from './synth'

export interface Instrument {
  readonly output: AudioNode
  schedule(event: ScheduledNote): void
  cancel(generation: number): void
  dispose(): void
}

export interface Mix {
  gain: number
  pan: number
}
export const defaultMix: Readonly<Mix> = { gain: 0.75, pan: 0 }
export const initialMaster = 0.6

export interface Device {
  readonly frame: number
  readonly rate: number
  readonly running: boolean
  resume(): Promise<void>
  reset(generation: number): void
  schedule(note: ScheduledNote): void
  mix(trackId: string, settings: Mix): void
  master(gain: number): void
  prune(ids: ReadonlySet<string>): void
  reports(): Iterable<VoiceReport>
  levels(): {
    trackPeak: number
    trackClipped: number
    masterPeak: number
    masterClipped: number
  }
  dispose(): void
}

export type OpenDevice = (
  suspended: () => void,
  failed: (reason: string) => void,
) => Device

function synthInstrument(
  context: AudioContext,
  report: (data: VoiceReport) => void,
  failed: (reason: string) => void,
): Instrument {
  const output = new AudioWorkletNode(context, 'intent-synth', {
    numberOfInputs: 0,
    numberOfOutputs: 1,
    outputChannelCount: [1],
  })
  function send(command: Command) {
    output.port.postMessage(command)
  }

  output.port.onmessage = (event: MessageEvent<VoiceReport>) =>
    report(event.data)
  output.onprocessorerror = () =>
    failed('Synth processor failed. Press Play to restart audio.')
  return {
    output,
    schedule: (note) => send({ type: 'note', note }),
    cancel: (generation) => send({ type: 'reset', generation }),
    dispose() {
      output.onprocessorerror = null
      output.port.onmessage = null
      send({ type: 'dispose' })
      output.port.close()
      output.disconnect()
    },
  }
}

export const openDevice: OpenDevice = (suspended, failed) => {
  if (typeof AudioContext === 'undefined') {
    throw new Error('This browser does not support Web Audio.')
  }

  const context = new AudioContext({ latencyHint: 'interactive' })
  let ready: Promise<void> | undefined
  let generation = 0
  let disposed = false
  const channels = new Map<
    string,
    {
      instrument: Instrument
      gain: GainNode
      pan: StereoPannerNode
      meter: AnalyserNode
    }
  >()
  const meters = new Map<string, VoiceReport>()
  const mixes = new Map<string, Mix>()
  const master = context.createGain()
  const masterMeter = context.createAnalyser()
  masterMeter.fftSize = 2048
  master.gain.value = initialMaster
  master.connect(masterMeter).connect(context.destination)
  context.onstatechange = () => {
    if (disposed) {
      return
    }

    if (context.state === 'closed') {
      failed('Audio device closed. Press Play to reconnect.')
    } else if (context.state !== 'running') {
      suspended()
    }
  }

  function release(id: string) {
    const channel = channels.get(id)
    if (!channel) {
      return
    }

    channel.instrument.dispose()
    channel.gain.disconnect()
    channel.pan.disconnect()
    channel.meter.disconnect()
    channels.delete(id)
    meters.delete(id)
  }
  function route(id: string) {
    const existing = channels.get(id)
    if (existing) {
      return existing
    }

    const instrument = synthInstrument(
      context,
      (data) => {
        if (data.generation === generation) {
          meters.set(id, data)
        }
      },
      failed,
    )
    const gain = context.createGain()
    const pan = context.createStereoPanner()
    const meter = context.createAnalyser()
    meter.fftSize = 2048
    const mix = mixes.get(id) ?? defaultMix
    gain.gain.value = mix.gain
    pan.pan.value = mix.pan
    instrument.output.connect(gain).connect(pan).connect(meter).connect(master)
    instrument.cancel(generation)
    const channel = { instrument, gain, pan, meter }
    channels.set(id, channel)
    return channel
  }
  return {
    get frame() {
      return Math.round(context.currentTime * context.sampleRate)
    },
    rate: context.sampleRate,
    get running() {
      return context.state === 'running'
    },
    async resume() {
      // Enter resume synchronously on the user interaction, before loading code.
      if (!context.audioWorklet) {
        throw new Error('AudioWorklet requires HTTPS or localhost.')
      }

      const running = context.resume()
      ready ??= context.audioWorklet.addModule(processorUrl).catch((error) => {
        ready = undefined
        throw error
      })
      await Promise.all([running, ready])
      if (context.state !== 'running') {
        throw new Error('Audio is suspended. Press Play to resume.')
      }
    },
    reset(next) {
      generation = next
      meters.clear()
      for (const { instrument } of channels.values()) {
        instrument.cancel(next)
      }
    },

    schedule(note) {
      route(note.trackId).instrument.schedule(note)
    },

    mix(id, value) {
      mixes.set(id, value)
      const channel = channels.get(id)
      channel?.gain.gain.setTargetAtTime(value.gain, context.currentTime, 0.008)
      channel?.pan.pan.setTargetAtTime(value.pan, context.currentTime, 0.008)
    },
    master(value) {
      master.gain.setTargetAtTime(value, context.currentTime, 0.008)
    },

    prune(ids) {
      for (const id of channels.keys()) {
        if (!ids.has(id)) {
          release(id)
        }
      }
      for (const id of mixes.keys()) {
        if (!ids.has(id)) {
          mixes.delete(id)
        }
      }
    },
    reports: () => meters.values(),
    levels() {
      const values = new Float32Array(2048)
      function sample(node: AnalyserNode) {
        node.getFloatTimeDomainData(values)
        let peak = 0
        let clipped = 0
        for (const value of values) {
          peak = Math.max(peak, Math.abs(value))
          if (Math.abs(value) > 1) {
            clipped++
          }
        }
        return { peak, clipped }
      }
      let trackPeak = 0
      let trackClipped = 0
      for (const channel of channels.values()) {
        const level = sample(channel.meter)
        trackPeak = Math.max(trackPeak, level.peak)
        trackClipped += level.clipped
      }
      const masterLevel = sample(masterMeter)
      return {
        trackPeak,
        trackClipped,
        masterPeak: masterLevel.peak,
        masterClipped: masterLevel.clipped,
      }
    },
    dispose() {
      if (disposed) {
        return
      }

      disposed = true
      context.onstatechange = null
      for (const id of channels.keys()) {
        release(id)
      }
      master.disconnect()
      masterMeter.disconnect()
      if (context.state !== 'closed') {
        void context.close().catch(() => {})
      }
    },
  }
}
