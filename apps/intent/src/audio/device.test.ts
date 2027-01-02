import { afterEach, expect, it, vi } from 'vitest'
import { openDevice } from './device'

class NodeDouble {
  connect = vi.fn((target: NodeDouble) => target)
  disconnect = vi.fn()
}
class Channel extends NodeDouble {
  static instances: Channel[] = []
  port = { postMessage: vi.fn(), close: vi.fn() }
  onprocessorerror?: () => void
  constructor() {
    super()
    Channel.instances.push(this)
  }
}
class Gain extends NodeDouble {
  gain = { value: 1, setTargetAtTime: vi.fn() }
}
class Pan extends NodeDouble {
  pan = { value: 0, setTargetAtTime: vi.fn() }
}
class Meter extends NodeDouble {
  fftSize = 0
  value = 0
  getFloatTimeDomainData = vi.fn((values: Float32Array) =>
    values.fill(this.value),
  )
}
class Context {
  state = 'running'
  currentTime = 1
  sampleRate = 48000
  audioWorklet = { addModule: vi.fn(async () => {}) }
  destination = new NodeDouble()
  createGain = vi.fn(() => new Gain())
  createStereoPanner = vi.fn(() => new Pan())
  createAnalyser = vi.fn(() => new Meter())
  resume = vi.fn(async () => {})
  close = vi.fn(async () => {})
  onstatechange?: () => void
}
afterEach(() => {
  vi.unstubAllGlobals()
  Channel.instances = []
})
it('loads once, isolates track strips and releases removed instruments and the master', async () => {
  const context = new Context()
  vi.stubGlobal(
    'AudioContext',
    class {
      constructor() {
        return context
      }
    },
  )
  vi.stubGlobal('AudioWorkletNode', Channel)
  const suspend = vi.fn()
  const failure = vi.fn()
  const device = openDevice(suspend, failure)
  await device.resume()
  await device.resume()
  device.reset(2)
  const event = {
    id: 'a',
    trackId: 't',
    pitch: 60,
    velocity: 1,
    program: 0,
    percussion: false,
    start: 0,
    end: 960,
    startFrame: 48000,
    endFrame: 72000,
    elapsedFrames: 0,
    generation: 2,
  }
  device.schedule(event)
  device.schedule({ ...event, id: 'b' })
  device.schedule({ ...event, trackId: 'other' })
  const [first, second] = Channel.instances
  const [master, a, b] = context.createGain.mock.results.map((r) => r.value)
  const [left, right] = context.createStereoPanner.mock.results.map(
    (r) => r.value,
  )
  device.mix('t', { gain: 0.25, pan: -1 })
  device.master(0.5)

  expect(context.audioWorklet.addModule).toHaveBeenCalledTimes(1)
  expect(Channel.instances).toHaveLength(2)
  expect(first.connect).toHaveBeenCalledWith(a)
  expect(second.connect).toHaveBeenCalledWith(b)
  expect(a.connect).toHaveBeenCalledWith(left)
  expect(b.connect).toHaveBeenCalledWith(right)
  expect(left.connect).toHaveBeenCalledWith(
    context.createAnalyser.mock.results[1].value,
  )
  expect(right.connect).toHaveBeenCalledWith(
    context.createAnalyser.mock.results[2].value,
  )
  expect(
    context.createAnalyser.mock.results[1].value.connect,
  ).toHaveBeenCalledWith(master)
  expect(master.connect).toHaveBeenCalledWith(
    context.createAnalyser.mock.results[0].value,
  )
  expect(
    context.createAnalyser.mock.results[0].value.connect,
  ).toHaveBeenCalledWith(context.destination)
  expect(device.levels()).toMatchObject({
    trackPeak: 0,
    trackClipped: 0,
    masterPeak: 0,
    masterClipped: 0,
  })
  context.createAnalyser.mock.results[1].value.value = 1.25
  context.createAnalyser.mock.results[0].value.value = -1.1
  expect(device.levels()).toMatchObject({
    trackPeak: 1.25,
    trackClipped: 2048,
    masterClipped: 2048,
  })
  expect(device.levels().masterPeak).toBeCloseTo(1.1)
  expect(a.gain.setTargetAtTime).toHaveBeenCalledWith(0.25, 1, 0.008)
  expect(left.pan.setTargetAtTime).toHaveBeenCalledWith(-1, 1, 0.008)
  expect(b.gain.setTargetAtTime).not.toHaveBeenCalled()
  expect(master.gain.setTargetAtTime).toHaveBeenCalledWith(0.5, 1, 0.008)
  device.reset(3)
  expect(first.port.postMessage).toHaveBeenLastCalledWith({
    type: 'reset',
    generation: 3,
  })
  device.prune(new Set(['other']))
  expect(first.port.close).toHaveBeenCalledOnce()
  expect(second.disconnect).not.toHaveBeenCalled()
  context.state = 'suspended'
  context.onstatechange?.()
  second.onprocessorerror?.()
  expect(suspend).toHaveBeenCalledOnce()
  expect(failure).toHaveBeenCalledOnce()
  device.dispose()
  device.dispose()
  expect(second.disconnect).toHaveBeenCalledOnce()
  expect(master.disconnect).toHaveBeenCalledOnce()
  expect(context.close).toHaveBeenCalledOnce()
})
