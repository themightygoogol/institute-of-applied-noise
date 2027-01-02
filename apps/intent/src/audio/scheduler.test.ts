import { expect, it } from 'vitest'
import { Scheduler, diagnostics } from './scheduler'
import type { ScheduledNote } from './scheduler'

const note = {
  trackId: 'track',
  pitch: 60,
  velocity: 1,
  program: 1,
  percussion: false,
}
const score = {
  secondsPerTick: 0.001,
  endTick: 500,
  notes: [
    { ...note, id: 'held', start: 0, end: 490 },
    { ...note, id: 'edge', start: 100, end: 120 },
    { ...note, id: 'late', start: 140, end: 300 },
    { ...note, id: 'future', start: 310, end: 400 },
  ],
}
function harness(loop = false, tick = 0) {
  const events: ScheduledNote[] = []
  const stats = diagnostics()
  const scheduler = new Scheduler(score, 1000, 0, tick, loop, 1)
  return {
    events,
    stats,
    scheduler,
    wake: (frame: number) =>
      scheduler.fill(frame, stats, (note) => events.push(note)),
  }
}

it('uses contiguous half-open windows and schedules an attack only once', () => {
  const { events, wake, stats } = harness()
  wake(0)
  const first = events.slice()
  for (const frame of [0, 25, 25, 50, 75, 100]) {
    wake(frame)
  }

  expect(first.map((n) => n.id)).toEqual(['held'])
  expect(events.map((n) => n.id)).toEqual(['held', 'edge', 'late'])
  expect(stats.scheduledEvents).toBe(3)
  expect(stats.missedDeadlines).toBe(0)
})

it('simulates a 250 ms main thread stall, preserving existing holds and skipping elapsed notes', () => {
  const { wake, events, stats, scheduler } = harness()
  wake(0)
  wake(250)
  wake(275)

  expect(events.map((n) => n.id)).toEqual(['held', 'late', 'future'])
  expect(events[1]).toMatchObject({
    startFrame: 250,
    endFrame: 300,
    elapsedFrames: 110,
  })
  expect(events[2].startFrame).toBe(310)
  expect(scheduler.position(275)).toBe(275)
  expect(stats).toMatchObject({
    maxWakeDelayMs: 225,
    missedDeadlines: 1,
    recoveries: 1,
    lateEvents: 1,
  })
})

it('picks up sounding notes on seek and schedules the next loop before crossing it', () => {
  const { wake, events, scheduler } = harness(true, 450)
  wake(0)
  wake(25)
  wake(50)

  expect(events.map((n) => [n.id, n.startFrame, n.endFrame])).toEqual([
    ['held', 0, 40],
    ['held', 50, 540],
  ])
  expect(scheduler.position(50)).toBe(0)
})

it('skips elapsed cycles without replaying a backlog', () => {
  const { wake, events, scheduler } = harness(true)
  wake(0)
  wake(50250)

  expect(events.map((n) => n.id)).toEqual(['held', 'held', 'late', 'future'])
  expect(scheduler.position(50250)).toBe(250)
  expect(events[1].endFrame).toBe(50490)
})

it('anchors fractional tick lengths to the same loop boundary across many passes', () => {
  const scheduler = new Scheduler(
    { ...score, secondsPerTick: 60 / 137 / 960 },
    44100,
    20,
    0,
    true,
    1,
    { intervalMs: 10, horizonMs: 40 },
  )
  const stats = diagnostics()
  const events: ScheduledNote[] = []
  const period = Math.round(((500 * 60) / 137 / 960) * 44100)
  scheduler.fill(0, stats, (n) => events.push(n))
  scheduler.fill(20 + period * 10000, stats, (n) => events.push(n))

  expect(
    events.filter((note) => note.id === 'held').map((note) => note.startFrame),
  ).toEqual([20, 20 + period * 10000])
  expect(scheduler.position(20 + period * 10000)).toBe(0)
})
