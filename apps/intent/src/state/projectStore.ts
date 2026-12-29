import type { Project } from '@ian/music-core'

export type ProjectOperation = (project: Project) => Project
export type ProjectStoreListener = () => void
export type ProjectStoreErrorHandler = (error: unknown) => void

export interface ProjectStore {
  getSnapshot(): Project
  subscribe(listener: ProjectStoreListener): () => void
  update(operation: ProjectOperation): Project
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
  const past: Project[] = []
  const future: Project[] = []
  const listeners = new Set<ProjectStoreListener>()
  let isUpdating = false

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

    update(operation) {
      return executeMutation(() => {
        const nextProject = operation(snapshot)

        if (nextProject === snapshot) {
          return snapshot
        }

        past.push(snapshot)
        future.length = 0

        snapshot = nextProject
        notifyListeners()
        return snapshot
      })
    },

    undo() {
      return executeMutation(() => {
        const previousProject = past.pop()

        if (previousProject === undefined) {
          return snapshot
        }

        future.push(snapshot)
        snapshot = previousProject

        notifyListeners()
        return snapshot
      })
    },

    redo() {
      return executeMutation(() => {
        const nextProject = future.pop()

        if (nextProject === undefined) {
          return snapshot
        }

        past.push(snapshot)
        snapshot = nextProject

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
