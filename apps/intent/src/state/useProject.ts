import { useSyncExternalStore } from 'react'
import type { Project } from '@ian/music-core'
import type { ProjectStore } from './projectStore'

export interface ProjectState {
  project: Project
  canUndo: boolean
  canRedo: boolean
  undo(): Project
  redo(): Project
}

export function useProject(store: ProjectStore): ProjectState {
  const project = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  )
  const canUndo = useSyncExternalStore(
    store.subscribe,
    store.canUndo,
    store.canUndo,
  )
  const canRedo = useSyncExternalStore(
    store.subscribe,
    store.canRedo,
    store.canRedo,
  )

  return { project, canUndo, canRedo, undo: store.undo, redo: store.redo }
}
