import { describe, expect, it } from 'vitest'
import {
  DEFAULT_WORKSPACE_CONFIG,
  loadWorkspaceConfig,
  parseWorkspaceConfig,
  saveWorkspaceConfig,
} from './workspaceConfig'
import type { WorkspaceStorage } from './workspaceConfig'
import { createDemoProject } from '../demoProject'
import { createProjectStore } from './projectStore'

function createStorage(): WorkspaceStorage & { value: string | null } {
  return {
    value: null,
    getItem() {
      return this.value
    },
    setItem(_key, value) {
      this.value = value
    },
  }
}

describe('workspace preferences', () => {
  it('uses defaults for missing, malformed, and invalid preferences', () => {
    expect(parseWorkspaceConfig(null)).toEqual(DEFAULT_WORKSPACE_CONFIG)
    expect(parseWorkspaceConfig('{')).toEqual(DEFAULT_WORKSPACE_CONFIG)
    expect(
      parseWorkspaceConfig(
        JSON.stringify({
          version: 1,
          visiblePanels: ['unknown'],
          inspectorDock: 'top',
          inspectorWidth: 900,
        }),
      ),
    ).toEqual({
      visiblePanels: ['arrangement'] as const,
      inspectorDock: 'left',
      inspectorWidth: 480,
    })
  })

  it('persists dock, visibility, and bounded width independently through local preferences', () => {
    const storage = createStorage()
    const expected = {
      visiblePanels: ['arrangement'] as const,
      inspectorDock: 'right' as const,
      inspectorWidth: 340,
    }
    saveWorkspaceConfig(storage, expected)

    expect(loadWorkspaceConfig(storage)).toEqual(expected)
  })

  it('falls back safely when browser storage throws', () => {
    const unavailableStorage: WorkspaceStorage = {
      getItem() {
        throw new Error('storage blocked')
      },
      setItem() {
        throw new Error('storage blocked')
      },
    }

    expect(loadWorkspaceConfig(unavailableStorage)).toEqual(
      DEFAULT_WORKSPACE_CONFIG,
    )
    expect(() =>
      saveWorkspaceConfig(unavailableStorage, DEFAULT_WORKSPACE_CONFIG),
    ).not.toThrow()
  })

  it('keeps workspace-only changes outside musical project history', () => {
    const projectStore = createProjectStore(createDemoProject())
    const storage = createStorage()
    saveWorkspaceConfig(storage, {
      visiblePanels: ['arrangement'],
      inspectorDock: 'right',
      inspectorWidth: 360,
    })

    expect(loadWorkspaceConfig(storage).inspectorDock).toBe('right')
    expect(projectStore.canUndo()).toBe(false)
  })
})
