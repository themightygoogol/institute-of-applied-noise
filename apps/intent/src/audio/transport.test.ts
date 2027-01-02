import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Project } from '@ian/music-core'
import { createProjectStore } from '../state/projectStore'
import type { Device, OpenDevice } from './device'
import { createTransport } from './transport'
import type { ScheduledNote } from './scheduler'

const note = {
  id: 'a',
  startTick: 0,
  durationTicks: 960,
  pitch: 64,
  velocity: 0.9,
}
const region = {
  id: 'r',
  name: 'Test',
  startTick: 0,
  durationTicks: 960,
  notes: [note],
}
const project: Project = {
  id: 'p',
  name: 'Test',
  bpm: 60,
  timeSignature: { numerator: 4, denominator: 4 },
  tracks: [{ name: 'Keys', id: 't', regions: [region] }],
}

function setup() {
  const store = createProjectStore(project)
  const events: ScheduledNote[] = []
  const device = {
    frame: 0,
    rate: 960,
    running: true,
    resume: vi.fn(async () => {}),
    dispose: vi.fn(),
    reset: vi.fn(() => {
      events.length = 0
    }),
    schedule: (note: ScheduledNote) => {
      events.push(note)
    },
    mix: vi.fn(),
    master: vi.fn(),
    prune: vi.fn(),
    reports: () => [],
    levels: () => ({
      trackPeak: 0,
      trackClipped: 0,
      masterPeak: 0,
      masterClipped: 0,
    }),
  } satisfies Device
  const open = vi.fn<OpenDevice>(() => device)
  const transport = createTransport(store, open)
  function advance(frames: number) {
    device.frame += frames
    vi.advanceTimersByTime(25)
  }
  return { transport, open, store, device, events, advance }
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

it('opens on demand once and reads position directly from the audio clock', async () => {
  const { transport, open, device, store } = setup()
  transport.seek(240)
  transport.setMaster(0.4)
  transport.setMix('t', { gain: 0.3, pan: -1 })

  expect(open).not.toHaveBeenCalled()
  await Promise.all([transport.play(), transport.play()])
  device.frame = 255

  expect(transport.position()).toBe(480)
  expect(vi.getTimerCount()).toBe(1)
  expect(open).toHaveBeenCalledTimes(1)
  expect(device.master).toHaveBeenCalledWith(0.4)
  expect(device.mix).toHaveBeenCalledWith('t', { gain: 0.3, pan: -1 })
  expect(store.canUndo()).toBe(false)
})

it('cancels on seek, pause and stop and chases spanning notes on resume', async () => {
  const { transport, events, device, advance, open } = setup()
  await transport.play()
  const original = events[0]
  transport.seek(480)
  const pickup = events[0]
  advance(115)
  transport.pause()
  advance(250)

  expect(pickup.generation).toBeGreaterThan(original.generation)
  expect(pickup).toMatchObject({ elapsedFrames: 480, endFrame: 495 })
  expect(events).toHaveLength(0)
  expect(transport.position()).toBe(580)
  expect(vi.getTimerCount()).toBe(0)
  await transport.play()

  expect(events[0].elapsedFrames).toBe(580)
  expect(open).toHaveBeenCalledTimes(1)
  expect(device.resume).toHaveBeenCalledTimes(2)
  transport.stop()
  expect(transport.position()).toBe(0)
  expect(events).toHaveLength(0)
  expect(transport.getSnapshot().phase).toBe('stopped')
})

it('cancels prequeued loop events on disabling repeat and stops at the end', async () => {
  const { transport, events, advance } = setup()
  transport.toggleLoop()
  transport.seek(930)
  await transport.play()

  expect(events.map((note) => note.startFrame)).toEqual([15, 45])
  advance(20)
  transport.toggleLoop()

  expect(events).toHaveLength(1)
  advance(100)
  expect(transport.position()).toBe(0)
  expect(vi.getTimerCount()).toBe(0)
})

it('recompiles edits and undo, preserving tick across tempo changes and ignoring renames', async () => {
  const { transport, events, device, advance, store } = setup()
  await transport.play()
  advance(255)
  const initial = events[0]
  store.update((project) => ({ ...project, name: 'New name' }))

  expect(events[0]).toBe(initial)
  store.update((project) => ({ ...project, bpm: 120 }))

  expect(transport.position()).toBe(240)
  expect(events[0].endFrame - events[0].startFrame).toBe(360)
  store.update((project) => ({ ...project, tracks: [] }))

  expect(device.prune).toHaveBeenLastCalledWith(new Set())
  expect(events).toEqual([])
  expect(transport.getSnapshot().phase).toBe('stopped')
  store.undo()
  await transport.play()
  store.update((project) => ({
    ...project,
    tracks: [
      {
        ...project.tracks[0],
        program: 27,
        regions: [{ ...region, notes: [{ ...note, pitch: 67 }] }],
      },
    ],
  }))

  expect(events[0]).toMatchObject({ program: 27, pitch: 67 })
  store.undo()
  expect(events[0].pitch).toBe(64)
})

it('pauses on suspension and tears down the timer, store subscription and device once', async () => {
  const { transport, open, device, store, events, advance } = setup()
  await transport.play()
  advance(175)
  open.mock.calls[0][0]()

  expect(transport.position()).toBe(160)
  expect(transport.getSnapshot().phase).toBe('paused')
  expect(events).toEqual([])
  await transport.play()
  transport.dispose()
  transport.dispose()
  store.update((project) => ({ ...project, bpm: 42 }))
  await transport.play()

  expect(device.dispose).toHaveBeenCalledTimes(1)
  expect(device.prune).not.toHaveBeenCalled()
  expect(vi.getTimerCount()).toBe(0)
  expect(transport.getSnapshot().phase).toBe('disposed')
})

it('does not restart when an obsolete asynchronous Play finishes', async () => {
  const { transport, device } = setup()
  let release = () => {}
  device.resume.mockReturnValueOnce(
    new Promise<void>((resolve) => {
      release = resolve
    }),
  )
  const pending = transport.play()
  transport.stop()
  release()
  await pending

  expect(transport.getSnapshot().phase).toBe('stopped')
  expect(vi.getTimerCount()).toBe(0)
})

it('surfaces initialization and processor failures and permits an explicit retry', async () => {
  const { transport, open, device } = setup()
  device.resume.mockRejectedValueOnce(new Error('Cannot load processor'))
  await transport.play()

  expect(transport.getSnapshot().message).toBe('Cannot load processor')
  expect(device.dispose).toHaveBeenCalledOnce()
  await transport.play()
  open.mock.calls[1][1]('Processor failed')

  expect(transport.getSnapshot()).toMatchObject({
    phase: 'paused',
    message: 'Processor failed',
  })
  expect(vi.getTimerCount()).toBe(0)
})

it('bounds a blocked resume and rejects its eventual completion', async () => {
  const { transport, device } = setup()
  let release = () => {}
  device.resume.mockReturnValueOnce(
    new Promise<void>((resolve) => {
      release = resolve
    }),
  )
  const pending = transport.play()
  vi.advanceTimersByTime(10000)
  release()
  await pending

  expect(transport.getSnapshot().message).toContain('permissions')
  expect(device.dispose).toHaveBeenCalledOnce()
  expect(vi.getTimerCount()).toBe(0)
})

it('holds tick position without introducing a new startup delay for each live edit', async () => {
  const { transport, store, advance, events } = setup()
  await transport.play()
  advance(115)
  for (const pitch of [52, 64, 74]) {
    store.update((project) => ({
      ...project,
      tracks: [
        {
          ...project.tracks[0],
          regions: [{ ...region, notes: [{ ...note, pitch }] }],
        },
      ],
    }))
    advance(5)
  }

  expect(transport.position()).toBe(115)
  expect(events).toHaveLength(1)
  expect(events[0].pitch).toBe(74)
  expect(vi.getTimerCount()).toBe(1)
})
