import { describe, expect, it, vi } from 'vitest'
import { addTrack, createProject, renameTrack } from '@ian/music-core'
import { createProjectStore } from './projectStore'
import type { MidiTrack } from '@ian/music-core'
import type { ProjectStoreErrorHandler } from './projectStore'

const track: MidiTrack = { id: 'track-1', name: 'Keys', regions: [] }

function createStore(onListenerError?: ProjectStoreErrorHandler) {
  const initialProject = addTrack(
    createProject({ id: 'project-1', name: 'Session' }),
    track,
  )
  return {
    initialProject,
    store: createProjectStore(initialProject, onListenerError),
  }
}

describe('createProjectStore', () => {
  it('returns the same initial snapshot reference until an update', () => {
    const { initialProject, store } = createStore()

    expect(store.getSnapshot()).toBe(initialProject)
    expect(store.getSnapshot()).toBe(store.getSnapshot())
  })

  it('applies music-core operations and publishes the new snapshot', () => {
    const { store } = createStore()
    const observedSnapshots: ReturnType<typeof store.getSnapshot>[] = []
    const listener = vi.fn(() => observedSnapshots.push(store.getSnapshot()))
    store.subscribe(listener)

    const nextProject = store.update((project) =>
      renameTrack(project, track.id, 'Synth'),
    )

    expect(nextProject.tracks[0].name).toBe('Synth')
    expect(store.getSnapshot()).toBe(nextProject)
    expect(listener).toHaveBeenCalledOnce()
    expect(observedSnapshots).toEqual([nextProject])
  })

  it('does not notify subscribers when an operation returns the same reference', () => {
    const { initialProject, store } = createStore()
    const listener = vi.fn()
    store.subscribe(listener)

    const result = store.update((project) =>
      renameTrack(project, track.id, track.name),
    )

    expect(result).toBe(initialProject)
    expect(store.getSnapshot()).toBe(initialProject)
    expect(listener).not.toHaveBeenCalled()
  })

  it('notifies subscribers when the returned project has a new reference', () => {
    const { store } = createStore()
    const previousProject = store.getSnapshot()
    const listener = vi.fn()
    store.subscribe(listener)

    const result = store.update((project) => ({ ...project }))

    expect(result).not.toBe(previousProject)
    expect(listener).toHaveBeenCalledOnce()
    expect(store.getSnapshot()).toBe(result)
  })

  it('supports unsubscribing without affecting other listeners', () => {
    const { store } = createStore()
    const removedListener = vi.fn()
    const activeListener = vi.fn()
    const unsubscribe = store.subscribe(removedListener)
    store.subscribe(activeListener)
    unsubscribe()
    unsubscribe()

    store.update((project) => renameTrack(project, track.id, 'Lead'))

    expect(removedListener).not.toHaveBeenCalled()
    expect(activeListener).toHaveBeenCalledOnce()
  })

  it('leaves the snapshot unchanged and sends no notification when an editing operation fails', () => {
    const { initialProject, store } = createStore()
    const listener = vi.fn()
    store.subscribe(listener)

    expect(() =>
      store.update((project) => renameTrack(project, 'missing', 'Lead')),
    ).toThrow(RangeError)

    expect(store.getSnapshot()).toBe(initialProject)
    expect(listener).not.toHaveBeenCalled()
  })

  it('leaves the snapshot unchanged when an operation throws before returning', () => {
    const { initialProject, store } = createStore()
    const listener = vi.fn()
    store.subscribe(listener)

    expect(() =>
      store.update(() => {
        throw new Error('operation failed')
      }),
    ).toThrow('operation failed')

    expect(store.getSnapshot()).toBe(initialProject)
    expect(listener).not.toHaveBeenCalled()
  })

  it('continues notifying subscribers when a listener throws', () => {
    const onListenerError = vi.fn()
    const { store } = createStore(onListenerError)
    const error = new Error('listener failed')
    const failingListener = vi.fn(() => {
      throw error
    })
    const activeListener = vi.fn()

    store.subscribe(failingListener)
    store.subscribe(activeListener)

    const result = store.update((project) =>
      renameTrack(project, track.id, 'Lead'),
    )

    expect(failingListener).toHaveBeenCalledOnce()
    expect(activeListener).toHaveBeenCalledOnce()
    expect(onListenerError).toHaveBeenCalledExactlyOnceWith(error)
    expect(store.getSnapshot()).toBe(result)
    expect(result.tracks[0].name).toBe('Lead')
  })

  it('continues notifying subscribers when error reporting throws', () => {
    const reportingError = new Error('reporting failed')
    const onListenerError = vi.fn(() => {
      throw reportingError
    })
    const { store } = createStore(onListenerError)
    const activeListener = vi.fn()
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    store.subscribe(() => {
      throw new Error('listener failed')
    })
    store.subscribe(activeListener)

    try {
      const result = store.update((project) =>
        renameTrack(project, track.id, 'Lead'),
      )

      expect(activeListener).toHaveBeenCalledOnce()
      expect(store.getSnapshot()).toBe(result)
      expect(consoleSpy).toHaveBeenCalledWith(
        'Project store error reporting failed',
        reportingError,
      )
    } finally {
      consoleSpy.mockRestore()
    }
  })

  it('rejects reentrant updates during operation execution', () => {
    const { initialProject, store } = createStore()
    const listener = vi.fn()
    store.subscribe(listener)

    expect(() =>
      store.update(() =>
        store.update((project) => renameTrack(project, track.id, 'Bass')),
      ),
    ).toThrow('Reentrant project updates are not allowed')

    expect(store.getSnapshot()).toBe(initialProject)
    expect(listener).not.toHaveBeenCalled()
  })

  it('rejects reentrant updates during subscriber notification', () => {
    const onListenerError = vi.fn()
    const { store } = createStore(onListenerError)
    const activeListener = vi.fn()

    store.subscribe(() => {
      store.update((project) => renameTrack(project, track.id, 'Bass'))
    })
    store.subscribe(activeListener)

    const result = store.update((project) =>
      renameTrack(project, track.id, 'Synth'),
    )

    expect(result.tracks[0].name).toBe('Synth')
    expect(store.getSnapshot()).toBe(result)
    expect(activeListener).toHaveBeenCalledOnce()
    expect(onListenerError).toHaveBeenCalledExactlyOnceWith(
      new Error('Reentrant project updates are not allowed'),
    )
  })

  it('allows subsequent updates after failed and no-op operations', () => {
    const { initialProject, store } = createStore()

    expect(() =>
      store.update(() => {
        throw new Error('operation failed')
      }),
    ).toThrow('operation failed')

    expect(store.update((project) => project)).toBe(initialProject)

    const result = store.update((project) =>
      renameTrack(project, track.id, 'Lead'),
    )

    expect(result.tracks[0].name).toBe('Lead')
    expect(store.getSnapshot()).toBe(result)
  })
})
