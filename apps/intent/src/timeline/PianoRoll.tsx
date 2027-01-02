import { Playhead, RulerSeek } from '../audio/TransportBar'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent, CSSProperties } from 'react'
import { PPQ } from '@ian/music-core'
import type { MidiRegion, MidiTrack, Note, Project } from '@ian/music-core'
import type { ProjectStore } from '../state/projectStore'
import { Tooltip, INTENT_DRAG_STATE_EVENT } from '../ui/Tooltip'
import { colorForTrack } from '../instruments/palette'
import {
  pixelToTick,
  tickToPixel,
  pixelsPerBeat,
  scrollLeftForAnchoredZoom,
} from './coordinates'
import {
  describeMusicalPosition,
  describeMusicalDuration,
  ticksPerSnap,
  snapTick,
} from './editing'
import type { SnapResolution } from './editing'
import {
  noteWindow,
  editable,
  editNotes,
  previewNotes,
  clamp,
} from './noteEditing'
import './pianoRoll.css'

const row = 20,
  keys = 54
const pitches = Array.from({ length: 128 }, (_, i) => 127 - i)
function label(p: number) {
  return (
    ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][p % 12] +
    String(Math.floor(p / 12) - 1)
  )
}
interface Drag {
  project: Project
  pointer: number
  x: number
  y: number
  mode: 'draw' | 'move' | 'resize'
  original: Note[]
  preview: Note[]
}
interface Props {
  project: Project
  track: MidiTrack
  region: MidiRegion
  store: ProjectStore
  close(): void
}

export function PianoRoll({ project, track, region, store, close }: Props) {
  const [height, setHeight] = useState(312)
  const [zoom, setZoom] = useState(112)
  const [snap, setSnap] = useState<SnapResolution>('sixteenth')
  const [ids, select] = useState<string[]>([])
  const [gesture, setGesture] = useState<Drag>()
  const [split, setSplit] = useState<{ y: number; height: number }>()
  const viewport = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const { offset, start, end } = noteWindow(region)
  const chosen = region.notes.filter(
    (n) => ids.includes(n.id) && editable(region, n),
  )
  const drag = gesture?.project === project ? gesture : undefined
  const { numerator, denominator } = project.timeSignature
  const beat = pixelsPerBeat(zoom, denominator)
  const width = tickToPixel(region.durationTicks, zoom)
  const color = colorForTrack(
    track.program,
    track.percussion,
    track.colorPreference,
  )
  const step = ticksPerSnap(project, snap)
  const length = snap === 'off' ? PPQ / 4 : step
  const first = chosen[0]
  const anchor = useRef<number | undefined>(undefined)
  const [initialPitch] = useState(
    () => region.notes.find((n) => editable(region, n))?.pitch ?? 60,
  )
  useLayoutEffect(() => {
    const view = viewport.current!
    view.scrollTop = (127 - initialPitch) * row - view.clientHeight / 2 + 24
    grid.current?.focus({ preventScroll: true })
  }, [initialPitch])
  useLayoutEffect(() => {
    if (anchor.current !== undefined && viewport.current)
      viewport.current.scrollLeft = anchor.current
    anchor.current = undefined
  }, [zoom])
  const active = !!drag || !!split
  useEffect(() => store.subscribe(() => setGesture(undefined)), [store])
  useEffect(() => {
    if (!active) return
    function cancel() {
      setGesture(undefined)
      setSplit(undefined)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') cancel()
    }
    window.addEventListener('blur', cancel)
    window.addEventListener('keydown', escape)
    window.dispatchEvent(
      new CustomEvent(INTENT_DRAG_STATE_EVENT, { detail: true }),
    )
    return () => {
      window.removeEventListener('blur', cancel)
      window.removeEventListener('keydown', escape)
      window.dispatchEvent(
        new CustomEvent(INTENT_DRAG_STATE_EVENT, { detail: false }),
      )
    }
  }, [active])
  function commit(notes: Note[], remove = false) {
    if (!notes.length || store.getSnapshot() !== project) return
    store.update((current) =>
      editNotes(
        current,
        { trackId: track.id, regionId: region.id },
        notes,
        remove,
      ),
    )
    select(remove ? [] : notes.map((n) => n.id))
  }
  const span = first
    ? Math.max(...chosen.map((n) => n.startTick + n.durationTicks)) -
      Math.min(...chosen.map((n) => n.startTick))
    : 0
  const canCopy =
    !!first && chosen.every((n) => n.startTick + n.durationTicks + span <= end)
  function duplicate() {
    if (canCopy)
      commit(
        chosen.map((n) => ({
          ...n,
          id: crypto.randomUUID(),
          startTick: n.startTick + span,
        })),
      )
  }
  function create(tick: number, pitch: number) {
    const startTick = clamp(
      offset + snapTick(project, tick, snap),
      start,
      end - 1,
    )
    return {
      id: crypto.randomUUID(),
      startTick,
      pitch,
      durationTicks: Math.min(length, end - startTick),
      velocity: 0.8,
    }
  }
  function begin(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || drag || start >= end) return
    const target = e.target as HTMLElement
    const id = target.closest<HTMLElement>('[data-note]')?.dataset.note
    const note = region.notes.find((n) => n.id === id)
    if (note && !editable(region, note)) return
    const box = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - box.left,
      y = e.clientY - box.top
    const tick = pixelToTick(Math.max(0, x), zoom)
    if (!note && (tick + offset < start || tick + offset >= end)) return
    e.currentTarget.focus({ preventScroll: true })
    if (note && (e.shiftKey || e.metaKey || e.ctrlKey)) {
      select(
        ids.includes(note.id)
          ? ids.filter((i) => i !== note.id)
          : [...ids, note.id],
      )
      return
    }
    const original = note
      ? ids.includes(note.id)
        ? [note, ...chosen.filter((n) => n.id !== note.id)]
        : [note]
      : [create(tick, clamp(127 - Math.floor(y / row), 0, 127))]
    e.currentTarget.setPointerCapture(e.pointerId)
    setGesture({
      pointer: e.pointerId,
      project,
      x,
      y,
      mode: !note ? 'draw' : target.closest('.roll-grip') ? 'resize' : 'move',
      original,
      preview: original,
    })
  }
  function preview(e: PointerEvent<HTMLDivElement>, g: Drag) {
    const box = e.currentTarget.getBoundingClientRect()
    const dx = e.clientX - box.left - g.x,
      dy = e.clientY - box.top - g.y
    if (Math.hypot(dx, dy) < 4) return g.original
    if (g.mode === 'draw') {
      const n = g.original[0]
      const edge = clamp(
        offset +
          snapTick(project, pixelToTick(Math.max(0, g.x + dx), zoom), snap),
        start,
        end,
      )
      return [
        {
          ...n,
          startTick: Math.min(n.startTick, edge),
          durationTicks: Math.abs(edge - n.startTick) || n.durationTicks,
        },
      ]
    }
    const ticks = Math.round(((dx / zoom) * PPQ) / step) * step
    return previewNotes(
      region,
      g.original,
      ticks,
      -Math.round(dy / row),
      g.mode === 'resize',
    )
  }
  function changeZoom(next: number) {
    const v = viewport.current!
    anchor.current = scrollLeftForAnchoredZoom(
      v.scrollLeft,
      (v.clientWidth + keys) / 2,
      keys,
      zoom,
      next,
    )
    setZoom(next)
  }
  const live = drag?.preview[0]
  const hidden = region.notes.filter((n) => !editable(region, n)).length
  function block(n: Note, isPreview = false) {
    const left = Math.max(n.startTick, offset),
      right = Math.min(end, n.startTick + n.durationTicks)
    if (right <= left) return null
    const locked = !editable(region, n)
    const w = tickToPixel(right - left, zoom)
    const source = drag?.original.some((item) => item.id === n.id)
    return (
      <button
        key={(isPreview ? 'preview' : 'note') + n.id}
        data-note={n.id}
        type="button"
        aria-disabled={locked}
        aria-pressed={ids.includes(n.id)}
        aria-label={
          label(n.pitch) +
          ' · ' +
          describeMusicalPosition(project, left - offset) +
          (locked ? ' · trimmed' : '')
        }
        tabIndex={locked || isPreview ? -1 : 0}
        onClick={(e) => {
          if (!locked && e.detail === 0)
            select(
              e.shiftKey
                ? ids.includes(n.id)
                  ? ids.filter((id) => id !== n.id)
                  : [...ids, n.id]
                : [n.id],
            )
        }}
        className={
          'roll-note' +
          (locked ? ' trimmed' : '') +
          (isPreview ? ' preview' : source ? ' origin' : '')
        }
        style={{
          left: tickToPixel(left - offset, zoom),
          width: w,
          top: (127 - n.pitch) * row + 1,
        }}
      >
        {w > 34 && label(n.pitch)}
        {!locked && <span className="roll-grip" />}
      </button>
    )
  }
  const stride = Math.max(1, Math.ceil(44 / (beat * numerator)))
  return (
    <section
      className="piano-roll"
      aria-label="Piano roll"
      style={
        {
          height: split?.height ?? height,
          '--ink': color.text,
          '--accent': color.value,
          '--fill': color.region,
          '--selected': color.selected,
        } as CSSProperties
      }
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          if (!drag && !split) select([])
          return
        }
        if ((e.target as HTMLElement).matches('input,select')) return
        const cmd = e.ctrlKey || e.metaKey
        if (drag || split) return
        if (cmd && e.key.toLowerCase() === 'z') {
          e.preventDefault()
          if (e.shiftKey) store.redo()
          else store.undo()
        } else if (cmd && e.key.toLowerCase() === 'd') {
          e.preventDefault()
          duplicate()
        } else if (cmd && e.key.toLowerCase() === 'a') {
          e.preventDefault()
          select(
            region.notes.filter((n) => editable(region, n)).map((n) => n.id),
          )
        } else if (e.key === 'Backspace' || e.key === 'Delete') {
          e.preventDefault()
          commit(chosen, true)
        } else if (
          first &&
          e.key.startsWith('Arrow') &&
          !(e.target as HTMLElement).closest('[role=separator]')
        ) {
          e.preventDefault()
          commit(
            previewNotes(
              region,
              chosen,
              e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0,
              e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0,
              e.shiftKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft'),
            ),
          )
        }
      }}
    >
      <div
        className="roll-split"
        role="separator"
        aria-label="Resize piano roll"
        aria-valuemin={150}
        aria-valuemax={720}
        aria-valuenow={split?.height ?? height}
        tabIndex={0}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          setSplit({
            y: e.clientY + e.currentTarget.parentElement!.offsetHeight,
            height: e.currentTarget.parentElement!.offsetHeight,
          })
        }}
        onPointerMove={(e) => {
          if (split)
            setSplit({
              ...split,
              height: clamp(
                split.y - e.clientY,
                150,
                Math.min(720, window.innerHeight * 0.55),
              ),
            })
        }}
        onPointerUp={() => {
          if (split) setHeight(split.height)
          setSplit(undefined)
        }}
        onPointerCancel={() => setSplit(undefined)}
        onLostPointerCapture={() => setSplit(undefined)}
        onKeyDown={(e) => {
          if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
            e.preventDefault()
            setHeight(
              clamp(
                height + (e.key === 'ArrowUp' ? 24 : -24),
                150,
                Math.min(720, window.innerHeight * 0.55),
              ),
            )
          }
        }}
      />
      <header>
        <strong>Piano roll</strong>
        <b>
          {track.name} / {region.name}
        </b>
        <div className="roll-tools">
          <Tooltip label="Create at the visible grid start, on the centre pitch">
            <button
              disabled={start >= end}
              onClick={() => {
                const view = viewport.current!
                commit([
                  create(
                    pixelToTick(view.scrollLeft, zoom),
                    clamp(
                      127 -
                        Math.floor(
                          (view.scrollTop + view.clientHeight / 2 - 24) / row,
                        ),
                      0,
                      127,
                    ),
                  ),
                ])
              }}
            >
              + Note
            </button>
          </Tooltip>
          <Tooltip label="Duplicate after selection within region (⌘/Ctrl+D)">
            <button disabled={!canCopy} onClick={duplicate}>
              Duplicate
            </button>
          </Tooltip>
          <button disabled={!first} onClick={() => commit(chosen, true)}>
            Delete
          </button>
          <label>
            Velocity{' '}
            <input
              key={JSON.stringify(chosen.map((n) => [n.id, n.velocity]))}
              type="number"
              min="0"
              max="100"
              step="any"
              disabled={!first}
              defaultValue={
                first && chosen.every((n) => n.velocity === first.velocity)
                  ? Number((first.velocity * 100).toFixed(6))
                  : ''
              }
              placeholder={first ? 'Mixed' : '—'}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.currentTarget.value = e.currentTarget.defaultValue
                  e.stopPropagation()
                  e.currentTarget.blur()
                }
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
              onBlur={(e) => {
                const input = e.currentTarget
                if (
                  input.value !== input.defaultValue &&
                  input.value &&
                  input.validity.valid
                )
                  commit(
                    chosen.map((n) => ({
                      ...n,
                      velocity: input.valueAsNumber / 100,
                    })),
                  )
                else input.value = input.defaultValue
              }}
            />{' '}
            %
          </label>
          <label>
            Snap{' '}
            <select
              value={snap}
              onChange={(e) => setSnap(e.target.value as SnapResolution)}
            >
              <option value="beat">Beat</option>
              <option value="eighth">1/8</option>
              <option value="sixteenth">1/16</option>
              <option value="off">Off</option>
            </select>
          </label>
          <label>
            Zoom{' '}
            <input
              type="range"
              min={48}
              max={320}
              step={8}
              value={zoom}
              onChange={(e) => changeZoom(e.target.valueAsNumber)}
            />
          </label>
        </div>
        <Tooltip label="Close piano roll">
          <button aria-label="Close piano roll" onClick={close}>
            ×
          </button>
        </Tooltip>
      </header>
      <div className="roll-scroll" ref={viewport}>
        <div className="roll-sheet" style={{ width: keys + width }}>
          <div className="roll-ruler">
            <span>Pitch</span>
            {Array.from(
              {
                length: Math.min(
                  4096,
                  Math.ceil(width / (beat * numerator * stride)),
                ),
              },
              (_, i) => (
                <b
                  key={i}
                  style={{ left: keys + i * beat * numerator * stride }}
                >
                  {1 + i * stride}
                </b>
              ),
            )}
            <RulerSeek
              zoom={zoom}
              start={region.startTick}
              duration={region.durationTicks}
              inset={keys}
            />
          </div>
          <div className="roll-keys">
            {pitches.map((p) => (
              <div key={p} className={label(p).includes('♯') ? 'black' : ''}>
                {p % 12 === 0 && label(p)}
              </div>
            ))}
          </div>
          <div
            ref={grid}
            className="roll-grid"
            role="group"
            aria-label="Note grid"
            tabIndex={0}
            style={
              {
                width,
                '--bar': beat * numerator + 'px',
                '--beat': beat + 'px',
                '--unit':
                  tickToPixel(snap === 'off' ? PPQ / 4 : step, zoom) + 'px',
              } as CSSProperties
            }
            onPointerDown={begin}
            onPointerMove={(e) => {
              if (drag?.pointer === e.pointerId)
                setGesture({ ...drag, preview: preview(e, drag) })
            }}
            onPointerUp={(e) => {
              if (drag?.pointer !== e.pointerId) return
              const notes = preview(e, drag)
              setGesture(undefined)
              if (notes === drag.original && drag.mode === 'move')
                select([notes[0].id])
              else commit(notes)
            }}
            onLostPointerCapture={() => setGesture(undefined)}
            onPointerCancel={() => setGesture(undefined)}
          >
            <Playhead
              zoom={zoom}
              start={region.startTick}
              duration={region.durationTicks}
            />
            {pitches.map((p) => (
              <div
                className={
                  'roll-row' + (label(p).includes('♯') ? ' black' : '')
                }
                key={p}
              />
            ))}
            {offset < 0 && (
              <div
                className="roll-silence"
                style={{ width: Math.min(width, tickToPixel(-offset, zoom)) }}
              />
            )}
            {region.notes.map((n) => block(n))}
            {drag?.preview.map((n) => block(n, true))}
          </div>
        </div>
      </div>
      <footer role="status">
        {live
          ? label(live.pitch) +
            ' · ' +
            describeMusicalPosition(project, live.startTick - offset) +
            ' · ' +
            describeMusicalDuration(project, live.durationTicks) +
            ' · ' +
            live.durationTicks +
            ' ticks'
          : chosen.length +
            ' selected · ' +
            (hidden
              ? hidden + ' trimmed or hidden · extend region to edit'
              : 'Click or drag to draw · Shift-click to toggle · Arrows move · Shift + ←/→ resize')}
      </footer>
    </section>
  )
}
