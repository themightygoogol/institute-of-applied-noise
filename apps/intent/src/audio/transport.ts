import type { ProjectStore } from '../state/projectStore'
import { compileScore } from './score'
import { Scheduler, defaultTiming, diagnostics } from './scheduler'
import { defaultMix, initialMaster, openDevice } from './device'
import type { Mix, Device, OpenDevice } from './device'

type Phase = 'stopped' | 'starting' | 'playing' | 'paused' | 'disposed'
interface Snapshot {
  phase: Phase
  loop: boolean
  endTick: number
  empty: boolean
  master: number
  message: string
}

export function createTransport(
  store: ProjectStore,
  open: OpenDevice = openDevice,
  timing = defaultTiming,
) {
  if (
    !Number.isFinite(timing.intervalMs) ||
    timing.intervalMs <= 0 ||
    !Number.isFinite(timing.horizonMs) ||
    timing.horizonMs <= timing.intervalMs
  ) {
    throw new RangeError('Lookahead must exceed the positive wake interval')
  }

  let score = compileScore(store.getSnapshot())
  let state: Snapshot = {
    phase: 'stopped',
    loop: false,
    endTick: score.endTick,
    empty: !score.notes.length,
    master: initialMaster,
    message: '',
  }
  let device: Device | undefined
  let scheduler: Scheduler | undefined
  let timer: ReturnType<typeof setInterval> | undefined
  let startup: ReturnType<typeof setTimeout> | undefined
  let generation = 0
  let held = 0
  const stats = diagnostics()
  const mixes = new Map<string, Mix>()
  const listeners = new Set<() => void>()
  function notify(changes: Partial<Snapshot>) {
    state = { ...state, ...changes }
    for (const listener of listeners) {
      listener()
    }
  }

  function position() {
    return scheduler && device ? scheduler.position(device.frame) : held
  }

  function invalidate() {
    if (startup !== undefined) {
      clearTimeout(startup)
    }

    startup = undefined
    if (timer !== undefined) {
      clearInterval(timer)
    }
    timer = undefined
    scheduler = undefined
    generation++
    device?.reset(generation)
  }

  function pause(message = '') {
    if (state.phase !== 'playing' && state.phase !== 'starting') {
      return
    }

    held = position()
    invalidate()
    notify({ phase: 'paused', message })
  }

  function stop() {
    if (state.phase === 'disposed') {
      return
    }

    held = 0
    invalidate()
    notify({ phase: 'stopped', message: '' })
  }

  function fail(reason: unknown) {
    if (state.phase === 'disposed') {
      return
    }

    held = position()
    const old = device
    device = undefined
    invalidate()
    old?.dispose()
    notify({
      phase: 'paused',
      message: reason instanceof Error ? reason.message : String(reason),
    })
  }

  function wake() {
    if (!device || !scheduler) {
      return
    }

    if (!device.running) {
      pause('Audio suspended. Press Play to resume.')
      return
    }

    const now = device.frame
    if (!state.loop && scheduler.position(now) >= score.endTick) {
      stop()
      return
    }

    try {
      scheduler.fill(now, stats, device.schedule)
    } catch (error) {
      fail(error)
    }
  }

  function start(rebase = false) {
    if (!device || !score.endTick) {
      stop()
      return
    }

    invalidate()
    if (held >= score.endTick) {
      held = 0
    }
    try {
      // Give the first batch time to cross the port, including on a seek.
      const lead = rebase
        ? 0
        : Math.ceil(device.rate * Math.min(0.015, timing.horizonMs / 2000))
      scheduler = new Scheduler(
        score,
        device.rate,
        device.frame + lead,
        held,
        state.loop,
        generation,
        timing,
      )
      timer = setInterval(wake, timing.intervalMs)
      notify({ phase: 'playing', message: '' })
      wake()
    } catch (error) {
      fail(error)
    }
  }

  async function play() {
    if (
      state.phase === 'playing' ||
      state.phase === 'starting' ||
      state.phase === 'disposed' ||
      !score.endTick
    ) {
      return
    }

    const request = ++generation
    notify({ phase: 'starting', message: '' })
    try {
      device ??= open(
        () => pause('Audio suspended. Press Play to resume.'),
        fail,
      )
      startup = setTimeout(() => {
        if (request === generation) {
          fail('Audio did not start. Check browser permissions and retry Play.')
        }
      }, 10000)
      await device.resume()
      if (request !== generation) {
        return
      }

      device.master(state.master)
      for (const [id, mix] of mixes) {
        device.mix(id, mix)
      }
      start()
    } catch (error) {
      if (request === generation) {
        fail(error)
      }
    }
  }

  function seek(tick: number) {
    if (!Number.isFinite(tick) || state.phase === 'disposed') {
      return
    }

    held = Math.min(score.endTick, Math.max(0, Math.round(tick)))
    if (state.phase === 'playing') {
      if (held === score.endTick && !state.loop) {
        stop()
      } else {
        start()
      }
    } else {
      notify({})
    }
  }

  function toggleLoop() {
    if (state.phase === 'disposed') {
      return
    }

    held = position()
    notify({ loop: !state.loop })
    if (state.phase === 'playing') {
      start(true)
    }
  }

  const unsubscribe = store.subscribe(() => {
    const project = store.getSnapshot()
    const next = compileScore(project)
    const ids = new Set(project.tracks.map((track) => track.id))
    device?.prune(ids)
    for (const id of mixes.keys()) {
      if (!ids.has(id)) {
        mixes.delete(id)
      }
    }
    if (
      score.endTick === next.endTick &&
      score.secondsPerTick === next.secondsPerTick &&
      score.notes.length === next.notes.length &&
      score.notes.every((n, i) => {
        const other = next.notes[i]
        return (
          n.id === other.id &&
          n.start === other.start &&
          n.end === other.end &&
          n.velocity === other.velocity &&
          n.pitch === other.pitch &&
          n.percussion === other.percussion &&
          n.program === other.program
        )
      })
    ) {
      return
    }

    held = Math.min(position(), next.endTick)
    score = next
    notify({ endTick: score.endTick, empty: !score.notes.length })
    if (!score.endTick) {
      stop()
    } else if (state.phase === 'playing') {
      if (held >= score.endTick && !state.loop) {
        stop()
      } else {
        start(true)
      }
    }
  })
  return {
    play,
    pause,
    stop,
    seek,
    toggleLoop,
    position,
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    mix: (id: string) => mixes.get(id) ?? defaultMix,
    setMix(id: string, mix: Mix) {
      if (state.phase === 'disposed') {
        return
      }
      if (!(mix.gain >= 0 && mix.gain <= 1 && mix.pan >= -1 && mix.pan <= 1)) {
        return
      }

      mixes.set(id, mix)
      device?.mix(id, mix)
      notify({})
    },
    setMaster(master: number) {
      if (state.phase === 'disposed') {
        return
      }
      if (!(master >= 0 && master <= 1)) {
        return
      }

      device?.master(master)
      notify({ master })
    },
    diagnostics() {
      let active = 0
      let renderLate = 0
      let expired = 0
      let queueOverflow = 0
      let stolen = 0
      let instrumentPeak = 0
      let instrumentClipped = 0
      if (device) {
        for (const report of device.reports()) {
          active += report.active
          renderLate += report.late
          expired += report.expired
          queueOverflow += report.queueOverflow
          stolen += report.stolen
          instrumentPeak = Math.max(instrumentPeak, report.peak)
          instrumentClipped += report.clipped
        }
      }

      const levels = device?.levels() ?? {
        trackPeak: 0,
        trackClipped: 0,
        masterPeak: 0,
        masterClipped: 0,
      }
      return {
        ...stats,
        active,
        renderLate,
        expired,
        queueOverflow,
        stolen,
        instrumentPeak,
        instrumentClipped,
        ...levels,
      }
    },
    dispose() {
      if (state.phase === 'disposed') {
        return
      }

      unsubscribe()
      invalidate()
      device?.dispose()
      device = undefined
      notify({ phase: 'disposed' })
      listeners.clear()
    },
  }
}
export type Transport = ReturnType<typeof createTransport>
