import type { Project } from '@ian/music-core'
import type { EditorSnapshot } from './editorStore'

export type ProjectOperation = (project: Project) => Project
export interface ProjectTransactionSelection {
  readonly before: EditorSnapshot
  readonly after: EditorSnapshot
}
export type ProjectStoreListener = () => void
export type ProjectStoreErrorHandler = (error: unknown) => void

export interface ProjectStore {
  getSnapshot(): Project
  subscribe(listener: ProjectStoreListener): () => void
  update(
    operation: ProjectOperation,
    selection?: ProjectTransactionSelection,
  ): Project
  bindSelection(
    getSnapshot: () => EditorSnapshot,
    restore: (snapshot: EditorSnapshot) => void,
  ): () => void
  undo(): Project
  redo(): Project
  canUndo(): boolean
  canRedo(): boolean
}

/** Create a synchronous store around an immutable project snapshot. */
export function createProjectStore(
  initialProject: Project,
  onListenerError: ProjectStoreErrorHandler = console.error,
): ProjectStore {
  let snapshot = initialProject
  interface HistoryEntry {
    readonly beforeProject: Project
    readonly afterProject: Project
    readonly selection?: ProjectTransactionSelection
  }
  const past: HistoryEntry[] = []
  const future: HistoryEntry[] = []
  const listeners = new Set<ProjectStoreListener>()
  let isUpdating = false
  let getSelection: (() => EditorSnapshot) | undefined
  let restoreSelection: ((selection: EditorSnapshot) => void) | undefined

  function notifyListeners(): void {
    for (const listener of [...listeners]) {
      try {
        listener()
      } catch (error) {
        try {
          onListenerError(error)
        } catch (reportingError) {
          console.error('Project store error reporting failed', reportingError)
        }
      }
    }
  }

  function executeMutation(mutation: () => Project): Project {
    if (isUpdating) {
      throw new Error('Reentrant project updates are not allowed')
    }

    isUpdating = true

    try {
      return mutation()
    } finally {
      isUpdating = false
    }
  }

  return {
    getSnapshot() {
      return snapshot
    },

    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    bindSelection(getSnapshot, restore) {
      getSelection = getSnapshot
      restoreSelection = restore
      return () => {
        if (getSelection === getSnapshot && restoreSelection === restore) {
          getSelection = undefined
          restoreSelection = undefined
        }
      }
    },

    update(operation, selection) {
      return executeMutation(() => {
        let nextProject: Project
        try {
          nextProject = operation(snapshot)
        } catch (error) {
          if (selection) restoreSelection?.(selection.before)
          throw error
        }

        if (nextProject === snapshot) {
          return snapshot
        }

        past.push({
          beforeProject: snapshot,
          afterProject: nextProject,
          selection:
            selection ??
            (getSelection
              ? { before: getSelection(), after: getSelection() }
              : undefined),
        })
        future.length = 0

        snapshot = nextProject
        notifyListeners()
        return snapshot
      })
    },

    undo() {
      return executeMutation(() => {
        const entry = past.pop()

        if (entry === undefined) {
          return snapshot
        }

        future.push(entry)
        snapshot = entry.beforeProject
        if (entry.selection) restoreSelection?.(entry.selection.before)

        notifyListeners()
        return snapshot
      })
    },

    redo() {
      return executeMutation(() => {
        const entry = future.pop()

        if (entry === undefined) {
          return snapshot
        }

        past.push(entry)
        snapshot = entry.afterProject
        if (entry.selection) restoreSelection?.(entry.selection.after)

        notifyListeners()
        return snapshot
      })
    },

    canUndo() {
      return past.length > 0
    },

    canRedo() {
      return future.length > 0
    },
  }
}
