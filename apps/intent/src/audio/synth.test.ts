import { expect, it } from 'vitest'
import { Synth, voiceLimit } from './synth'

const note = {
  trackId: 't',
  id: 'a',
  start: 0,
  end: 10,
  startFrame: 20,
  endFrame: 80,
  generation: 0,
  pitch: 60,
  percussion: false,
  program: 0,
  velocity: 1,
  elapsedFrames: 0,
}
function block(synth: Synth, frame = 0, length = 128) {
  const samples = new Float32Array(length)
  synth.render(samples, frame)
  return samples
}

it('honours both edges inside a render quantum, and silence follows note-off', () => {
  const synth = new Synth(48000)
  synth.receive({ type: 'note', note })
  const audio = block(synth)

  expect(audio.slice(0, 20).every((sample) => sample === 0)).toBe(true)
  expect(audio.slice(20, 80).some((sample) => sample !== 0)).toBe(true)
  expect(audio.slice(80).every((sample) => sample === 0)).toBe(true)
  expect(synth.report.active).toBe(0)
})

it('preserves oscillator phase between variable-sized blocks and scales by velocity', () => {
  const fullBlockSynth = new Synth(48000)
  const splitBlockSynth = new Synth(48000)
  fullBlockSynth.receive({ type: 'note', note })
  splitBlockSynth.receive({ type: 'note', note: { ...note, velocity: 0.5 } })
  const full = block(fullBlockSynth)
  const split = [
    ...block(splitBlockSynth, 0, 41),
    ...block(splitBlockSynth, 41, 87),
  ]

  expect(split).toEqual([...full].map((sample) => sample / 2))
})

it('sums simultaneous voices, steals the oldest at capacity and frees all slots', () => {
  const synth = new Synth(48000)
  const one = new Synth(48000)
  const sustained = { ...note, endFrame: 200 }
  one.receive({ type: 'note', note: sustained })
  for (let i = 0; i <= voiceLimit; i++) {
    synth.receive({ type: 'note', note: { ...sustained, id: String(i) } })
  }
  const samples = block(synth)

  expect(samples[54]).toBeGreaterThan(block(one)[54] * voiceLimit)
  expect(synth.report).toMatchObject({ active: voiceLimit, stolen: 1 })
  block(synth, 128)
  expect(synth.report.active).toBe(0)
})

it('fades cancelled voices briefly while rejecting pending and stale generation events', () => {
  const synth = new Synth(1000)
  synth.receive({ type: 'note', note: { ...note, endFrame: 500 } })
  synth.receive({
    type: 'note',
    note: { ...note, startFrame: 148, endFrame: 236 },
  })
  block(synth)
  synth.receive({ type: 'reset', generation: 1 })
  synth.receive({
    type: 'note',
    note: { ...note, startFrame: 155, endFrame: 240 },
  })

  const fade = block(synth, 128, 16)
  expect(fade.slice(0, 4).some((sample) => sample !== 0)).toBe(true)
  expect(fade.slice(5).every((sample) => sample === 0)).toBe(true)
  expect(synth.report.active).toBe(0)
})

it('drops a late expired note and plays only a remaining tail', () => {
  const synth = new Synth(48000)
  synth.receive({ type: 'note', note })
  synth.receive({ type: 'note', note: { ...note, endFrame: 140 } })
  const samples = block(synth, 100)

  expect(synth.report).toMatchObject({ late: 2, expired: 1, active: 0 })
  expect(samples.slice(0, 40).some((sample) => sample !== 0)).toBe(true)
  expect(samples.slice(40).every((sample) => sample === 0)).toBe(true)
})

it('gives drum hits a finite decay and disposes even while sounding', () => {
  const synth = new Synth(1000)
  synth.receive({
    type: 'note',
    note: { ...note, pitch: 42, percussion: true, endFrame: 2000 },
  })
  const hit = block(synth)
  synth.receive({
    type: 'note',
    note: { ...note, startFrame: 130, endFrame: 2000 },
  })
  block(synth, 128)
  synth.receive({ type: 'dispose' })

  expect(hit.some((sample) => sample !== 0)).toBe(true)
  expect(hit.slice(110).every((sample) => sample === 0)).toBe(true)
  expect(block(synth, 256).every((sample) => sample === 0)).toBe(true)
  expect(synth.disposed).toBe(true)
})

it('bounds pending notes and admits new events after a reset', () => {
  const synth = new Synth(48000)
  for (let i = 0; i < 1025; i++) {
    synth.receive({ type: 'note', note })
  }
  synth.receive({ type: 'reset', generation: 1 })
  synth.receive({ type: 'note', note: { ...note, generation: 1 } })
  const output = block(synth)

  expect(synth.report.queueOverflow).toBe(1)
  expect(output.some((sample) => sample !== 0)).toBe(true)
})

it('retains a five millisecond release tail when replacing a sounding voice', () => {
  const synth = new Synth(1000)
  for (let i = 0; i < voiceLimit; i++) {
    synth.receive({
      type: 'note',
      note: { ...note, id: String(i), endFrame: 200 },
    })
  }
  synth.receive({
    type: 'note',
    note: { ...note, id: 'replacement', startFrame: 31, endFrame: 100 },
  })
  const output = block(synth, 0, 64)

  expect(synth.report.stolen).toBe(1)
  expect(output[31]).not.toBe(0)
})

it('reports pre-mix peaks and samples over full scale without limiting', () => {
  const synth = new Synth(48000)
  for (let i = 0; i < voiceLimit; i++) {
    synth.receive({
      type: 'note',
      note: { ...note, pitch: 69, startFrame: 4, endFrame: 1000 },
    })
  }
  block(synth, 0, 512)

  expect(synth.report.peak).toBeGreaterThan(1)
  expect(synth.report.clipped).toBeGreaterThan(0)
  const clipped = synth.report.clipped
  block(synth, 1024)
  synth.receive({ type: 'reset', generation: 1 })
  block(synth, 1152)

  expect(synth.report.peak).toBe(0)
  expect(synth.report.clipped).toBe(clipped)
})

it('keeps renderer counters across generation resets and fades a live edit from its current level', () => {
  const synth = new Synth(1000)
  const control = new Synth(1000)
  for (let i = 0; i < voiceLimit; i++) {
    for (const target of [synth, control]) {
      target.receive({
        type: 'note',
        note: { ...note, id: String(i), endFrame: 500 },
      })
    }
  }
  block(synth, 0, 64)
  block(control, 0, 64)
  synth.receive({ type: 'reset', generation: 1 })
  const faded = block(synth, 64, 8)
  const uninterrupted = block(control, 64, 1)

  expect(faded[0]).toBe(uninterrupted[0])
  expect(faded.slice(5).every((sample) => sample === 0)).toBe(true)
  expect(synth.report).toMatchObject({ generation: 1, active: 0, stolen: 0 })
})
