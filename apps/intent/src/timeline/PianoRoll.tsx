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

const rowHeight = 20
const keyboardWidth = 54
const pitches = Array.from({ length: 128 }, (_, index) => 127 - index)

function label(pitch: number) {
  return (
    ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][
      pitch % 12
    ] + String(Math.floor(pitch / 12) - 1)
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
    (note) => ids.includes(note.id) && editable(region, note),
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
  const snapStep = ticksPerSnap(project, snap)
  const snapLength = snap === 'off' ? PPQ / 4 : snapStep
  const firstSelectedNote = chosen[0]
  const anchor = useRef<number | undefined>(undefined)
  const [initialPitch] = useState(
    () => region.notes.find((note) => editable(region, note))?.pitch ?? 60,
  )
  useLayoutEffect(() => {
    const view = viewport.current!
    view.scrollTop =
      (127 - initialPitch) * rowHeight - view.clientHeight / 2 + 24
    grid.current?.focus({ preventScroll: true })
  }, [initialPitch])

  useLayoutEffect(() => {
    if (anchor.current !== undefined && viewport.current) {
      viewport.current.scrollLeft = anchor.current
    }
    anchor.current = undefined
  }, [zoom])
  const active = !!drag || !!split
  useEffect(() => store.subscribe(() => setGesture(undefined)), [store])
  useEffect(() => {
    if (!active) {
      return
    }

    function cancel() {
      setGesture(undefined)
      setSplit(undefined)
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        cancel()
      }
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
    if (!notes.length || store.getSnapshot() !== project) {
      return
    }

    store.update((current) =>
      editNotes(
        current,
        { trackId: track.id, regionId: region.id },
        notes,
        remove,
      ),
    )
    select(remove ? [] : notes.map((note) => note.id))
  }
  const selectedSpan = firstSelectedNote
    ? Math.max(...chosen.map((note) => note.startTick + note.durationTicks)) -
      Math.min(...chosen.map((note) => note.startTick))
    : 0
  const canCopy =
    !!firstSelectedNote &&
    chosen.every(
      (note) => note.startTick + note.durationTicks + selectedSpan <= end,
    )
  function duplicate() {
    if (canCopy) {
      commit(
        chosen.map((note) => ({
          ...note,
          id: crypto.randomUUID(),
          startTick: note.startTick + selectedSpan,
        })),
      )
    }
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
      durationTicks: Math.min(snapLength, end - startTick),
      velocity: 0.8,
    }
  }

  function begin(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || drag || start >= end) {
      return
    }

    const target = event.target as HTMLElement
    const id = target.closest<HTMLElement>('[data-note]')?.dataset.note
    const note = region.notes.find((candidate) => candidate.id === id)
    if (note && !editable(region, note)) {
      return
    }

    const box = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - box.left
    const y = event.clientY - box.top
    const tick = pixelToTick(Math.max(0, x), zoom)
    if (!note && (tick + offset < start || tick + offset >= end)) {
      return
    }

    event.currentTarget.focus({ preventScroll: true })
    if (note && (event.shiftKey || event.metaKey || event.ctrlKey)) {
      select(
        ids.includes(note.id)
          ? ids.filter((selectedId) => selectedId !== note.id)
          : [...ids, note.id],
      )
      return
    }
    const original = note
      ? ids.includes(note.id)
        ? [note, ...chosen.filter((chosenNote) => chosenNote.id !== note.id)]
        : [note]
      : [create(tick, clamp(127 - Math.floor(y / rowHeight), 0, 127))]
    event.currentTarget.setPointerCapture(event.pointerId)
    setGesture({
      pointer: event.pointerId,
      project,
      x,
      y,
      mode: !note ? 'draw' : target.closest('.roll-grip') ? 'resize' : 'move',
      original,
      preview: original,
    })
  }

  function preview(event: PointerEvent<HTMLDivElement>, gesture: Drag) {
    const box = event.currentTarget.getBoundingClientRect()
    const deltaX = event.clientX - box.left - gesture.x
    const deltaY = event.clientY - box.top - gesture.y
    if (Math.hypot(deltaX, deltaY) < 4) {
      return gesture.original
    }
    if (gesture.mode === 'draw') {
      const originalNote = gesture.original[0]
      const edge = clamp(
        offset +
          snapTick(
            project,
            pixelToTick(Math.max(0, gesture.x + deltaX), zoom),
            snap,
          ),
        start,
        end,
      )
      return [
        {
          ...originalNote,
          startTick: Math.min(originalNote.startTick, edge),
          durationTicks:
            Math.abs(edge - originalNote.startTick) ||
            originalNote.durationTicks,
        },
      ]
    }
    const deltaTicks = Math.round(((deltaX / zoom) * PPQ) / snapStep) * snapStep
    return previewNotes(
      region,
      gesture.original,
      deltaTicks,
      -Math.round(deltaY / rowHeight),
      gesture.mode === 'resize',
    )
  }

  function changeZoom(next: number) {
    const currentViewport = viewport.current!
    anchor.current = scrollLeftForAnchoredZoom(
      currentViewport.scrollLeft,
      (currentViewport.clientWidth + keyboardWidth) / 2,
      keyboardWidth,
      zoom,
      next,
    )
    setZoom(next)
  }

  const live = drag?.preview[0]
  const hidden = region.notes.filter((note) => !editable(region, note)).length

  function block(note: Note, isPreview = false) {
    const left = Math.max(note.startTick, offset)
    const right = Math.min(end, note.startTick + note.durationTicks)
    if (right <= left) {
      return null
    }
    const locked = !editable(region, note)
    const visibleWidth = tickToPixel(right - left, zoom)
    const source = drag?.original.some((item) => item.id === note.id)
    return (
      <button
        key={(isPreview ? 'preview' : 'note') + note.id}
        data-note={note.id}
        type="button"
        aria-disabled={locked}
        aria-pressed={ids.includes(note.id)}
        aria-label={
          label(note.pitch) +
          ' · ' +
          describeMusicalPosition(project, left - offset) +
          (locked ? ' · trimmed' : '')
        }
        tabIndex={locked || isPreview ? -1 : 0}
        onClick={(event) => {
          if (!locked && event.detail === 0)
            select(
              event.shiftKey
                ? ids.includes(note.id)
                  ? ids.filter((selectedId) => selectedId !== note.id)
                  : [...ids, note.id]
                : [note.id],
            )
        }}
        className={
          'roll-note' +
          (locked ? ' trimmed' : '') +
          (isPreview ? ' preview' : source ? ' origin' : '')
        }
        style={{
          left: tickToPixel(left - offset, zoom),
          width: visibleWidth,
          top: (127 - note.pitch) * rowHeight + 1,
        }}
      >
        {visibleWidth > 34 && label(note.pitch)}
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
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          if (!drag && !split) {
            select([])
          }
          return
        }
        if ((event.target as HTMLElement).matches('input,select')) {
          return
        }
        const cmd = event.ctrlKey || event.metaKey
        if (drag || split) {
          return
        }
        if (cmd && event.key.toLowerCase() === 'z') {
          event.preventDefault()
          if (event.shiftKey) {
            store.redo()
          } else {
            store.undo()
          }
        } else if (cmd && event.key.toLowerCase() === 'd') {
          event.preventDefault()
          duplicate()
        } else if (cmd && event.key.toLowerCase() === 'a') {
          event.preventDefault()
          select(
            region.notes
              .filter((note) => editable(region, note))
              .map((note) => note.id),
          )
        } else if (event.key === 'Backspace' || event.key === 'Delete') {
          event.preventDefault()
          commit(chosen, true)
        } else if (
          firstSelectedNote &&
          event.key.startsWith('Arrow') &&
          !(event.target as HTMLElement).closest('[role=separator]')
        ) {
          event.preventDefault()
          commit(
            previewNotes(
              region,
              chosen,
              event.key === 'ArrowLeft'
                ? -snapStep
                : event.key === 'ArrowRight'
                  ? snapStep
                  : 0,
              event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0,
              event.shiftKey &&
                (event.key === 'ArrowRight' || event.key === 'ArrowLeft'),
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
        onPointerDown={(event) => {
          if (event.button !== 0) {
            return
          }

          event.currentTarget.setPointerCapture(event.pointerId)
          setSplit({
            y: event.clientY + event.currentTarget.parentElement!.offsetHeight,
            height: event.currentTarget.parentElement!.offsetHeight,
          })
        }}
        onPointerMove={(event) => {
          if (split) {
            setSplit({
              ...split,
              height: clamp(
                split.y - event.clientY,
                150,
                Math.min(720, window.innerHeight * 0.55),
              ),
            })
          }
        }}
        onPointerUp={() => {
          if (split) {
            setHeight(split.height)
          }
          setSplit(undefined)
        }}
        onPointerCancel={() => setSplit(undefined)}
        onLostPointerCapture={() => setSplit(undefined)}
        onKeyDown={(event) => {
          if (['ArrowUp', 'ArrowDown'].includes(event.key)) {
            event.preventDefault()
            setHeight(
              clamp(
                height + (event.key === 'ArrowUp' ? 24 : -24),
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
                          (view.scrollTop + view.clientHeight / 2 - 24) /
                            rowHeight,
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
          <button
            disabled={!firstSelectedNote}
            onClick={() => commit(chosen, true)}
          >
            Delete
          </button>
          <label>
            Velocity{' '}
            <input
              key={JSON.stringify(
                chosen.map((note) => [note.id, note.velocity]),
              )}
              type="number"
              min="0"
              max="100"
              step="any"
              disabled={!firstSelectedNote}
              defaultValue={
                firstSelectedNote &&
                chosen.every(
                  (note) => note.velocity === firstSelectedNote.velocity,
                )
                  ? Number((firstSelectedNote.velocity * 100).toFixed(6))
                  : ''
              }
              placeholder={firstSelectedNote ? 'Mixed' : '—'}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.currentTarget.value = event.currentTarget.defaultValue
                  event.stopPropagation()
                  event.currentTarget.blur()
                }
                if (event.key === 'Enter') {
                  event.currentTarget.blur()
                }
              }}
              onBlur={(event) => {
                const input = event.currentTarget
                if (
                  input.value !== input.defaultValue &&
                  input.value &&
                  input.validity.valid
                ) {
                  commit(
                    chosen.map((note) => ({
                      ...note,
                      velocity: input.valueAsNumber / 100,
                    })),
                  )
                } else {
                  input.value = input.defaultValue
                }
              }}
            />{' '}
            %
          </label>
          <label>
            Snap{' '}
            <select
              value={snap}
              onChange={(event) =>
                setSnap(event.target.value as SnapResolution)
              }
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
              onChange={(event) => changeZoom(event.target.valueAsNumber)}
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
        <div className="roll-sheet" style={{ width: keyboardWidth + width }}>
          <div className="roll-ruler">
            <span>Pitch</span>
            {Array.from(
              {
                length: Math.min(
                  4096,
                  Math.ceil(width / (beat * numerator * stride)),
                ),
              },
              (_, barIndex) => (
                <b
                  key={barIndex}
                  style={{
                    left: keyboardWidth + barIndex * beat * numerator * stride,
                  }}
                >
                  {1 + barIndex * stride}
                </b>
              ),
            )}
            <RulerSeek
              zoom={zoom}
              start={region.startTick}
              duration={region.durationTicks}
              inset={keyboardWidth}
            />
          </div>
          <div className="roll-keys">
            {pitches.map((pitch) => (
              <div
                key={pitch}
                className={label(pitch).includes('♯') ? 'black' : ''}
              >
                {pitch % 12 === 0 && label(pitch)}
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
                  tickToPixel(snap === 'off' ? PPQ / 4 : snapStep, zoom) + 'px',
              } as CSSProperties
            }
            onPointerDown={begin}
            onPointerMove={(event) => {
              if (drag?.pointer === event.pointerId) {
                setGesture({ ...drag, preview: preview(event, drag) })
              }
            }}
            onPointerUp={(event) => {
              if (drag?.pointer !== event.pointerId) {
                return
              }

              const notes = preview(event, drag)
              setGesture(undefined)
              if (notes === drag.original && drag.mode === 'move')
                select([notes[0].id])
              else {
                commit(notes)
              }
            }}
            onLostPointerCapture={() => setGesture(undefined)}
            onPointerCancel={() => setGesture(undefined)}
          >
            <Playhead
              zoom={zoom}
              start={region.startTick}
              duration={region.durationTicks}
            />
            {pitches.map((pitch) => (
              <div
                className={
                  'roll-row' + (label(pitch).includes('♯') ? ' black' : '')
                }
                key={pitch}
              />
            ))}
            {offset < 0 && (
              <div
                className="roll-silence"
                style={{ width: Math.min(width, tickToPixel(-offset, zoom)) }}
              />
            )}
            {region.notes.map((note) => block(note))}
            {drag?.preview.map((note) => block(note, true))}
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
