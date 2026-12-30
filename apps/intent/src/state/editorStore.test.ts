import { describe, expect, it, vi } from 'vitest'
import { addRegion, removeRegion, removeTrack } from '@ian/music-core'
import { createDemoProject } from '../demoProject'
import { createProjectStore } from './projectStore'
import { coordinateEditorWithProject, createEditorStore } from './editorStore'

describe('createEditorStore', () => {
  it('starts with no active track or selected regions', () => {
    const store = createEditorStore()

    expect(store.getSnapshot()).toEqual({
      activeTrackId: null,
      selectedRegions: [],
    })
  })

  it('activates tracks without changing selection and replaces region selection', () => {
    const store = createEditorStore()
    store.selectRegion({ trackId: 'track-lead', regionId: 'region-theme' })
    const selectedSnapshot = store.getSnapshot()
    store.activateTrack('track-drums')

    expect(store.getSnapshot().activeTrackId).toBe('track-drums')
    expect(store.getSnapshot().selectedRegions).toBe(
      selectedSnapshot.selectedRegions,
    )
    store.selectRegion({ trackId: 'track-drums', regionId: 'region-groove-a' })
    expect(store.getSnapshot().selectedRegions).toEqual([
      { trackId: 'track-drums', regionId: 'region-groove-a' },
    ])
  })

  it('toggles regions across tracks and scopes identical region IDs by track', () => {
    const project = createDemoProject()
    const withSameId = addRegion(project, 'track-lead', {
      id: 'region-groove-a',
      name: 'Distinct region',
      startTick: 0,
      durationTicks: 100,
      notes: [],
    })
    const store = createEditorStore()
    store.toggleRegion({ trackId: 'track-drums', regionId: 'region-groove-a' })
    store.toggleRegion({ trackId: 'track-lead', regionId: 'region-groove-a' })
    store.toggleRegion({ trackId: 'track-lead', regionId: 'region-theme' })

    expect(store.getSnapshot().selectedRegions).toHaveLength(3)
    expect(withSameId.tracks[0]?.regions).toHaveLength(2)

    const snapshot = store.getSnapshot()
    store.toggleRegion({ trackId: 'track-lead', regionId: 'region-groove-a' })
    expect(store.getSnapshot().selectedRegions).toEqual([
      snapshot.selectedRegions[0],
      snapshot.selectedRegions[2],
    ])
  })

  it('prevents duplicate references and preserves identity for no-op operations', () => {
    const store = createEditorStore()
    const reference = { trackId: 'track-drums', regionId: 'region-groove-a' }
    store.toggleRegion(reference)
    const selected = store.getSnapshot()
    store.toggleRegion(reference)
    store.toggleRegion(reference)
    const reselected = store.getSnapshot()

    expect(reselected.selectedRegions).toHaveLength(1)
    expect(store.selectRegion(reference)).toBe(reselected)
    expect(store.activateTrack('track-drums')).toBe(reselected)
    expect(store.clearRegionSelection()).not.toBe(reselected)
    expect(store.clearRegionSelection()).toBe(store.getSnapshot())
    expect(selected).not.toBe(reselected)
  })

  it('notifies once per changed snapshot and supports subscription cleanup', () => {
    const store = createEditorStore()
    const listener = vi.fn()
    const unsubscribe = store.subscribe(listener)
    store.activateTrack('track-drums')
    store.activateTrack('track-drums')
    unsubscribe()
    store.activateTrack('track-lead')

    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('reconciles removed regions and tracks, while preserving valid IDs across immutable updates', () => {
    const project = createDemoProject()
    const projectStore = createProjectStore(project)
    const editorStore = createEditorStore()
    const cleanup = coordinateEditorWithProject(projectStore, editorStore)
    editorStore.selectRegion({
      trackId: 'track-lead',
      regionId: 'region-theme',
    })
    projectStore.update((current) => ({
      ...current,
      tracks: current.tracks.map((track) => ({
        ...track,
        regions: track.regions.map((region) => ({ ...region })),
      })),
    }))

    expect(editorStore.getSnapshot().selectedRegions).toEqual([
      { trackId: 'track-lead', regionId: 'region-theme' },
    ])

    projectStore.update((current) =>
      removeRegion(current, 'track-lead', 'region-theme'),
    )
    expect(editorStore.getSnapshot().selectedRegions).toEqual([])
    expect(editorStore.getSnapshot().activeTrackId).toBe('track-lead')
    editorStore.selectRegion({
      trackId: 'track-lead',
      regionId: 'region-answer',
    })
    projectStore.update((current) => removeTrack(current, 'track-lead'))

    expect(editorStore.getSnapshot()).toEqual({
      activeTrackId: null,
      selectedRegions: [],
    })
    cleanup()
    projectStore.undo()
    expect(editorStore.getSnapshot()).toEqual({
      activeTrackId: null,
      selectedRegions: [],
    })
  })

  it('reconciles selection through project undo and redo without adding editor history', () => {
    const project = createDemoProject()
    const projectStore = createProjectStore(project)
    const editorStore = createEditorStore()
    const cleanup = coordinateEditorWithProject(projectStore, editorStore)
    editorStore.selectRegion({
      trackId: 'track-lead',
      regionId: 'region-theme',
    })
    projectStore.update((current) =>
      removeRegion(current, 'track-lead', 'region-theme'),
    )
    expect(editorStore.getSnapshot().selectedRegions).toEqual([])
    projectStore.undo()
    expect(editorStore.getSnapshot().selectedRegions).toEqual([])
    projectStore.redo()
    expect(editorStore.getSnapshot().selectedRegions).toEqual([])
    expect(projectStore.canUndo()).toBe(true)
    expect(projectStore.canRedo()).toBe(false)
    cleanup()
  })

  it('keeps independent editor store instances isolated', () => {
    const first = createEditorStore()
    const second = createEditorStore()
    first.activateTrack('track-lead')

    expect(second.getSnapshot()).toEqual({
      activeTrackId: null,
      selectedRegions: [],
    })
  })

  it('keeps selection-only changes out of musical project history', () => {
    const projectStore = createProjectStore(createDemoProject())
    const editorStore = createEditorStore()
    editorStore.activateTrack('track-lead')
    editorStore.selectRegion({
      trackId: 'track-lead',
      regionId: 'region-theme',
    })
    editorStore.toggleRegion({
      trackId: 'track-lead',
      regionId: 'region-answer',
    })
    editorStore.clearRegionSelection()

    expect(projectStore.canUndo()).toBe(false)
    expect(projectStore.canRedo()).toBe(false)
  })
})
