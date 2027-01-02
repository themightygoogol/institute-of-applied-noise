import { PlaybackContext } from './audio/playbackContext'
import { TransportBar } from './audio/TransportBar'
import { useContext, useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { PianoRoll } from './timeline/PianoRoll'
import type { RegionReference } from './state/editorStore'
import { useProject } from './state/useProject'
import { ArrangementWorkspace } from './timeline/ArrangementWorkspace'
import type { ProjectStore } from './state/projectStore'
import { useEditor } from './state/useEditor'
import { coordinateEditorWithProject } from './state/editorStore'
import type { EditorStore } from './state/editorStore'
import { TrackInspector } from './timeline/TrackInspector'
import { Tooltip } from './ui/Tooltip'
import type { InspectorContext } from './timeline/TrackInspector'
import {
  DEFAULT_WORKSPACE_CONFIG,
  MAX_INSPECTOR_WIDTH,
  MIN_INSPECTOR_WIDTH,
  clampInspectorWidth,
  loadBrowserWorkspaceConfig,
  saveBrowserWorkspaceConfig,
} from './state/workspaceConfig'
import type { WorkspaceConfig } from './state/workspaceConfig'

interface ResizeGesture {
  readonly pointerId: number
  readonly startX: number
  readonly startWidth: number
}

export default function App({
  store,
  editorStore,
}: {
  store: ProjectStore
  editorStore: EditorStore
}) {
  useEffect(() => {
    const stopCoordination = coordinateEditorWithProject(store, editorStore)
    const unbindSelection = store.bindSelection(
      editorStore.getSnapshot,
      editorStore.restore,
    )
    return () => {
      stopCoordination()
      unbindSelection()
    }
  }, [store, editorStore])
  const engine = useContext(PlaybackContext)
  const [workspace, setWorkspace] = useState<WorkspaceConfig>(
    loadBrowserWorkspaceConfig,
  )
  const [creatingTrack, setCreatingTrack] = useState(false)
  const [manualInspectorContext, setManualInspectorContext] = useState<
    { readonly key: string; readonly context: InspectorContext } | undefined
  >()
  const [resizeGesture, setResizeGesture] = useState<ResizeGesture>()
  const inspectorVisible = workspace.visiblePanels.includes('track-inspector')

  useEffect(() => saveBrowserWorkspaceConfig(workspace), [workspace])

  useEffect(() => {
    if (!resizeGesture) {
      return
    }

    const activeResize = resizeGesture
    function move(event: PointerEvent) {
      if (event.pointerId !== activeResize.pointerId) {
        return
      }

      const direction = workspace.inspectorDock === 'left' ? 1 : -1
      setWorkspace((current) => ({
        ...current,
        inspectorWidth: clampInspectorWidth(
          activeResize.startWidth +
            (event.clientX - activeResize.startX) * direction,
        ),
      }))
    }
    function finish(event: PointerEvent) {
      if (event.pointerId === activeResize.pointerId) {
        if (event.type === 'pointercancel') {
          setWorkspace((current) => ({
            ...current,
            inspectorWidth: activeResize.startWidth,
          }))
        }
        setResizeGesture(undefined)
      }
    }
    function cancel(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setWorkspace((current) => ({
          ...current,
          inspectorWidth: activeResize.startWidth,
        }))
        setResizeGesture(undefined)
      }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
    window.addEventListener('keydown', cancel)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
      window.removeEventListener('keydown', cancel)
    }
  }, [resizeGesture, workspace.inspectorDock])

  const { project, canUndo, canRedo, undo, redo } = useProject(store)
  const [open, setOpen] = useState<RegionReference>()
  const track = project.tracks.find(
    (candidate) => candidate.id === open?.trackId,
  )
  const region = track?.regions.find((r) => r.id === open?.regionId)
  const editor = useEditor(editorStore)
  const inspectorContextKey = `${editor.activeTrackId ?? ''}|${editor.selectedRegions
    .map((reference) => `${reference.trackId}:${reference.regionId}`)
    .join('|')}`
  const inspectorContext =
    manualInspectorContext?.key === inspectorContextKey
      ? manualInspectorContext.context
      : editor.selectedRegions.length
        ? 'region'
        : 'track'

  function setInspectorVisible(visible: boolean) {
    if (!visible) {
      setCreatingTrack(false)
    }
    setWorkspace((current) => ({
      ...current,
      visiblePanels: visible
        ? current.visiblePanels.includes('track-inspector')
          ? current.visiblePanels
          : [...current.visiblePanels, 'track-inspector']
        : current.visiblePanels.filter((panel) => panel !== 'track-inspector'),
    }))
  }

  function startTrackCreation() {
    setInspectorVisible(true)
    setCreatingTrack(true)
  }

  function changeDock(inspectorDock: WorkspaceConfig['inspectorDock']) {
    setWorkspace((current) => ({ ...current, inspectorDock }))
  }

  return (
    <main className="intent-shell">
      <header className="app-header">
        <div className="app-identity">
          <span className="intent-mark">INTENT.01</span>
          <span className="app-project-name">{project.name}</span>
        </div>
        <div className="app-header-actions">
          <div className="intent-history" aria-label="Project history">
            <Tooltip label="Undo (⌘/Ctrl+Z)">
              <button type="button" disabled={!canUndo} onClick={undo}>
                Undo
              </button>
            </Tooltip>
            <Tooltip label="Redo (⌘/Ctrl+Shift+Z)">
              <button type="button" disabled={!canRedo} onClick={redo}>
                Redo
              </button>
            </Tooltip>
          </div>
          <details className="workspace-menu">
            <summary>Workspace</summary>
            <div className="workspace-menu-panel">
              <button
                type="button"
                onClick={() => setInspectorVisible(!inspectorVisible)}
              >
                {inspectorVisible ? 'Hide inspector' : 'Show inspector'}
              </button>
              <span>Inspector position</span>
              <div className="dock-options">
                <button
                  type="button"
                  aria-pressed={workspace.inspectorDock === 'left'}
                  onClick={() => changeDock('left')}
                >
                  Left
                </button>
                <button
                  type="button"
                  aria-pressed={workspace.inspectorDock === 'right'}
                  onClick={() => changeDock('right')}
                >
                  Right
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOpen(undefined)
                  setWorkspace(DEFAULT_WORKSPACE_CONFIG)
                  setCreatingTrack(false)
                }}
              >
                Restore default workspace
              </button>
            </div>
          </details>
        </div>
      </header>
      {engine && <TransportBar engine={engine} project={project} />}
      <div
        className={`workspace-layout dock-${workspace.inspectorDock}${inspectorVisible ? '' : ' inspector-hidden'}`}
        style={
          {
            '--inspector-width': `${workspace.inspectorWidth}px`,
          } as CSSProperties
        }
      >
        {inspectorVisible && (
          <>
            <TrackInspector
              key={
                creatingTrack
                  ? 'creating-track'
                  : (editor.activeTrackId ?? 'no-active-track')
              }
              project={project}
              activeTrackId={editor.activeTrackId}
              selectedRegions={editor.selectedRegions}
              context={inspectorContext}
              onContextChange={(context) =>
                setManualInspectorContext({
                  key: inspectorContextKey,
                  context,
                })
              }
              projectStore={store}
              editorStore={editorStore}
              creatingTrack={creatingTrack}
              onCreateTrack={startTrackCreation}
              onCancelCreate={() => setCreatingTrack(false)}
              onHide={() => setInspectorVisible(false)}
            />
            <div
              className={`workspace-divider${resizeGesture ? ' is-resizing' : ''}`}
              role="separator"
              aria-label="Resize track inspector"
              aria-controls="workspace-track-inspector"
              aria-orientation="vertical"
              aria-valuemin={MIN_INSPECTOR_WIDTH}
              aria-valuemax={MAX_INSPECTOR_WIDTH}
              aria-valuenow={workspace.inspectorWidth}
              tabIndex={0}
              onPointerDown={(event) => {
                if (event.button !== 0) {
                  return
                }

                event.currentTarget.setPointerCapture(event.pointerId)
                setResizeGesture({
                  pointerId: event.pointerId,
                  startX: event.clientX,
                  startWidth: workspace.inspectorWidth,
                })
              }}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')
                  return
                event.preventDefault()
                const direction = workspace.inspectorDock === 'left' ? 1 : -1
                const arrow = event.key === 'ArrowRight' ? 1 : -1
                setWorkspace((current) => ({
                  ...current,
                  inspectorWidth: clampInspectorWidth(
                    current.inspectorWidth + arrow * direction * 16,
                  ),
                }))
              }}
            />
          </>
        )}
        <div
          className="workspace-arrangement"
          data-workspace-panel="arrangement"
        >
          <ArrangementWorkspace
            onOpenRegion={setOpen}
            project={project}
            projectStore={store}
            editor={editor}
            editorStore={editorStore}
            onCreateTrack={startTrackCreation}
            showRegionActions={
              !inspectorVisible ||
              creatingTrack ||
              inspectorContext !== 'region'
            }
          />
        </div>
      </div>
      {track && region && (
        <PianoRoll
          key={JSON.stringify([track.id, region.id])}
          project={project}
          track={track}
          region={region}
          store={store}
          close={() => setOpen(undefined)}
        />
      )}
    </main>
  )
}
