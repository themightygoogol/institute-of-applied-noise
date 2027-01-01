import { describe, expect, it, vi } from 'vitest'
import { addTrack, createProject, renameTrack } from '@ian/music-core'
import { createProjectStore } from './projectStore'
import { createEditorStore } from './editorStore'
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

function createTwoEditHistory() {
  const { initialProject, store } = createStore()
  const firstEdit = store.update((project) =>
    renameTrack(project, track.id, 'Synth'),
  )
  const secondEdit = store.update((project) =>
    renameTrack(project, track.id, 'Bass'),
  )

  return { initialProject, firstEdit, secondEdit, store }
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

  it('starts with no undo or redo history', () => {
    const { store } = createStore()

    expect(store.canUndo()).toBe(false)
    expect(store.canRedo()).toBe(false)
  })

  it('records successful edits in undo history', () => {
    const { store } = createStore()
    store.update((project) => renameTrack(project, track.id, 'Synth'))

    expect(store.canUndo()).toBe(true)
    expect(store.canRedo()).toBe(false)
  })

  it('restores the previous snapshot when undoing', () => {
    const { initialProject, store } = createStore()
    store.update((project) => renameTrack(project, track.id, 'Synth'))
    const result = store.undo()

    expect(result).toBe(initialProject)
    expect(store.getSnapshot()).toBe(initialProject)
    expect(store.canUndo()).toBe(false)
    expect(store.canRedo()).toBe(true)
  })

  it('restores the undone snapshot when redoing', () => {
    const { store } = createStore()
    const editedProject = store.update((project) =>
      renameTrack(project, track.id, 'Synth'),
    )
    store.undo()
    const result = store.redo()

    expect(result).toBe(editedProject)
    expect(store.getSnapshot()).toBe(editedProject)
    expect(store.canUndo()).toBe(true)
    expect(store.canRedo()).toBe(false)
  })

  it('undoes and redoes multiple edits in LIFO order', () => {
    const { initialProject, firstEdit, secondEdit, store } =
      createTwoEditHistory()

    const afterFirstUndo = store.undo()
    const afterSecondUndo = store.undo()
    const afterFirstRedo = store.redo()
    const afterSecondRedo = store.redo()

    expect(afterFirstUndo).toBe(firstEdit)
    expect(afterSecondUndo).toBe(initialProject)
    expect(afterFirstRedo).toBe(firstEdit)
    expect(afterSecondRedo).toBe(secondEdit)
    expect(store.getSnapshot()).toBe(secondEdit)
    expect(store.canUndo()).toBe(true)
    expect(store.canRedo()).toBe(false)
  })

  it('returns the same snapshot without notifying when undo or redo is unavailable', () => {
    const { initialProject, store } = createStore()
    const listener = vi.fn()
    store.subscribe(listener)

    const undoResult = store.undo()
    const redoResult = store.redo()

    expect(undoResult).toBe(initialProject)
    expect(redoResult).toBe(initialProject)
    expect(store.getSnapshot()).toBe(initialProject)
    expect(listener).not.toHaveBeenCalled()
    expect(store.canUndo()).toBe(false)
    expect(store.canRedo()).toBe(false)
  })

  it('clears redo history after a new successful edit', () => {
    const { firstEdit, secondEdit, store } = createTwoEditHistory()
    store.undo()

    const replacementEdit = store.update((project) =>
      renameTrack(project, track.id, 'Lead'),
    )

    expect(store.getSnapshot()).toBe(replacementEdit)
    expect(replacementEdit).not.toBe(secondEdit)
    expect(store.canUndo()).toBe(true)
    expect(store.canRedo()).toBe(false)
    expect(store.redo()).toBe(replacementEdit)
    expect(store.undo()).toBe(firstEdit)
  })

  it('preserves both history stacks when an edit is a no-op', () => {
    const { firstEdit, secondEdit, store } = createTwoEditHistory()
    store.undo()

    const result = store.update((project) =>
      renameTrack(project, track.id, 'Synth'),
    )

    expect(result).toBe(firstEdit)
    expect(store.getSnapshot()).toBe(firstEdit)
    expect(store.canUndo()).toBe(true)
    expect(store.canRedo()).toBe(true)
    expect(store.redo()).toBe(secondEdit)
  })

  it('preserves both history stacks when an editing operation fails', () => {
    const { firstEdit, secondEdit, store } = createTwoEditHistory()
    store.undo()

    expect(() =>
      store.update((project) => renameTrack(project, 'missing', 'Lead')),
    ).toThrow(RangeError)

    expect(store.getSnapshot()).toBe(firstEdit)
    expect(store.canUndo()).toBe(true)
    expect(store.canRedo()).toBe(true)
    expect(store.redo()).toBe(secondEdit)
  })

  it('notifies exactly once for each successful undo and redo', () => {
    const { store } = createStore()
    store.update((project) => renameTrack(project, track.id, 'Synth'))
    const listener = vi.fn()
    store.subscribe(listener)

    store.undo()

    expect(listener).toHaveBeenCalledOnce()

    store.redo()

    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('publishes the snapshot and history availability before notifying subscribers', () => {
    const { initialProject, store } = createStore()
    const editedProject = store.update((project) =>
      renameTrack(project, track.id, 'Synth'),
    )
    const observations: Array<{
      snapshot: ReturnType<typeof store.getSnapshot>
      canUndo: boolean
      canRedo: boolean
    }> = []
    store.subscribe(() => {
      observations.push({
        snapshot: store.getSnapshot(),
        canUndo: store.canUndo(),
        canRedo: store.canRedo(),
      })
    })

    store.undo()
    store.redo()

    expect(observations).toEqual([
      { snapshot: initialProject, canUndo: false, canRedo: true },
      { snapshot: editedProject, canUndo: true, canRedo: false },
    ])
    expect(observations[0].snapshot).toBe(initialProject)
    expect(observations[1].snapshot).toBe(editedProject)
  })

  it('isolates subscriber errors during undo and redo', () => {
    const onListenerError = vi.fn()
    const { initialProject, store } = createStore(onListenerError)
    const editedProject = store.update((project) =>
      renameTrack(project, track.id, 'Synth'),
    )
    const listenerError = new Error('history listener failed')
    const failingListener = vi.fn(() => {
      throw listenerError
    })
    const activeSnapshots: ReturnType<typeof store.getSnapshot>[] = []
    const activeListener = vi.fn(() =>
      activeSnapshots.push(store.getSnapshot()),
    )
    store.subscribe(failingListener)
    store.subscribe(activeListener)

    const undoneProject = store.undo()
    const redoneProject = store.redo()

    expect(undoneProject).toBe(initialProject)
    expect(redoneProject).toBe(editedProject)
    expect(failingListener).toHaveBeenCalledTimes(2)
    expect(activeListener).toHaveBeenCalledTimes(2)
    expect(activeSnapshots[0]).toBe(initialProject)
    expect(activeSnapshots[1]).toBe(editedProject)
    expect(onListenerError).toHaveBeenNthCalledWith(1, listenerError)
    expect(onListenerError).toHaveBeenNthCalledWith(2, listenerError)
  })

  it('rejects reentrant undo and redo during operation execution and allows later history changes', () => {
    const { initialProject, store } = createStore()
    const editedProject = store.update((project) =>
      renameTrack(project, track.id, 'Synth'),
    )

    expect(() => store.update(() => store.undo())).toThrow(
      'Reentrant project updates are not allowed',
    )
    expect(store.getSnapshot()).toBe(editedProject)
    expect(store.canUndo()).toBe(true)
    expect(store.canRedo()).toBe(false)

    const undoneProject = store.undo()

    expect(undoneProject).toBe(initialProject)
    expect(() => store.update(() => store.redo())).toThrow(
      'Reentrant project updates are not allowed',
    )
    expect(store.getSnapshot()).toBe(initialProject)
    expect(store.canUndo()).toBe(false)
    expect(store.canRedo()).toBe(true)

    const redoneProject = store.redo()

    expect(redoneProject).toBe(editedProject)
    expect(store.canUndo()).toBe(true)
    expect(store.canRedo()).toBe(false)
  })

  it('rejects reentrant undo during notification and permits a later edit', () => {
    const onListenerError = vi.fn()
    const { store } = createStore(onListenerError)
    let attempted = false
    const unsubscribe = store.subscribe(() => {
      if (!attempted) {
        attempted = true
        store.undo()
      }
    })

    const editedProject = store.update((project) =>
      renameTrack(project, track.id, 'Synth'),
    )

    expect(store.getSnapshot()).toBe(editedProject)
    expect(store.canUndo()).toBe(true)
    expect(store.canRedo()).toBe(false)
    expect(onListenerError).toHaveBeenCalledExactlyOnceWith(
      new Error('Reentrant project updates are not allowed'),
    )

    unsubscribe()
    const laterEdit = store.update((project) =>
      renameTrack(project, track.id, 'Lead'),
    )

    expect(laterEdit.tracks[0].name).toBe('Lead')
    expect(store.getSnapshot()).toBe(laterEdit)
  })

  it('rejects reentrant redo during notification and permits a later redo', () => {
    const onListenerError = vi.fn()
    const { initialProject, store } = createStore(onListenerError)
    const editedProject = store.update((project) =>
      renameTrack(project, track.id, 'Synth'),
    )
    let attempted = false
    const unsubscribe = store.subscribe(() => {
      if (!attempted) {
        attempted = true
        store.redo()
      }
    })

    const undoneProject = store.undo()

    expect(undoneProject).toBe(initialProject)
    expect(store.canUndo()).toBe(false)
    expect(store.canRedo()).toBe(true)
    expect(onListenerError).toHaveBeenCalledExactlyOnceWith(
      new Error('Reentrant project updates are not allowed'),
    )

    unsubscribe()
    const redoneProject = store.redo()

    expect(redoneProject).toBe(editedProject)
    expect(store.getSnapshot()).toBe(editedProject)
  })

  it('restores transaction-associated selections through successive undo and redo', () => {
    const { initialProject, store } = createStore()
    const editor = createEditorStore()
    const initialSelection = editor.getSnapshot()
    const selectionA = {
      activeTrackId: 'track-1',
      selectedRegions: [{ trackId: 'track-1', regionId: 'region-1' }],
    }
    const selectionB = {
      activeTrackId: 'track-1',
      selectedRegions: [{ trackId: 'track-1', regionId: 'region-2' }],
    }
    store.bindSelection(editor.getSnapshot, editor.restore)
    const firstProject = store.update(
      (project) => renameTrack(project, track.id, 'First edit'),
      { before: initialSelection, after: selectionA },
    )
    editor.restore(selectionA)
    const secondProject = store.update(
      (project) => renameTrack(project, track.id, 'Second edit'),
      { before: selectionA, after: selectionB },
    )
    editor.restore(selectionB)
    editor.clearRegionSelection()

    expect(store.undo()).toBe(firstProject)
    expect(editor.getSnapshot()).toEqual(selectionA)
    expect(store.undo()).toBe(initialProject)
    expect(editor.getSnapshot()).toEqual(initialSelection)
    expect(store.redo()).toBe(firstProject)
    expect(editor.getSnapshot()).toEqual(selectionA)
    expect(store.redo()).toBe(secondProject)
    expect(editor.getSnapshot()).toEqual(selectionB)
  })

  it('restores the before selection when a transaction operation fails', () => {
    const { store } = createStore()
    const editor = createEditorStore()
    const before = editor.getSnapshot()
    const after = { activeTrackId: 'track-1', selectedRegions: [] }
    store.bindSelection(editor.getSnapshot, editor.restore)
    editor.activateTrack('track-1')
    expect(() =>
      store.update(
        () => {
          throw new Error('failed edit')
        },
        { before, after },
      ),
    ).toThrow('failed edit')
    expect(editor.getSnapshot()).toEqual(before)
    expect(store.canUndo()).toBe(false)
  })
})
