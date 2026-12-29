import type { Project } from '@ian/music-core'

export type ProjectOperation = (project: Project) => Project
export type ProjectStoreListener = () => void
export type ProjectStoreErrorHandler = (error: unknown) => void

export interface ProjectStore {
  getSnapshot(): Project
  subscribe(listener: ProjectStoreListener): () => void
  update(operation: ProjectOperation): Project
}

/** Create a synchronous store around an immutable project snapshot. */
export function createProjectStore(
  initialProject: Project,
  onListenerError: ProjectStoreErrorHandler = console.error,
): ProjectStore {
  let snapshot = initialProject
  const listeners = new Set<ProjectStoreListener>()
  let isUpdating = false

  return {
    getSnapshot() {
      return snapshot
    },

    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    update(operation) {
      if (isUpdating) {
        throw new Error('Reentrant project updates are not allowed')
      }

      isUpdating = true

      try {
        const nextProject = operation(snapshot)
        if (nextProject === snapshot) {
          return snapshot
        }

        snapshot = nextProject
        for (const listener of [...listeners]) {
          try {
            listener()
          } catch (error) {
            try {
              onListenerError(error)
            } catch (reportingError) {
              console.error(
                'Project store error reporting failed',
                reportingError,
              )
            }
          }
        }

        return snapshot
      } finally {
        isUpdating = false
      }
    },
  }
}
