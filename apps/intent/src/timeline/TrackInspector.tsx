import { PlaybackContext } from '../audio/playbackContext'
import { TrackMix } from '../audio/TransportBar'
import { useContext, useState } from 'react'
import {
  addTrack,
  removeTrack,
  renameRegion,
  updateTrack,
} from '@ian/music-core'
import { GM_INSTRUMENTS, instrumentForProgram } from '../instruments/catalogue'
import { TRACK_PALETTE, colorForTrack } from '../instruments/palette'
import type { FormEvent } from 'react'
import type { EditorStore } from '../state/editorStore'
import type { ProjectStore } from '../state/projectStore'
import type { MidiTrack, Project } from '@ian/music-core'
import type { RegionReference } from '../state/editorStore'
import {
  deleteRegionSelection,
  describeMusicalDuration,
  describeMusicalPosition,
  duplicateRegionSelection,
} from './editing'
import { Tooltip } from '../ui/Tooltip'

export type InspectorContext = 'track' | 'region'

interface TrackInspectorProps {
  project: Project
  activeTrackId: string | null
  selectedRegions: readonly RegionReference[]
  context: InspectorContext
  onContextChange(context: InspectorContext): void
  projectStore: ProjectStore
  editorStore: EditorStore
  creatingTrack: boolean
  onCreateTrack(): void
  onCancelCreate(): void
  onHide(): void
}

function createId(): string {
  return `track-${crypto.randomUUID()}`
}

export function TrackInspector({
  project,
  activeTrackId,
  selectedRegions,
  context,
  onContextChange,
  projectStore,
  editorStore,
  creatingTrack,
  onCreateTrack,
  onCancelCreate,
  onHide,
}: TrackInspectorProps) {
  const engine = useContext(PlaybackContext)
  const track = project.tracks.find((item) => item.id === activeTrackId)
  const [nameDraft, setNameDraft] = useState<string | undefined>(
    creatingTrack ? '' : undefined,
  )
  const [createFamilyIndex, setCreateFamilyIndex] = useState(0)
  const [createProgram, setCreateProgram] = useState(0)
  const [createPercussion, setCreatePercussion] = useState(false)
  const [createColorMode, setCreateColorMode] = useState<'auto' | 'manual'>(
    'auto',
  )
  const [createPaletteId, setCreatePaletteId] = useState('blue')
  const regionToken = selectedRegions
    .map((reference) => `${reference.trackId}:${reference.regionId}`)
    .join('|')
  const [regionNameDraft, setRegionNameDraft] = useState<
    { readonly token: string; readonly name: string } | undefined
  >()
  const name = creatingTrack
    ? (nameDraft ?? '')
    : (nameDraft ?? track?.name ?? '')
  const familyIndex = creatingTrack
    ? createFamilyIndex
    : track?.percussion
      ? GM_INSTRUMENTS.length
      : track?.program === undefined
        ? 0
        : Math.floor(track.program / 8)
  const program = creatingTrack ? createProgram : (track?.program ?? -1)
  const percussion = creatingTrack
    ? createPercussion
    : (track?.percussion ?? false)
  const colorMode = creatingTrack
    ? createColorMode
    : (track?.colorPreference?.mode ?? 'auto')
  const paletteId = creatingTrack
    ? createPaletteId
    : track?.colorPreference?.mode === 'manual'
      ? track.colorPreference.paletteId
      : 'blue'
  const selected = selectedRegions.flatMap((reference) => {
    const parentTrack = project.tracks.find(
      (item) => item.id === reference.trackId,
    )
    const region = parentTrack?.regions.find(
      (item) => item.id === reference.regionId,
    )
    return parentTrack && region
      ? [{ reference, track: parentTrack, region }]
      : []
  })
  const singleRegion = selected.length === 1 ? selected[0] : undefined
  const regionName =
    regionNameDraft?.token === regionToken
      ? regionNameDraft.name
      : (singleRegion?.region.name ?? '')

  function commitTrackChange(change: (current: MidiTrack) => MidiTrack) {
    if (!track) {
      return
    }

    projectStore.update((currentProject) => {
      const current = currentProject.tracks.find((item) => item.id === track.id)
      return current
        ? updateTrack(currentProject, change(current))
        : currentProject
    })
  }

  function commitName() {
    if (!track) {
      return
    }

    const nextName = name.trim()
    if (nextName && nextName !== track.name) {
      commitTrackChange((current) => ({ ...current, name: nextName }))
    } else {
      setNameDraft(undefined)
    }
  }

  function chooseFamily(nextFamily: number) {
    setCreateFamilyIndex(nextFamily)
    if (nextFamily === GM_INSTRUMENTS.length) {
      setCreatePercussion(true)
      if (track && (!track.percussion || track.program !== undefined)) {
        commitTrackChange((current) => ({
          ...current,
          percussion: true,
          program: undefined,
        }))
      }
      return
    }

    const nextProgram = nextFamily * 8
    setCreateProgram(nextProgram)
    setCreatePercussion(false)
    if (track && (track.percussion || track.program !== nextProgram)) {
      commitTrackChange((current) => ({
        ...current,
        percussion: false,
        program: nextProgram,
      }))
    }
  }

  function chooseProgram(nextProgram: number) {
    setCreateProgram(nextProgram)
    if (track && (track.percussion || track.program !== nextProgram)) {
      commitTrackChange((current) => ({
        ...current,
        percussion: false,
        program: nextProgram,
      }))
    }
  }

  function chooseColor(mode: 'auto' | 'manual', nextPaletteId = paletteId) {
    setCreateColorMode(mode)
    setCreatePaletteId(nextPaletteId)
    if (!track) {
      return
    }

    const currentPreference = track.colorPreference
    if (mode === 'auto' && currentPreference?.mode !== 'manual') {
      return
    }

    if (
      mode === 'manual' &&
      currentPreference?.mode === 'manual' &&
      currentPreference.paletteId === nextPaletteId
    ) {
      return
    }

    commitTrackChange((current) => ({
      ...current,
      colorPreference:
        mode === 'auto'
          ? { mode: 'auto' }
          : { mode: 'manual', paletteId: nextPaletteId },
    }))
  }

  function createTrack(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const isPercussion = familyIndex === GM_INSTRUMENTS.length || percussion
    const resolvedProgram = isPercussion ? undefined : program
    const resolvedName =
      name.trim() ||
      (isPercussion ? 'Percussion' : instrumentForProgram(program)?.name) ||
      'MIDI Track'
    const newTrack: MidiTrack = {
      id: createId(),
      name: resolvedName,
      regions: [],
      ...(resolvedProgram === undefined ? {} : { program: resolvedProgram }),
      percussion: isPercussion,
      colorPreference:
        colorMode === 'auto' ? { mode: 'auto' } : { mode: 'manual', paletteId },
    }
    const before = editorStore.getSnapshot()
    editorStore.activateTrack(newTrack.id)
    projectStore.update((current) => addTrack(current, newTrack), {
      before,
      after: editorStore.getSnapshot(),
    })
    onCancelCreate()
  }

  function deleteTrack() {
    if (
      !track ||
      !window.confirm(`Delete ${track.name} and all its regions?`)
    ) {
      return
    }

    const before = editorStore.getSnapshot()
    editorStore.restore({
      activeTrackId:
        before.activeTrackId === track.id ? null : before.activeTrackId,
      selectedRegions: before.selectedRegions.filter(
        (item) => item.trackId !== track.id,
      ),
    })
    projectStore.update((current) => removeTrack(current, track.id), {
      before,
      after: editorStore.getSnapshot(),
    })
  }

  function commitRegionName() {
    if (!singleRegion) {
      return
    }

    const nextName = regionName.trim()
    if (nextName && nextName !== singleRegion.region.name) {
      projectStore.update((current) =>
        renameRegion(
          current,
          singleRegion.reference.trackId,
          singleRegion.reference.regionId,
          nextName,
        ),
      )
    }
    setRegionNameDraft(undefined)
  }

  function duplicateSelection() {
    if (selected.length === 0) {
      return
    }

    const before = editorStore.getSnapshot()
    const references = selected.map((item) => item.reference)
    const duplicateIds = references.map(() => `region-${crypto.randomUUID()}`)
    const duplicateReferences = references.map((reference, index) => {
      const regionId = duplicateIds[index]
      if (regionId === undefined) {
        throw new RangeError('Duplicate ID was not created.')
      }
      return { trackId: reference.trackId, regionId }
    })
    editorStore.restore({ ...before, selectedRegions: duplicateReferences })
    projectStore.update(
      (current) =>
        duplicateRegionSelection(current, references, duplicateIds).project,
      { before, after: editorStore.getSnapshot() },
    )
  }

  function deleteSelection() {
    if (selected.length === 0) {
      return
    }

    const before = editorStore.getSnapshot()
    const references = selected.map((item) => item.reference)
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
    projectStore.update(
      (current) => deleteRegionSelection(current, references),
      { before, after: editorStore.getSnapshot() },
    )
  }

  const color = track
    ? colorForTrack(track.program, track.percussion, track.colorPreference)
    : undefined
  return (
    <aside
      id="workspace-track-inspector"
      className="track-inspector"
      data-workspace-panel="track-inspector"
      aria-label="Track inspector"
    >
      <header className="panel-header">
        <h2>Inspector</h2>
        <div className="panel-header-actions">
          {!creatingTrack && context === 'track' && track && (
            <Tooltip label="Track actions">
              <details className="inspector-actions">
                <summary aria-label="Track actions">•••</summary>
                <div className="inspector-action-menu">
                  <button
                    type="button"
                    className="danger-button"
                    onClick={deleteTrack}
                  >
                    Delete track…
                  </button>
                </div>
              </details>
            </Tooltip>
          )}
          {!creatingTrack && (
            <button
              type="button"
              className="panel-action"
              onClick={onCreateTrack}
            >
              + Track
            </button>
          )}
          <Tooltip label="Hide inspector">
            <button
              type="button"
              className="panel-close"
              aria-label="Hide inspector"
              onClick={onHide}
            >
              ×
            </button>
          </Tooltip>
        </div>
      </header>

      {!creatingTrack && (
        <div
          className="inspector-context-tabs"
          role="group"
          aria-label="Inspector context"
        >
          <button
            type="button"
            aria-pressed={context === 'track'}
            onClick={() => onContextChange('track')}
          >
            Track
          </button>
          <button
            type="button"
            aria-pressed={context === 'region'}
            onClick={() => onContextChange('region')}
          >
            Region{selected.length > 1 ? ` · ${selected.length}` : ''}
          </button>
        </div>
      )}

      {creatingTrack ? (
        <form className="inspector-content" onSubmit={createTrack}>
          <p className="inspector-kicker">New MIDI track</p>
          <TrackFields
            name={name}
            setName={setNameDraft}
            familyIndex={familyIndex}
            setFamily={chooseFamily}
            program={program}
            chooseProgram={chooseProgram}
            percussion={percussion}
            colorMode={colorMode}
            paletteId={paletteId}
            chooseColor={chooseColor}
          />
          <div className="inspector-form-actions">
            <button type="submit" className="primary-action">
              Create track
            </button>
            <button type="button" onClick={onCancelCreate}>
              Cancel
            </button>
          </div>
        </form>
      ) : context === 'region' ? (
        <div className="inspector-content region-inspector-content">
          {selected.length === 1 && singleRegion ? (
            <>
              <p className="inspector-kicker">Selected region</p>
              <label className="inspector-field">
                <span>Name</span>
                <input
                  value={regionName}
                  onChange={(event) =>
                    setRegionNameDraft({
                      token: regionToken,
                      name: event.currentTarget.value,
                    })
                  }
                  onBlur={commitRegionName}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      event.currentTarget.blur()
                    }
                  }}
                  aria-label="Region name"
                />
              </label>
              <dl className="track-facts">
                <div>
                  <dt>Start</dt>
                  <dd>
                    {describeMusicalPosition(
                      project,
                      singleRegion.region.startTick,
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Duration</dt>
                  <dd>
                    {describeMusicalDuration(
                      project,
                      singleRegion.region.durationTicks,
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Track</dt>
                  <dd>{singleRegion.track.name}</dd>
                </div>
                <div>
                  <dt>Notes</dt>
                  <dd>{singleRegion.region.notes.length}</dd>
                </div>
              </dl>
            </>
          ) : selected.length > 1 ? (
            <>
              <p className="inspector-kicker">Region selection</p>
              <div className="region-selection-summary">
                <strong>{selected.length} regions selected</strong>
                <span>
                  {new Set(selected.map((item) => item.track.id)).size} tracks ·{' '}
                  {selected.reduce(
                    (total, item) => total + item.region.notes.length,
                    0,
                  )}{' '}
                  notes
                </span>
              </div>
              <ul className="region-selection-list">
                {selected.map(({ reference, track: parentTrack, region }) => (
                  <li key={`${reference.trackId}:${reference.regionId}`}>
                    <span>{region.name}</span>
                    <small>{parentTrack.name}</small>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="inspector-empty">
              <p className="inspector-kicker">No region selected</p>
              <p>Select one or more regions in the arrangement.</p>
            </div>
          )}
          {selected.length > 0 && (
            <div
              className="region-inspector-actions"
              role="group"
              aria-label="Selected region actions"
            >
              <Tooltip label="Duplicate selected regions (⌘/Ctrl+D)">
                <button type="button" onClick={duplicateSelection}>
                  Duplicate
                </button>
              </Tooltip>
              <Tooltip label="Delete selected regions">
                <button
                  type="button"
                  className="danger-button"
                  onClick={deleteSelection}
                >
                  Delete
                </button>
              </Tooltip>
            </div>
          )}
        </div>
      ) : track ? (
        <div className="inspector-content">
          <p className="inspector-kicker">Active track</p>
          <label className="inspector-field">
            <span>Name</span>
            <input
              value={name}
              onChange={(event) => setNameDraft(event.currentTarget.value)}
              onBlur={commitName}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  event.currentTarget.blur()
                }
              }}
              aria-label="Track name"
            />
          </label>
          <TrackFields
            name={name}
            setName={setNameDraft}
            familyIndex={familyIndex}
            setFamily={chooseFamily}
            program={program}
            chooseProgram={chooseProgram}
            percussion={percussion}
            colorMode={colorMode}
            paletteId={paletteId}
            chooseColor={chooseColor}
            hideName
          />
          {engine && <TrackMix engine={engine} id={track.id} />}
          <dl className="track-facts">
            <div>
              <dt>Regions</dt>
              <dd>{track.regions.length}</dd>
            </div>
            <div>
              <dt>Instrument</dt>
              <dd>
                {percussion
                  ? 'Percussion'
                  : (instrumentForProgram(track.program ?? -1)?.name ??
                    'Unassigned')}
              </dd>
            </div>
            {!percussion && track.program !== undefined && (
              <div>
                <dt>GM program (1–128)</dt>
                <dd>{track.program + 1}</dd>
              </div>
            )}
            <div>
              <dt>Colour</dt>
              <dd>
                <span
                  className="track-color-dot"
                  style={{ background: color?.value }}
                />
                {color?.name}
              </dd>
            </div>
          </dl>
        </div>
      ) : (
        <div className="inspector-empty">
          <p className="inspector-kicker">No active track</p>
          <p>Select a track header to inspect its settings.</p>
          <button
            type="button"
            className="primary-action"
            onClick={onCreateTrack}
          >
            Create track
          </button>
        </div>
      )}
    </aside>
  )
}

function TrackFields({
  name,
  setName,
  familyIndex,
  setFamily,
  program,
  chooseProgram,
  percussion,
  colorMode,
  paletteId,
  chooseColor,
  hideName = false,
}: {
  name: string
  setName(value: string): void
  familyIndex: number
  setFamily(value: number): void
  program: number
  chooseProgram(value: number): void
  percussion: boolean
  colorMode: 'auto' | 'manual'
  paletteId: string
  chooseColor(mode: 'auto' | 'manual', paletteId?: string): void
  hideName?: boolean
}) {
  return (
    <div className="inspector-fields">
      {!hideName && (
        <label className="inspector-field">
          <span>Track name</span>
          <input
            value={name}
            onChange={(event) => setName(event.currentTarget.value)}
            placeholder={
              percussion ? 'Percussion' : instrumentForProgram(program)?.name
            }
          />
        </label>
      )}
      <label className="inspector-field">
        <span>Instrument family</span>
        <select
          value={familyIndex}
          onChange={(event) => setFamily(Number(event.currentTarget.value))}
        >
          {GM_INSTRUMENTS.map((family, index) => (
            <option key={family.id} value={index}>
              {family.name}
            </option>
          ))}
          <option value={GM_INSTRUMENTS.length}>Percussion</option>
        </select>
      </label>
      <label className="inspector-field">
        <span>Instrument</span>
        <select
          disabled={percussion}
          value={program}
          onChange={(event) => chooseProgram(Number(event.currentTarget.value))}
        >
          {percussion && (
            <option value={program}>Percussion (no melodic program)</option>
          )}
          {program < 0 && !percussion && <option value={-1}>Unassigned</option>}
          {GM_INSTRUMENTS[familyIndex]?.instruments.map((instrument) => (
            <option key={instrument.program} value={instrument.program}>
              {instrument.name}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="inspector-colours">
        <legend>Track colour</legend>
        <Tooltip label="Use the instrument family's automatic colour">
          <button
            type="button"
            className={`color-swatch auto-swatch${colorMode === 'auto' ? ' chosen' : ''}`}
            aria-label="Automatic family colour"
            aria-pressed={colorMode === 'auto'}
            onClick={() => chooseColor('auto')}
          >
            A
          </button>
        </Tooltip>
        {TRACK_PALETTE.map((swatch) => (
          <Tooltip label={swatch.name} key={swatch.id}>
            <button
              type="button"
              className={`color-swatch${colorMode === 'manual' && paletteId === swatch.id ? ' chosen' : ''}`}
              style={{ background: swatch.value }}
              aria-label={`${swatch.name} track colour`}
              aria-pressed={colorMode === 'manual' && paletteId === swatch.id}
              onClick={() => chooseColor('manual', swatch.id)}
            />
          </Tooltip>
        ))}
      </fieldset>
    </div>
  )
}
