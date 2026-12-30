import { Fragment, useState } from 'react'
import { PPQ } from '@ian/music-core'
import { pixelsPerBar, pixelsPerBeat, tickRangeToPixels } from './coordinates'
import type { CSSProperties } from 'react'
import type { MidiRegion, Project } from '@ian/music-core'
import type { EditorSnapshot, EditorStore } from '../state/editorStore'

const DEFAULT_ZOOM = 88
const MIN_ZOOM = 44
const MAX_ZOOM = 220
const MINIMUM_BARS = 8
const MAX_RULER_LABELS = 160

interface ArrangementWorkspaceProps {
  project: Project
  editor: EditorSnapshot
  editorStore: EditorStore
}

function TimelineRuler({
  barCount,
  beatCount,
  barWidth,
  beatWidth,
}: {
  barCount: number
  beatCount: number
  barWidth: number
  beatWidth: number
}) {
  const labelInterval = Math.max(1, Math.ceil(barCount / MAX_RULER_LABELS))
  const beatLabelInterval = Math.max(1, Math.ceil(beatCount / 32))
  const labeledBars = []

  for (let barIndex = 0; barIndex < barCount; barIndex += labelInterval) {
    labeledBars.push(
      <div
        className="timeline-bar-label"
        key={barIndex}
        style={{ left: barIndex * barWidth, width: barWidth }}
      >
        <span>{barIndex + 1}</span>
        <div className="timeline-beat-labels" aria-hidden="true">
          {Array.from(
            { length: Math.ceil(beatCount / beatLabelInterval) },
            (_, labelIndex) => {
              const beatIndex = labelIndex * beatLabelInterval

              return (
                <span key={beatIndex} style={{ left: beatIndex * beatWidth }}>
                  {beatIndex + 1}
                </span>
              )
            },
          )}
        </div>
      </div>,
    )
  }

  return (
    <div className="timeline-ruler" aria-label="Bars and beats">
      {labeledBars}
    </div>
  )
}

function RegionBlock({
  region,
  trackId,
  selected,
  editorStore,
  zoom,
  timelineWidth,
}: {
  region: MidiRegion
  trackId: string
  selected: boolean
  editorStore: EditorStore
  zoom: number
  timelineWidth: number
}) {
  const geometry = tickRangeToPixels(
    region.startTick,
    region.durationTicks,
    zoom,
  )

  return (
    <button
      type="button"
      className={`timeline-region${selected ? ' is-selected' : ''}`}
      data-region-id={region.id}
      aria-pressed={selected}
      aria-label={`${region.name}, ${selected ? 'selected' : 'not selected'}`}
      onClick={(event) => {
        event.stopPropagation()
        const reference = { trackId, regionId: region.id }
        if (event.shiftKey) editorStore.toggleRegion(reference)
        else editorStore.selectRegion(reference)
      }}
      style={{
        left: geometry.start,
        right: timelineWidth - geometry.end,
      }}
      title={`${region.name} · ${region.durationTicks} ticks`}
    >
      {region.name}
    </button>
  )
}

export function ArrangementWorkspace({
  project,
  editor,
  editorStore,
}: ArrangementWorkspaceProps) {
  const [zoom, setZoom] = useState(DEFAULT_ZOOM)
  const { numerator, denominator } = project.timeSignature
  const beatWidth = pixelsPerBeat(zoom, denominator)
  const barWidth = pixelsPerBar(zoom, numerator, denominator)
  const ticksPerBar = (PPQ * 4 * numerator) / denominator
  const projectEndTick = project.tracks.reduce(
    (latestEnd, track) =>
      track.regions.reduce(
        (trackLatestEnd, region) =>
          Math.max(trackLatestEnd, region.startTick + region.durationTicks),
        latestEnd,
      ),
    0,
  )
  const barCount = Math.max(
    MINIMUM_BARS,
    Math.ceil(projectEndTick / ticksPerBar) + 1,
  )
  const timelineWidth = barCount * barWidth
  const gridStyle = {
    '--timeline-width': `${timelineWidth}px`,
    '--beat-width': `${beatWidth}px`,
    '--bar-width': `${barWidth}px`,
  } as CSSProperties

  return (
    <section
      className="arrangement-workspace"
      aria-label="Arrangement workspace"
    >
      <div className="arrangement-toolbar">
        <div>
          <p className="workspace-kicker">Arrangement</p>
          <p className="workspace-meter">
            {project.bpm} BPM · {numerator}/{denominator}
          </p>
        </div>
        <label className="zoom-control">
          <span>Horizontal zoom</span>
          <input
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step="any"
            value={zoom}
            onChange={(event) => setZoom(Number(event.currentTarget.value))}
          />
          <output>{Number(zoom.toFixed(1))} px / quarter</output>
        </label>
      </div>

      <div className="arrangement-scroll">
        <div className="arrangement-grid" style={gridStyle}>
          <div className="timeline-corner" aria-hidden="true">
            TRACK
          </div>
          <TimelineRuler
            barCount={barCount}
            beatCount={numerator}
            barWidth={barWidth}
            beatWidth={beatWidth}
          />
          {project.tracks.map((track) => (
            <Fragment key={track.id}>
              <button
                type="button"
                className={`track-header${editor.activeTrackId === track.id ? ' is-active' : ''}`}
                data-track-id={track.id}
                aria-pressed={editor.activeTrackId === track.id}
                onClick={() => editorStore.activateTrack(track.id)}
              >
                <span>{track.name}</span>
                <small>{track.regions.length} regions</small>
              </button>
              <div
                className="arrangement-lane"
                data-track-id={track.id}
                aria-label={`${track.name} arrangement lane`}
                onClick={(event) => {
                  if (event.target === event.currentTarget) {
                    editorStore.clearRegionSelection()
                  }
                }}
              >
                {track.regions.map((region) => (
                  <RegionBlock
                    key={region.id}
                    region={region}
                    trackId={track.id}
                    selected={editor.selectedRegions.some(
                      (selection) =>
                        selection.trackId === track.id &&
                        selection.regionId === region.id,
                    )}
                    editorStore={editorStore}
                    zoom={zoom}
                    timelineWidth={timelineWidth}
                  />
                ))}
              </div>
            </Fragment>
          ))}
        </div>
      </div>
    </section>
  )
}
