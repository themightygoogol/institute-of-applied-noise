import { Playhead, RulerSeek } from '../audio/TransportBar'
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { PPQ, addRegion, updateRegion } from '@ian/music-core'
import { instrumentForProgram } from '../instruments/catalogue'
import { colorForTrack } from '../instruments/palette'
import { RESIZE_END_CURSOR, RESIZE_START_CURSOR } from './resizeCursors'
import { INTENT_DRAG_STATE_EVENT, Tooltip } from '../ui/Tooltip'
import type { ProjectStore } from '../state/projectStore'
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import type { MidiRegion, MidiTrack, Project } from '@ian/music-core'
import type {
  EditorSnapshot,
  EditorStore,
  RegionReference,
} from '../state/editorStore'
import {
  commitRegionMove,
  deleteRegionSelection,
  describeMusicalDuration,
  describeTickDelta,
  duplicateRegionSelection,
  previewRegionPlacement,
  previewRegionMove,
  regionCreationInterval,
  regionResizeBoundaryAt,
  resizeRegionBoundary,
  snapTick,
  ticksPerSnap,
} from './editing'
import type {
  RegionMovePreview,
  RegionResizeBoundary,
  SnapResolution,
} from './editing'
import {
  pixelToTick,
  pixelsPerBar,
  pixelsPerBeat,
  scrollLeftForAnchoredZoom,
  tickRangeToPixels,
} from './coordinates'

const DEFAULT_ZOOM = 88
const MIN_ZOOM = 44
const MAX_ZOOM = 220
const MINIMUM_BARS = 8
const MAX_RULER_LABELS = 160
const SNAP_OPTIONS: readonly { value: SnapResolution; label: string }[] = [
  { value: 'bar', label: 'Bar' },
  { value: 'beat', label: 'Beat' },
  { value: 'eighth', label: '1/8' },
  { value: 'sixteenth', label: '1/16' },
  { value: 'off', label: 'Off' },
]

interface ArrangementWorkspaceProps {
  project: Project
  editor: EditorSnapshot
  editorStore: EditorStore
  projectStore: ProjectStore
  onCreateTrack(): void
  onOpenRegion?(reference: RegionReference): void
  showRegionActions?: boolean
}

interface Gesture {
  readonly pointerId: number
  readonly startX: number
  readonly lane: HTMLElement
  readonly mode: 'move' | 'resize-left' | 'resize-right' | 'create'
  readonly reference: RegionReference
  readonly references: readonly RegionReference[]
  readonly beforeSelection: EditorSnapshot
  readonly originalDuration: number
  readonly originalStart: number
  readonly region: MidiRegion
  readonly track: MidiTrack
}

interface ActiveGesture extends Gesture {
  readonly preview?: RegionMovePreview
  readonly durationTicks?: number
  readonly edgeTick?: number
  readonly candidate?: MidiRegion
  readonly pointerX?: number
  readonly pointerY?: number
}

function id(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
}

function ticksPerBar(project: Project): number {
  return (
    (PPQ * 4 * project.timeSignature.numerator) /
    project.timeSignature.denominator
  )
}

function TimelineRuler({
  zoom,
  barCount,
  beatCount,
  barWidth,
  beatWidth,
}: {
  zoom: number
  barCount: number
  beatCount: number
  barWidth: number
  beatWidth: number
}) {
  const labelInterval = Math.max(1, Math.ceil(barCount / MAX_RULER_LABELS))
  const beatLabelInterval = Math.max(1, Math.ceil(beatCount / 32))
  return (
    <div className="timeline-ruler" aria-label="Timeline ruler">
      {Array.from(
        { length: Math.ceil(barCount / labelInterval) },
        (_, index) => {
          const barIndex = index * labelInterval
          return (
            <div
              className="timeline-bar-label"
              key={barIndex}
              style={{ left: barIndex * barWidth, width: barWidth }}
            >
              <span>{barIndex + 1}</span>
              <div className="timeline-beat-labels" aria-hidden="true">
                {Array.from(
                  { length: Math.ceil(beatCount / beatLabelInterval) },
                  (_, beatIndex) => {
                    const position = beatIndex * beatLabelInterval
                    return (
                      <span
                        key={position}
                        style={{ left: position * beatWidth }}
                      >
                        {position + 1}
                      </span>
                    )
                  },
                )}
              </div>
            </div>
          )
        },
      )}
      <RulerSeek zoom={zoom} />
    </div>
  )
}

function RegionBlock({
  region,
  track,
  selected,
  zoom,
  width,
  gesture,
  onPointerDown,
  onClick,
}: {
  region: MidiRegion
  track: MidiTrack
  selected: boolean
  zoom: number
  width: number
  gesture?: ActiveGesture
  onPointerDown: (
    event: ReactPointerEvent<HTMLButtonElement>,
    track: MidiTrack,
    region: MidiRegion,
    boundary: RegionResizeBoundary,
  ) => void
  onClick: (
    event: React.MouseEvent<HTMLButtonElement>,
    reference: RegionReference,
  ) => void
}) {
  const [hoverBoundary, setHoverBoundary] =
    useState<RegionResizeBoundary>('move')
  const geometry = tickRangeToPixels(
    region.startTick,
    region.durationTicks,
    zoom,
  )
  const color = colorForTrack(
    track.program,
    track.percussion,
    track.colorPreference,
  )
  const preview = gesture?.preview?.destinations.find(
    (item) =>
      item.reference.trackId === track.id &&
      item.reference.regionId === region.id,
  )
  const trim = gesture?.preview?.trims.find(
    (item) =>
      item.reference.trackId === track.id &&
      item.reference.regionId === region.id,
  )
  const temporaryDuration =
    trim?.durationTicks ??
    (gesture?.reference.trackId === track.id &&
    gesture.reference.regionId === region.id
      ? gesture.durationTicks
      : undefined)
  const duration = temporaryDuration ?? region.durationTicks
  const displayStart =
    trim?.startTick ??
    (gesture?.mode === 'resize-left' &&
    gesture.reference.trackId === track.id &&
    gesture.reference.regionId === region.id
      ? gesture.edgeTick
      : undefined) ??
    preview?.startTick ??
    region.startTick
  const shown =
    gesture?.preview !== undefined &&
    (preview !== undefined ||
      trim !== undefined ||
      gesture.references.some(
        (reference) =>
          reference.trackId === track.id && reference.regionId === region.id,
      ))

  const isGestureRegion =
    gesture?.reference.trackId === track.id &&
    gesture.reference.regionId === region.id
  const cursor = isGestureRegion
    ? gesture.mode === 'move'
      ? 'grabbing'
      : gesture.mode === 'resize-left'
        ? RESIZE_START_CURSOR
        : gesture.mode === 'resize-right'
          ? RESIZE_END_CURSOR
          : 'crosshair'
    : hoverBoundary === 'left'
      ? RESIZE_START_CURSOR
      : hoverBoundary === 'right'
        ? RESIZE_END_CURSOR
        : 'grab'

  return (
    <>
      {gesture?.preview &&
        gesture.references.some(
          (reference) =>
            reference.trackId === track.id && reference.regionId === region.id,
        ) && (
          <div
            className="timeline-region-origin"
            aria-hidden="true"
            style={{
              left: geometry.start,
              right: width - geometry.end,
              borderColor: color.value,
            }}
          />
        )}
      <Tooltip
        label={`${region.name} · ${region.durationTicks} ticks · ${hoverBoundary === 'left' ? 'Drag lower-left to resize start' : hoverBoundary === 'right' ? 'Drag lower-right to resize end' : 'Drag to move · Double-click or Enter to edit notes'}`}
      >
        <button
          type="button"
          className={`timeline-region${selected ? ' is-selected' : ''}${shown ? ' is-hidden-source' : ''}`}
          data-region-id={region.id}
          data-track-id={track.id}
          aria-pressed={selected}
          aria-label={`${region.name}, ${selected ? 'selected' : 'not selected'}`}
          data-hover-boundary={hoverBoundary}
          onPointerMove={(event) => {
            if (
              gesture?.mode !== undefined &&
              gesture.reference.trackId === track.id &&
              gesture.reference.regionId === region.id
            ) {
              return
            }
            const bounds = event.currentTarget.getBoundingClientRect()
            const boundary = regionResizeBoundaryAt(
              event.clientX - bounds.left,
              event.clientY - bounds.top,
              bounds.width,
              bounds.height,
            )
            setHoverBoundary(boundary)
          }}
          onPointerLeave={() => {
            if (
              gesture?.mode !== undefined &&
              gesture.reference.trackId === track.id &&
              gesture.reference.regionId === region.id
            ) {
              return
            }
            setHoverBoundary('move')
          }}
          onPointerDown={(event) => {
            const bounds = event.currentTarget.getBoundingClientRect()
            const boundary = regionResizeBoundaryAt(
              event.clientX - bounds.left,
              event.clientY - bounds.top,
              bounds.width,
              bounds.height,
            )
            onPointerDown(event, track, region, boundary)
          }}
          onClick={(event) =>
            onClick(event, { trackId: track.id, regionId: region.id })
          }
          style={
            {
              left: (displayStart / PPQ) * zoom,
              width: (duration / PPQ) * zoom,
              '--region-fill': color.region,
              '--region-selected': color.selected,
              '--region-edge': color.value,
              '--region-text': color.text,
              cursor,
            } as CSSProperties
          }
        >
          {region.name}
        </button>
      </Tooltip>
    </>
  )
}

export function ArrangementWorkspace({
  project,
  editor,
  editorStore,
  projectStore,
  onCreateTrack,
  onOpenRegion,
  showRegionActions = true,
}: ArrangementWorkspaceProps) {
  const [zoom, setZoom] = useState(DEFAULT_ZOOM)
  const [snap, setSnap] = useState<SnapResolution>('beat')
  const [gesture, setGesture] = useState<ActiveGesture>()
  const [message, setMessage] = useState('')
  const suppressClick = useRef(false)
  const suppressDoubleClickUntil = useRef(0)
  const arrangementScroll = useRef<HTMLDivElement>(null)
  const projectView = project
  const { numerator, denominator } = projectView.timeSignature
  const beatWidth = pixelsPerBeat(zoom, denominator)
  const barWidth = pixelsPerBar(zoom, numerator, denominator)
  const endTick = projectView.tracks.reduce(
    (latest, track) =>
      track.regions.reduce(
        (max, region) => Math.max(max, region.startTick + region.durationTicks),
        latest,
      ),
    0,
  )
  const barCount = Math.max(
    MINIMUM_BARS,
    Math.ceil(endTick / ticksPerBar(projectView)) + 1,
  )
  const timelineWidth = barCount * barWidth
  const gridStyle = {
    '--timeline-width': `${timelineWidth}px`,
    '--beat-width': `${beatWidth}px`,
    '--bar-width': `${barWidth}px`,
  } as CSSProperties
  const selected = editor.selectedRegions
  const previewingGesture = gesture?.preview !== undefined
  const selectedRegions = useMemo(
    () =>
      selected
        .map((reference) => ({
          reference,
          region: projectView.tracks
            .find((track) => track.id === reference.trackId)
            ?.regions.find((region) => region.id === reference.regionId),
        }))
        .filter(
          (item): item is { reference: RegionReference; region: MidiRegion } =>
            item.region !== undefined,
        ),
    [selected, projectView],
  )

  const commit = useCallback(
    (operation: (current: Project) => Project, before = editor) => {
      const after = editorStore.getSnapshot()
      projectStore.update(operation, { before, after })
    },
    [editor, editorStore, projectStore],
  )

  useEffect(() => {
    if (!previewingGesture) {
      return
    }

    window.dispatchEvent(
      new CustomEvent(INTENT_DRAG_STATE_EVENT, { detail: true }),
    )
    return () => {
      window.dispatchEvent(
        new CustomEvent(INTENT_DRAG_STATE_EVENT, { detail: false }),
      )
    }
  }, [previewingGesture])

  function beginGesture(
    event: ReactPointerEvent<HTMLButtonElement | HTMLSpanElement>,
    track: MidiTrack,
    region: MidiRegion,
    boundary: RegionResizeBoundary,
  ) {
    if (event.button !== 0) {
      return
    }
    if (event.shiftKey) {
      return
    }

    event.currentTarget.setPointerCapture(event.pointerId)
    const beforeSelection = editorStore.getSnapshot()
    const reference = { trackId: track.id, regionId: region.id }
    if (
      !beforeSelection.selectedRegions.some(
        (item) => item.trackId === track.id && item.regionId === region.id,
      )
    ) {
      editorStore.selectRegion(reference)
    }
    const lane = event.currentTarget.closest('.arrangement-lane')
    if (!(lane instanceof HTMLElement)) {
      return
    }

    const nextSelection = editorStore.getSnapshot()
    setGesture({
      pointerId: event.pointerId,
      startX: event.clientX,
      lane,
      mode:
        boundary === 'left'
          ? 'resize-left'
          : boundary === 'right'
            ? 'resize-right'
            : 'move',
      reference,
      references:
        boundary === 'move' ? nextSelection.selectedRegions : [reference],
      beforeSelection,
      originalDuration: region.durationTicks,
      originalStart: region.startTick,
      region,
      track,
    })
  }

  const timelineTickAt = useCallback(
    (clientX: number, lane: HTMLElement): number => {
      const bounds = lane.getBoundingClientRect()
      return pixelToTick(clientX - bounds.left, zoom)
    },
    [zoom],
  )

  const zoomAt = useCallback(
    (clientX: number, nextZoom: number) => {
      const viewport = arrangementScroll.current
      const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom))
      if (!viewport || next === zoom) {
        return
      }

      const bounds = viewport.getBoundingClientRect()
      const localX = clientX - bounds.left
      const cornerWidth =
        viewport.querySelector<HTMLElement>('.timeline-corner')?.offsetWidth ??
        192
      const nextScrollLeft = scrollLeftForAnchoredZoom(
        viewport.scrollLeft,
        localX,
        cornerWidth,
        zoom,
        next,
      )
      setZoom(next)
      requestAnimationFrame(() => {
        viewport.scrollLeft = nextScrollLeft
      })
    },
    [zoom],
  )

  const timelineCenterX = useCallback((): number | undefined => {
    const viewport = arrangementScroll.current
    if (!viewport) {
      return undefined
    }

    const bounds = viewport.getBoundingClientRect()
    const cornerWidth =
      viewport.querySelector<HTMLElement>('.timeline-corner')?.offsetWidth ??
      192
    return bounds.left + cornerWidth + (bounds.width - cornerWidth) / 2
  }, [])

  function beginCreateGesture(
    event: ReactPointerEvent<HTMLDivElement>,
    track: MidiTrack,
  ) {
    if (event.button !== 0 || event.target !== event.currentTarget) {
      return
    }

    const lane = event.currentTarget
    lane.focus({ preventScroll: true })
    lane.setPointerCapture(event.pointerId)
    const startTick = snapTick(
      projectView,
      timelineTickAt(event.clientX, lane),
      snap,
    )
    const region: MidiRegion = {
      id: id('region'),
      name: 'MIDI Region',
      startTick,
      durationTicks: ticksPerBar(projectView),
      notes: [],
    }
    const beforeSelection = editorStore.getSnapshot()
    const reference = { trackId: track.id, regionId: region.id }
    setGesture({
      pointerId: event.pointerId,
      startX: event.clientX,
      lane,
      mode: 'create',
      reference,
      references: [],
      beforeSelection,
      originalDuration: region.durationTicks,
      originalStart: region.startTick,
      region,
      track,
    })
  }

  useEffect(() => {
    if (!gesture) {
      return
    }

    const activeGesture = gesture
    function onMove(event: PointerEvent) {
      if (event.pointerId !== activeGesture.pointerId) {
        return
      }

      const pixels = event.clientX - activeGesture.startX
      if (
        !activeGesture.preview &&
        activeGesture.edgeTick === undefined &&
        Math.abs(pixels) < 4
      ) {
        return
      }
      if (activeGesture.mode === 'move') {
        const rawDelta = Math.round((pixels / zoom) * PPQ)
        const referenceRegion = projectView.tracks
          .find((track) => track.id === activeGesture.reference.trackId)
          ?.regions.find(
            (region) => region.id === activeGesture.reference.regionId,
          )
        if (!referenceRegion) {
          return
        }

        const snappedStart = snapTick(
          projectView,
          Math.max(0, referenceRegion.startTick + rawDelta),
          snap,
        )
        const preview = previewRegionMove(
          projectView,
          activeGesture.references,
          snappedStart - referenceRegion.startTick,
        )
        setGesture({
          ...activeGesture,
          preview,
          pointerX: event.clientX,
          pointerY: event.clientY,
        })
        setMessage(
          preview.error ??
            `${activeGesture.references.length > 1 ? `${activeGesture.references.length} regions · ` : ''}${describeTickDelta(projectView, preview.deltaTicks)}${preview.trims.map((trim) => ` · ${trim.region.name} −${describeTickDelta(projectView, trim.trimmedTicks).slice(1)}`).join('')}`,
        )
      } else {
        const pointerTick = snapTick(
          projectView,
          timelineTickAt(event.clientX, activeGesture.lane),
          snap,
        )
        let candidate: MidiRegion
        if (activeGesture.mode === 'create') {
          const interval = regionCreationInterval(
            projectView,
            activeGesture.originalStart,
            pointerTick,
            snap,
          )
          candidate = {
            ...activeGesture.region,
            ...interval,
          }
        } else if (activeGesture.mode === 'resize-left') {
          const sourceOffset = activeGesture.region.sourceOffsetTicks ?? 0
          const endTick =
            activeGesture.originalStart + activeGesture.originalDuration
          const minimumDuration = Math.max(
            1,
            Math.round(ticksPerSnap(projectView, snap)),
          )
          const startTick = Math.max(
            0,
            Math.min(pointerTick, endTick - minimumDuration),
          )
          candidate = {
            ...activeGesture.region,
            startTick,
            durationTicks: endTick - startTick,
            sourceOffsetTicks:
              sourceOffset + startTick - activeGesture.originalStart,
          }
        } else {
          const minimumDuration = Math.max(
            1,
            Math.round(ticksPerSnap(projectView, snap)),
          )
          const endTick = Math.max(
            activeGesture.originalStart + minimumDuration,
            pointerTick,
          )
          candidate = {
            ...activeGesture.region,
            durationTicks: endTick - activeGesture.originalStart,
          }
        }
        const preview = previewRegionPlacement(
          projectView,
          activeGesture.track.id,
          candidate,
        )
        const durationTicks = candidate.durationTicks
        setGesture({
          ...activeGesture,
          preview,
          candidate,
          edgeTick:
            activeGesture.mode === 'resize-left'
              ? candidate.startTick
              : undefined,
          durationTicks,
          pointerX: event.clientX,
          pointerY: event.clientY,
        })
        setMessage(
          `${activeGesture.mode === 'create' ? 'Create' : 'Duration'} · ${describeMusicalDuration(projectView, durationTicks)}${preview.error ? ` · ${preview.error}` : preview.trims.map((trim) => ` · ${trim.region.name} ${trim.edge === 'left' ? 'left' : 'right'} edge −${describeTickDelta(projectView, trim.trimmedTicks).slice(1)}`).join('')}`,
        )
      }
    }
    function finish(event: PointerEvent, cancel: boolean) {
      if (event.pointerId !== activeGesture.pointerId) {
        return
      }

      if (cancel) {
        editorStore.restore(activeGesture.beforeSelection)
        suppressClick.current = false
      } else if (activeGesture.preview) {
        suppressClick.current = true
        if (activeGesture.mode === 'create') {
          suppressDoubleClickUntil.current = performance.now() + 450
        }
      }
      if (
        !cancel &&
        activeGesture.preview &&
        !activeGesture.preview.error &&
        (activeGesture.mode === 'move'
          ? activeGesture.preview.deltaTicks !== 0
          : activeGesture.mode === 'create'
            ? activeGesture.candidate !== undefined
            : activeGesture.candidate !== undefined &&
              (activeGesture.candidate.startTick !==
                activeGesture.originalStart ||
                activeGesture.candidate.durationTicks !==
                  activeGesture.originalDuration ||
                (activeGesture.candidate.sourceOffsetTicks ?? 0) !==
                  (activeGesture.region.sourceOffsetTicks ?? 0)))
      ) {
        if (activeGesture.mode === 'create') {
          const candidate = activeGesture.candidate!
          editorStore.selectRegion(activeGesture.reference)
          commit(
            (current) =>
              commitRegionMove(
                addRegion(current, activeGesture.track.id, candidate),
                activeGesture.preview!,
              ),
            activeGesture.beforeSelection,
          )
        } else if (activeGesture.mode === 'move') {
          commit(
            (current) => commitRegionMove(current, activeGesture.preview!),
            activeGesture.beforeSelection,
          )
        } else {
          const candidate = activeGesture.candidate!
          const boundary =
            activeGesture.mode === 'resize-left' ? 'left' : 'right'
          const edgeTick =
            boundary === 'left'
              ? candidate.startTick
              : candidate.startTick + candidate.durationTicks
          commit(
            (current) =>
              commitRegionMove(
                resizeRegionBoundary(
                  current,
                  activeGesture.reference,
                  boundary,
                  edgeTick,
                ),
                activeGesture.preview!,
              ),
            activeGesture.beforeSelection,
          )
        }
      }
      setGesture(undefined)
      setMessage('')
    }
    const pointerUp = (event: PointerEvent) => finish(event, false)
    const pointerCancel = (event: PointerEvent) => finish(event, true)
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        editorStore.restore(activeGesture.beforeSelection)
        suppressClick.current = true
        setGesture(undefined)
        setMessage('')
      }
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', pointerUp)
    window.addEventListener('pointercancel', pointerCancel)
    window.addEventListener('keydown', keydown)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', pointerUp)
      window.removeEventListener('pointercancel', pointerCancel)
      window.removeEventListener('keydown', keydown)
    }
  }, [
    gesture,
    zoom,
    snap,
    projectView,
    projectStore,
    editorStore,
    commit,
    timelineTickAt,
  ])

  function createRegion(track: MidiTrack, startTick: number) {
    const durationTicks = ticksPerBar(projectView)
    const region: MidiRegion = {
      id: id('region'),
      name: 'MIDI Region',
      startTick: snapTick(projectView, startTick, snap),
      durationTicks,
      notes: [],
    }
    const before = editorStore.getSnapshot()
    editorStore.selectRegion({ trackId: track.id, regionId: region.id })
    commit((current) => addRegion(current, track.id, region), before)
  }

  const duplicateSelection = useCallback(() => {
    if (!selectedRegions.length) {
      return
    }

    const before = editorStore.getSnapshot()
    const references = selectedRegions.map(({ reference }) => reference)
    const duplicateRefs = selectedRegions.map(({ reference }) => ({
      trackId: reference.trackId,
      regionId: id('region'),
    }))
    editorStore.restore({ ...before, selectedRegions: duplicateRefs })
    commit(
      (current) =>
        duplicateRegionSelection(
          current,
          references,
          duplicateRefs.map((reference) => reference.regionId),
        ).project,
      before,
    )
  }, [selectedRegions, editorStore, commit])

  const deleteSelection = useCallback(() => {
    if (!selectedRegions.length) {
      return
    }

    const before = editorStore.getSnapshot()
    const references = selectedRegions.map(({ reference }) => reference)
    editorStore.restore({
      ...before,
      selectedRegions: before.selectedRegions.filter(
        (reference) =>
          !references.some(
            (deleting) =>
              deleting.trackId === reference.trackId &&
              deleting.regionId === reference.regionId,
          ),
      ),
    })
    commit((current) => deleteRegionSelection(current, references), before)
  }, [selectedRegions, editorStore, commit])

  useEffect(() => {
    function onKeydown(event: KeyboardEvent) {
      const target = event.target
      const targetElement = target instanceof Element ? target : null
      if (targetElement?.closest('.piano-roll')) {
        return
      }
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName))
      ) {
        return
      }

      if (
        (event.metaKey || event.ctrlKey) &&
        targetElement?.closest('.arrangement-workspace')
      ) {
        if (event.key === '=' || event.key === '+') {
          event.preventDefault()
          const center = timelineCenterX()
          if (center !== undefined) {
            zoomAt(center, zoom * 1.12)
          }
          return
        }
        if (event.key === '-') {
          event.preventDefault()
          const center = timelineCenterX()
          if (center !== undefined) {
            zoomAt(center, zoom / 1.12)
          }
          return
        }
      }
      const command = event.metaKey || event.ctrlKey
      if (command && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) {
          projectStore.redo()
        } else {
          projectStore.undo()
        }
      } else if (command && event.key.toLowerCase() === 'd') {
        event.preventDefault()
        duplicateSelection()
      } else if (
        (event.key === 'Delete' || event.key === 'Backspace') &&
        selectedRegions.length
      ) {
        event.preventDefault()
        deleteSelection()
      } else if (event.key === 'Escape' && !gesture) {
        editorStore.clearRegionSelection()
      }
    }
    window.addEventListener('keydown', onKeydown)
    return () => window.removeEventListener('keydown', onKeydown)
  }, [
    selectedRegions.length,
    gesture,
    projectStore,
    editorStore,
    duplicateSelection,
    deleteSelection,
    zoom,
    zoomAt,
    timelineCenterX,
  ])

  return (
    <section
      className="arrangement-workspace"
      aria-label="Arrangement workspace"
      onKeyDown={(event) => {
        if (event.key !== 'Enter') {
          return
        }

        const button = (event.target as HTMLElement).closest<HTMLElement>(
          '[data-region-id]',
        )
        if (button?.dataset.trackId && button.dataset.regionId) {
          event.preventDefault()
          onOpenRegion?.({
            trackId: button.dataset.trackId,
            regionId: button.dataset.regionId,
          })
        }
      }}
    >
      <div className="arrangement-toolbar">
        <div>
          <p className="workspace-kicker">Arrangement</p>
          <Tooltip label="Project tempo and time signature">
            <p className="workspace-meter">
              {projectView.bpm} BPM · {numerator}/{denominator}
            </p>
          </Tooltip>
        </div>
        <div className="timeline-controls">
          <label className="snap-control">
            <span>Snap</span>
            <select
              value={snap}
              onChange={(event) => {
                const option = SNAP_OPTIONS.find(
                  (item) => item.value === event.currentTarget.value,
                )
                if (option) {
                  setSnap(option.value)
                }
              }}
            >
              {SNAP_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="zoom-control">
            <span>Horizontal zoom</span>
            <Tooltip label="Cmd/Ctrl + = or −; Option/Alt + wheel over the timeline">
              <input
                type="range"
                min={MIN_ZOOM}
                max={MAX_ZOOM}
                step="any"
                value={zoom}
                onChange={(event) => {
                  const center = timelineCenterX()
                  if (center !== undefined) {
                    zoomAt(center, Number(event.currentTarget.value))
                  }
                }}
              />
            </Tooltip>
            <output>{Number(zoom.toFixed(1))} px / quarter</output>
          </label>
          {showRegionActions && (
            <Tooltip label="Duplicate selected regions (⌘/Ctrl+D)">
              <button
                type="button"
                className="compact-button"
                onClick={duplicateSelection}
                disabled={!selected.length}
              >
                Duplicate
              </button>
            </Tooltip>
          )}
          {showRegionActions && (
            <Tooltip label="Delete selected regions">
              <button
                type="button"
                className="compact-button danger-button"
                onClick={deleteSelection}
                disabled={!selected.length}
              >
                Delete
              </button>
            </Tooltip>
          )}
          <Tooltip label="Create a one-bar region at the end of the arrangement">
            <button
              type="button"
              className="compact-button"
              disabled={!projectView.tracks.length}
              onClick={() => {
                const track =
                  projectView.tracks.find(
                    (item) => item.id === editor.activeTrackId,
                  ) ?? projectView.tracks[0]
                if (track) {
                  createRegion(track, endTick)
                }
              }}
            >
              + Region
            </button>
          </Tooltip>
          {showRegionActions && selectedRegions.length === 1 && (
            <button
              type="button"
              className="compact-button"
              onClick={() => {
                const item = selectedRegions[0]!
                const name = window.prompt('Region name', item.region.name)
                if (name?.trim()) {
                  commit((current) => {
                    const found = current.tracks
                      .find((track) => track.id === item.reference.trackId)
                      ?.regions.find(
                        (region) => region.id === item.reference.regionId,
                      )
                    return found
                      ? updateRegion(current, item.reference.trackId, {
                          ...found,
                          name: name.trim(),
                        })
                      : current
                  })
                }
              }}
            >
              Rename
            </button>
          )}
        </div>
      </div>
      <div
        className="arrangement-scroll"
        ref={arrangementScroll}
        onWheel={(event) => {
          if (!event.altKey) {
            return
          }

          event.preventDefault()
          zoomAt(event.clientX, zoom * Math.exp(-event.deltaY * 0.002))
        }}
      >
        <div className="arrangement-grid" style={gridStyle}>
          <div className="timeline-corner">
            <Tooltip label="Top-row numbers are bars; lower-row numbers are beats within each bar.">
              <div
                className="ruler-corner-labels"
                aria-label="Ruler numbers: bar and beat rows"
                tabIndex={0}
              >
                <span aria-label="Bar numbers">Bar</span>
                <span aria-label="Beat numbers within each bar">Beat</span>
              </div>
            </Tooltip>
          </div>
          <Playhead zoom={zoom} />
          <TimelineRuler
            zoom={zoom}
            barCount={barCount}
            beatCount={numerator}
            barWidth={barWidth}
            beatWidth={beatWidth}
          />
          {projectView.tracks.map((track) => {
            const color = colorForTrack(
              track.program,
              track.percussion,
              track.colorPreference,
            )
            return (
              <Fragment key={track.id}>
                <button
                  type="button"
                  className={`track-header${editor.activeTrackId === track.id ? ' is-active' : ''}`}
                  data-track-id={track.id}
                  aria-pressed={editor.activeTrackId === track.id}
                  style={{ '--track-color': color.value } as CSSProperties}
                  onClick={() => editorStore.activateTrack(track.id)}
                >
                  <span>{track.name}</span>
                  <small>
                    {track.regions.length} regions ·{' '}
                    {instrumentForProgram(track.program ?? -1)?.name ??
                      (track.percussion ? 'Percussion' : 'Unassigned')}
                  </small>
                </button>
                <div
                  className="arrangement-lane"
                  data-track-id={track.id}
                  tabIndex={-1}
                  aria-label={`${track.name} arrangement lane`}
                  style={{ '--track-color': color.value } as CSSProperties}
                  onClick={(event) => {
                    if (
                      event.target === event.currentTarget &&
                      suppressClick.current
                    ) {
                      suppressClick.current = false
                      return
                    }
                    if (event.target === event.currentTarget) {
                      editorStore.clearRegionSelection()
                    }
                  }}
                  onPointerDown={(event) => beginCreateGesture(event, track)}
                  onDoubleClick={(event) => {
                    const button = (
                      event.target as HTMLElement
                    ).closest<HTMLElement>('[data-region-id]')
                    if (button?.dataset.regionId) {
                      onOpenRegion?.({
                        trackId: track.id,
                        regionId: button.dataset.regionId,
                      })
                      return
                    }
                    if (event.target !== event.currentTarget) {
                      return
                    }

                    if (performance.now() < suppressDoubleClickUntil.current) {
                      suppressDoubleClickUntil.current = 0
                      return
                    }
                    const bounds = event.currentTarget.getBoundingClientRect()
                    const tick = pixelToTick(event.clientX - bounds.left, zoom)
                    createRegion(track, tick)
                  }}
                >
                  {track.regions.map((region) => (
                    <RegionBlock
                      key={region.id}
                      region={region}
                      track={track}
                      selected={selected.some(
                        (reference) =>
                          reference.trackId === track.id &&
                          reference.regionId === region.id,
                      )}
                      zoom={zoom}
                      width={timelineWidth}
                      gesture={gesture}
                      onPointerDown={(
                        event,
                        currentTrack,
                        currentRegion,
                        boundary,
                      ) => {
                        beginGesture(
                          event,
                          currentTrack,
                          currentRegion,
                          boundary,
                        )
                      }}
                      onClick={(event, reference) => {
                        event.stopPropagation()
                        if (suppressClick.current) {
                          suppressClick.current = false
                          return
                        }
                        if (event.shiftKey) {
                          editorStore.toggleRegion(reference)
                        } else {
                          editorStore.selectRegion(reference)
                        }
                      }}
                    />
                  ))}
                  {gesture?.preview?.destinations
                    .filter(
                      (destination) =>
                        destination.reference.trackId === track.id,
                    )
                    .map((destination) => {
                      const destinationTrack = projectView.tracks.find(
                        (item) => item.id === track.id,
                      )!
                      const regionColor = colorForTrack(
                        destinationTrack.program,
                        destinationTrack.percussion,
                        destinationTrack.colorPreference,
                      )
                      return (
                        <div
                          key={destination.reference.regionId}
                          className={`region-destination${gesture.preview?.error ? ' is-invalid' : ''}`}
                          style={
                            {
                              left: (destination.startTick / PPQ) * zoom,
                              width:
                                (destination.region.durationTicks / PPQ) * zoom,
                              '--region-fill': regionColor.selected,
                              '--region-edge': regionColor.value,
                            } as CSSProperties
                          }
                        >
                          {destination.region.name}
                        </div>
                      )
                    })}
                  {gesture?.preview?.trims
                    .filter((trim) => trim.reference.trackId === track.id)
                    .map((trim) => (
                      <div
                        key={`trim-${trim.reference.regionId}`}
                        className="region-trim-preview"
                        style={{
                          left:
                            ((trim.edge === 'left'
                              ? trim.startTick
                              : trim.startTick + trim.durationTicks) /
                              PPQ) *
                            zoom,
                        }}
                      />
                    ))}
                  {gesture?.preview?.trims
                    .filter((trim) => trim.reference.trackId === track.id)
                    .map((trim) => (
                      <div
                        key={`trim-destination-${trim.reference.regionId}`}
                        className="region-trim-destination"
                        style={
                          {
                            left: (trim.startTick / PPQ) * zoom,
                            width: (trim.durationTicks / PPQ) * zoom,
                            '--region-fill': color.selected,
                            '--region-edge': color.value,
                          } as CSSProperties
                        }
                      >
                        {trim.region.name}
                      </div>
                    ))}
                </div>
              </Fragment>
            )
          })}
          <Tooltip label="Add a MIDI track">
            <button
              type="button"
              className="track-add-row"
              onClick={onCreateTrack}
            >
              + Add Track
            </button>
          </Tooltip>
          <div className="prospective-track-lane" aria-hidden="true" />
        </div>
      </div>
      {message && gesture && (
        <div
          className="gesture-feedback"
          role="status"
          style={{
            left: (gesture.pointerX ?? gesture.startX) + 12,
            top: (gesture.pointerY ?? 0) - 36,
          }}
        >
          {message}
        </div>
      )}
      <div className="arrangement-status" aria-live="polite">
        {selected.length
          ? `${selected.length} region${selected.length === 1 ? '' : 's'} selected`
          : 'Double-click an empty lane to create a one-bar MIDI region'}
      </div>
    </section>
  )
}
