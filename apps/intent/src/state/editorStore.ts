import type { Project } from '@ian/music-core'

export interface RegionReference {
  readonly trackId: string
  readonly regionId: string
}

export interface EditorSnapshot {
  readonly activeTrackId: string | null
  readonly selectedRegions: readonly RegionReference[]
}

export type EditorStoreListener = () => void
export type EditorStoreErrorHandler = (error: unknown) => void

export interface EditorStore {
  getSnapshot(): EditorSnapshot
  subscribe(listener: EditorStoreListener): () => void
  activateTrack(trackId: string | null): EditorSnapshot
  selectRegion(region: RegionReference): EditorSnapshot
  toggleRegion(region: RegionReference): EditorSnapshot
  clearRegionSelection(): EditorSnapshot
  reconcile(project: Project): EditorSnapshot
  restore(snapshot: EditorSnapshot): EditorSnapshot
}

function sameRegion(left: RegionReference, right: RegionReference): boolean {
  return left.trackId === right.trackId && left.regionId === right.regionId
}

/** Create isolated, framework-independent editor selection state. */
export function createEditorStore(
  onListenerError: EditorStoreErrorHandler = console.error,
): EditorStore {
  let snapshot: EditorSnapshot = {
    activeTrackId: null,
    selectedRegions: [],
  }
  const listeners = new Set<EditorStoreListener>()

  function publish(nextSnapshot: EditorSnapshot): EditorSnapshot {
    if (
      nextSnapshot.activeTrackId === snapshot.activeTrackId &&
      nextSnapshot.selectedRegions === snapshot.selectedRegions
    ) {
      return snapshot
    }

    snapshot = nextSnapshot
    for (const listener of [...listeners]) {
      try {
        listener()
      } catch (error) {
        try {
          onListenerError(error)
        } catch (reportingError) {
          console.error('Editor store error reporting failed', reportingError)
        }
      }
    }
    return snapshot
  }

  return {
    getSnapshot: () => snapshot,

    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    activateTrack(trackId) {
      return publish({ ...snapshot, activeTrackId: trackId })
    },

    selectRegion(region) {
      const selectedRegions = snapshot.selectedRegions
      return publish({
        activeTrackId: region.trackId,
        selectedRegions:
          selectedRegions.length === 1 &&
          sameRegion(selectedRegions[0]!, region)
            ? selectedRegions
            : [region],
      })
    },

    toggleRegion(region) {
      const selectedRegions = snapshot.selectedRegions
      const existingIndex = selectedRegions.findIndex((selected) =>
        sameRegion(selected, region),
      )
      const nextRegions =
        existingIndex === -1
          ? [...selectedRegions, region]
          : selectedRegions.filter((_, index) => index !== existingIndex)

      return publish({
        activeTrackId: region.trackId,
        selectedRegions: nextRegions,
      })
    },

    clearRegionSelection() {
      if (snapshot.selectedRegions.length === 0) {
        return snapshot
      }

      return publish({ ...snapshot, selectedRegions: [] })
    },

    restore(nextSnapshot) {
      if (
        nextSnapshot.activeTrackId === snapshot.activeTrackId &&
        nextSnapshot.selectedRegions.length ===
          snapshot.selectedRegions.length &&
        nextSnapshot.selectedRegions.every((region, index) =>
          sameRegion(region, snapshot.selectedRegions[index]!),
        )
      ) {
        return snapshot
      }
      return publish({
        activeTrackId: nextSnapshot.activeTrackId,
        selectedRegions: [...nextSnapshot.selectedRegions],
      })
    },

    reconcile(project) {
      const tracks = new Map(project.tracks.map((track) => [track.id, track]))
      const activeTrackId =
        snapshot.activeTrackId !== null && tracks.has(snapshot.activeTrackId)
          ? snapshot.activeTrackId
          : null
      const selectedRegions = snapshot.selectedRegions.filter((reference) =>
        tracks
          .get(reference.trackId)
          ?.regions.some((region) => region.id === reference.regionId),
      )
      const selectionUnchanged =
        selectedRegions.length === snapshot.selectedRegions.length

      return publish({
        activeTrackId,
        selectedRegions: selectionUnchanged
          ? snapshot.selectedRegions
          : selectedRegions,
      })
    },
  }
}

/** Coordinate project transitions with selection reconciliation for one app lifetime. */
export function coordinateEditorWithProject(
  projectStore: {
    getSnapshot(): Project
    subscribe(listener: () => void): () => void
  },
  editorStore: EditorStore,
): () => void {
  editorStore.reconcile(projectStore.getSnapshot())
  return projectStore.subscribe(() => {
    editorStore.reconcile(projectStore.getSnapshot())
  })
}
