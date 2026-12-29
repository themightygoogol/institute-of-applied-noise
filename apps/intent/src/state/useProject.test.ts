import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createProject } from '@ian/music-core'
import { createProjectStore } from './projectStore'
import { useProject } from './useProject'
import type { ProjectStore } from './projectStore'

function ProjectProbe({ store }: { store: ProjectStore }) {
  const { project, canUndo, canRedo } = useProject(store)

  return createElement(
    'output',
    { 'data-can-undo': canUndo, 'data-can-redo': canRedo },
    project.name,
  )
}

function renderProjectProbe(store: ProjectStore): string {
  return renderToString(createElement(ProjectProbe, { store }))
}

describe('useProject', () => {
  it('reads the current project snapshot on each render', () => {
    const initialProject = createProject({ id: 'project-1', name: 'Session' })
    const store = createProjectStore(initialProject)
    const initialMarkup = renderProjectProbe(store)
    const nextProject = store.update((project) => ({
      ...project,
      name: 'Revised',
    }))
    const updatedMarkup = renderProjectProbe(store)

    expect(initialMarkup).toContain('>Session</output>')
    expect(updatedMarkup).toContain('>Revised</output>')
    expect(store.getSnapshot()).toBe(nextProject)
  })

  it('reflects undo and redo availability alongside each project snapshot', () => {
    const store = createProjectStore(
      createProject({ id: 'project-1', name: 'Session' }),
    )

    const initialMarkup = renderProjectProbe(store)
    const editedProject = store.update((project) => ({
      ...project,
      name: 'Revised',
    }))
    const editedMarkup = renderProjectProbe(store)
    const undoneProject = store.undo()
    const undoneMarkup = renderProjectProbe(store)
    const redoneProject = store.redo()
    const redoneMarkup = renderProjectProbe(store)

    expect(initialMarkup).toContain(
      'data-can-undo="false" data-can-redo="false"',
    )
    expect(editedMarkup).toContain('data-can-undo="true" data-can-redo="false"')
    expect(undoneMarkup).toContain('data-can-undo="false" data-can-redo="true"')
    expect(redoneMarkup).toContain('data-can-undo="true" data-can-redo="false"')
    expect(undoneProject).not.toBe(editedProject)
    expect(redoneProject).toBe(editedProject)
  })

  it('keeps project snapshots and editing histories independent between stores', () => {
    const firstStore = createProjectStore(
      createProject({ id: 'project-1', name: 'First session' }),
    )
    const secondStore = createProjectStore(
      createProject({ id: 'project-1', name: 'Second session' }),
    )
    const firstInitialSnapshot = firstStore.getSnapshot()
    const secondInitialSnapshot = secondStore.getSnapshot()
    const firstEditedSnapshot = firstStore.update((project) => ({
      ...project,
      name: 'First edit',
    }))

    expect(firstInitialSnapshot).not.toBe(secondInitialSnapshot)
    expect(firstStore.getSnapshot()).toBe(firstEditedSnapshot)
    expect(secondStore.getSnapshot()).toBe(secondInitialSnapshot)
    expect(firstStore.canUndo()).toBe(true)
    expect(firstStore.canRedo()).toBe(false)
    expect(secondStore.canUndo()).toBe(false)
    expect(secondStore.canRedo()).toBe(false)

    const firstUndoneSnapshot = firstStore.undo()

    expect(firstUndoneSnapshot).toBe(firstInitialSnapshot)
    expect(firstStore.canUndo()).toBe(false)
    expect(firstStore.canRedo()).toBe(true)
    expect(secondStore.getSnapshot()).toBe(secondInitialSnapshot)
    expect(secondStore.canUndo()).toBe(false)
    expect(secondStore.canRedo()).toBe(false)

    expect(firstStore.redo()).toBe(firstEditedSnapshot)
    expect(secondStore.getSnapshot()).toBe(secondInitialSnapshot)
  })
})
