import {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from 'react'
import type { Project } from '@ian/music-core'
import { PPQ } from '@ian/music-core'
import { Tooltip } from '../ui/Tooltip'
import { pixelToTick } from '../timeline/coordinates'
import { PlaybackContext } from './playbackContext'
import type { Transport } from './transport'
import './transport.css'

// No React state or timer is involved in moving a playhead. Redraw paused
// seeks on notification and only request animation frames while playing.
function observeClock(engine: Transport, draw: (tick: number) => void) {
  let frame = 0
  function paint() {
    cancelAnimationFrame(frame)
    draw(engine.position())
    if (engine.getSnapshot().phase === 'playing') {
      frame = requestAnimationFrame(paint)
    }
  }
  paint()
  const unsubscribe = engine.subscribe(paint)
  return () => {
    unsubscribe()
    cancelAnimationFrame(frame)
  }
}

export function Playhead({
  zoom,
  start = 0,
  duration = Infinity,
}: {
  zoom: number
  start?: number
  duration?: number
}) {
  const engine = useContext(PlaybackContext)
  const line = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = line.current
    if (!engine || !node) {
      return
    }

    return observeClock(engine, (tick) => {
      const local = tick - start
      node.hidden = local < 0 || local >= duration
      if (!node.hidden) {
        node.style.transform = 'translateX(' + (local / PPQ) * zoom + 'px)'
      }
    })
  }, [engine, zoom, start, duration])

  return engine ? (
    <div className="audio-head" aria-hidden="true" ref={line} />
  ) : null
}

export function RulerSeek({
  zoom,
  start = 0,
  inset = 0,
  duration = Infinity,
}: {
  zoom: number
  start?: number
  inset?: number
  duration?: number
}) {
  const engine = useContext(PlaybackContext)
  if (!engine) {
    return null
  }

  return (
    <button
      type="button"
      className="ruler-seek"
      style={{
        left: inset,
        width: Number.isFinite(duration) ? (duration / PPQ) * zoom : undefined,
      }}
      aria-label={inset ? 'Seek in region' : 'Seek in arrangement'}
      onClick={(event) =>
        engine.seek(
          start +
            Math.min(
              duration,
              event.detail
                ? pixelToTick(
                    Math.max(
                      0,
                      event.clientX -
                        event.currentTarget.getBoundingClientRect().left,
                    ),
                    zoom,
                  )
                : 0,
            ),
        )
      }
    />
  )
}

function Clock({ engine, project }: { engine: Transport; project: Project }) {
  const position = useRef<HTMLOutputElement>(null)
  const slider = useRef<HTMLInputElement>(null)
  const { numerator, denominator } = project.timeSignature
  const beat = (PPQ * 4) / denominator
  const { endTick } = engine.getSnapshot()
  useLayoutEffect(
    () =>
      observeClock(engine, (tick) => {
        const whole = Math.floor(tick)
        const beats = Math.floor(whole / beat)
        const text = [
          Math.floor(beats / numerator) + 1,
          (beats % numerator) + 1,
          String(Math.round(whole % beat)).padStart(3, '0'),
        ].join(' · ')
        if (position.current && position.current.value !== text) {
          position.current.value = text
        }

        if (slider.current) {
          slider.current.value = String(whole)
          slider.current.setAttribute('aria-valuetext', text)
        }
      }),
    [engine, beat, numerator, endTick],
  )
  return (
    <>
      <Tooltip label="Bar · Beat · Tick">
        <output ref={position} aria-live="off" aria-label="Musical position" />
      </Tooltip>
      <input
        className="transport-seek"
        ref={slider}
        aria-label="Seek position"
        type="range"
        min={0}
        max={endTick}
        step={1}
        disabled={!endTick}
        defaultValue={0}
        onInput={(e) => engine.seek(e.currentTarget.valueAsNumber)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault()
            engine.seek(
              engine.position() + (e.key === 'ArrowLeft' ? -1 : 1) * beat,
            )
          }
        }}
      />
    </>
  )
}

function Diagnostics({ engine }: { engine: Transport }) {
  const details = useRef<HTMLDetailsElement>(null)
  const output = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const node = details.current
    if (!node) {
      return
    }

    function refresh() {
      const diagnostics = engine.diagnostics()
      if (output.current) {
        output.current.textContent = [
          'Wake delay   ' + diagnostics.wakeDelayMs.toFixed(1) + ' ms',
          'Peak delay   ' + diagnostics.maxWakeDelayMs.toFixed(1) + ' ms',
          'Deadlines missed   ' + diagnostics.missedDeadlines,
          'Recoveries   ' + diagnostics.recoveries,
          'Scheduled   ' + diagnostics.scheduledEvents,
          'Late pickups   ' + diagnostics.lateEvents,
          'Late worklet events   ' + diagnostics.renderLate,
          'Expired before render   ' + diagnostics.expired,
          'Queue overflow   ' + diagnostics.queueOverflow,
          'Voices   ' + diagnostics.active,
          'Stolen   ' + diagnostics.stolen,
          'Instrument peak   ' +
            diagnostics.instrumentPeak.toFixed(2) +
            ' · >1 samples ' +
            diagnostics.instrumentClipped,
          'Track peak   ' +
            diagnostics.trackPeak.toFixed(2) +
            ' · >1 samples/window ' +
            diagnostics.trackClipped,
          'Master peak   ' +
            diagnostics.masterPeak.toFixed(2) +
            ' · >1 samples/window ' +
            diagnostics.masterClipped,
        ].join('\n')
      }
    }
    let intervalId: number | undefined
    function toggle() {
      window.clearInterval(intervalId)
      if (node?.open) {
        refresh()
        intervalId = window.setInterval(refresh, 250)
      }
    }
    node.addEventListener('toggle', toggle)
    return () => {
      node.removeEventListener('toggle', toggle)
      window.clearInterval(intervalId)
    }
  }, [engine])
  return (
    <details ref={details} className="audio-stats">
      <summary>Audio stats</summary>
      <div ref={output} />
    </details>
  )
}

export function TransportBar({
  engine,
  project,
}: {
  engine: Transport
  project: Project
}) {
  const state = useSyncExternalStore(
    engine.subscribe,
    engine.getSnapshot,
    engine.getSnapshot,
  )
  const playing = state.phase === 'playing'

  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      ) {
        return
      }

      const target = event.target
      if (!(target instanceof HTMLElement)) {
        return
      }
      if (
        target.isContentEditable ||
        target.closest(
          'input,select,textarea,summary,[role="separator"],[role="textbox"],dialog',
        )
      ) {
        return
      }
      if (
        target !== document.body &&
        !target.closest('.arrangement-workspace,.piano-roll,.transport-bar')
      ) {
        return
      }

      if (event.code === 'Space') {
        if (target.closest('button:not(.ruler-seek)')) {
          return
        }
        event.preventDefault()
        if (event.shiftKey) {
          engine.stop()
        } else if (engine.getSnapshot().phase === 'playing') {
          engine.pause()
        } else {
          void engine.play()
        }
      } else if (!event.shiftKey && event.key.toLowerCase() === 'l') {
        event.preventDefault()
        engine.toggleLoop()
      } else if (!event.shiftKey && event.key === 'Home') {
        event.preventDefault()
        engine.seek(0)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [engine])
  return (
    <section aria-label="Transport" className="transport-bar">
      <div className="transport-actions">
        <Tooltip label="Return to start and silence all tracks (Shift + Space)">
          <button onClick={engine.stop} aria-label="Stop">
            ■
          </button>
        </Tooltip>
        <Tooltip
          label={
            playing ? 'Pause (Space)' : 'Play with the built-in synth (Space)'
          }
        >
          <button
            className="play-toggle"
            aria-label={playing ? 'Pause' : 'Play'}
            data-playing={playing}
            disabled={!state.endTick || state.phase === 'starting'}
            onClick={() => (playing ? engine.pause() : void engine.play())}
          >
            {playing
              ? 'Ⅱ Pause'
              : state.phase === 'starting'
                ? 'Starting…'
                : '▶ Play'}
          </button>
        </Tooltip>
        <Tooltip label="Repeat from the start through the last region (L)">
          <button
            aria-label="Loop"
            aria-pressed={state.loop}
            onClick={engine.toggleLoop}
          >
            ↻ Loop
          </button>
        </Tooltip>
      </div>
      <Clock engine={engine} project={project} />
      <Tooltip label="Built-in synth colours approximate instrument families. No sampled GM presets are loaded.">
        <span tabIndex={0} className="audio-source">
          {project.bpm} BPM · Synth
        </span>
      </Tooltip>
      <label>
        Master{' '}
        <input
          aria-label="Master volume"
          type="range"
          min={0}
          max={100}
          value={Math.round(state.master * 100)}
          onChange={(e) =>
            engine.setMaster(e.currentTarget.valueAsNumber / 100)
          }
        />
        <span>{Math.round(state.master * 100)}%</span>
      </label>
      <Diagnostics engine={engine} />
      {state.message ? (
        <small role="alert">{state.message}</small>
      ) : (
        <small role="status">
          {state.empty
            ? 'No audible notes · Double-click a region to draw notes'
            : state.loop
              ? 'Looping range · Start to last region end'
              : 'Click either ruler to seek'}
        </small>
      )}
    </section>
  )
}

export function TrackMix({ engine, id }: { engine: Transport; id: string }) {
  useSyncExternalStore(engine.subscribe, engine.getSnapshot, engine.getSnapshot)
  const mix = engine.mix(id)
  const pan = Math.round(mix.pan * 100)
  return (
    <div className="track-mix">
      <span>Built-in synth · Session mix</span>
      <label>
        Volume
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(mix.gain * 100)}
          aria-label="Track volume"
          onChange={(e) =>
            engine.setMix(id, {
              ...mix,
              gain: e.currentTarget.valueAsNumber / 100,
            })
          }
        />
        <span>{Math.round(mix.gain * 100)}%</span>
      </label>
      <label>
        Pan
        <input
          type="range"
          min={-100}
          max={100}
          value={pan}
          aria-label="Track pan"
          onChange={(e) =>
            engine.setMix(id, {
              ...mix,
              pan: e.currentTarget.valueAsNumber / 100,
            })
          }
        />
        <span>{pan === 0 ? 'C' : (pan < 0 ? 'L ' : 'R ') + Math.abs(pan)}</span>
      </label>
    </div>
  )
}
