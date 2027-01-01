export type InspectorDock = 'left' | 'right'
export const WORKSPACE_PANEL_IDS = ['arrangement', 'track-inspector'] as const
export type WorkspacePanelId = (typeof WORKSPACE_PANEL_IDS)[number]

export interface WorkspaceConfig {
  readonly visiblePanels: readonly WorkspacePanelId[]
  readonly inspectorDock: InspectorDock
  readonly inspectorWidth: number
}

export interface WorkspaceStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export const DEFAULT_WORKSPACE_CONFIG: WorkspaceConfig = {
  visiblePanels: WORKSPACE_PANEL_IDS,
  inspectorDock: 'left',
  inspectorWidth: 280,
}

export const MIN_INSPECTOR_WIDTH = 220
export const MAX_INSPECTOR_WIDTH = 480
const STORAGE_KEY = 'intent.workspace.v1'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function clampInspectorWidth(width: number): number {
  if (!Number.isFinite(width)) return DEFAULT_WORKSPACE_CONFIG.inspectorWidth
  return Math.min(
    MAX_INSPECTOR_WIDTH,
    Math.max(MIN_INSPECTOR_WIDTH, Math.round(width)),
  )
}

export function parseWorkspaceConfig(value: string | null): WorkspaceConfig {
  if (value === null) return DEFAULT_WORKSPACE_CONFIG
  try {
    const parsed: unknown = JSON.parse(value)
    if (!isRecord(parsed)) return DEFAULT_WORKSPACE_CONFIG
    const record = parsed
    if (record.version !== 1) return DEFAULT_WORKSPACE_CONFIG
    return {
      visiblePanels: Array.isArray(record.visiblePanels)
        ? [
            'arrangement',
            ...(record.visiblePanels.includes('track-inspector')
              ? (['track-inspector'] as const)
              : []),
          ]
        : DEFAULT_WORKSPACE_CONFIG.visiblePanels,
      inspectorDock:
        record.inspectorDock === 'left' || record.inspectorDock === 'right'
          ? record.inspectorDock
          : DEFAULT_WORKSPACE_CONFIG.inspectorDock,
      inspectorWidth:
        typeof record.inspectorWidth === 'number'
          ? clampInspectorWidth(record.inspectorWidth)
          : DEFAULT_WORKSPACE_CONFIG.inspectorWidth,
    }
  } catch {
    return DEFAULT_WORKSPACE_CONFIG
  }
}

export function loadWorkspaceConfig(
  storage: WorkspaceStorage,
): WorkspaceConfig {
  try {
    return parseWorkspaceConfig(storage.getItem(STORAGE_KEY))
  } catch {
    return DEFAULT_WORKSPACE_CONFIG
  }
}

export function saveWorkspaceConfig(
  storage: WorkspaceStorage,
  config: WorkspaceConfig,
): void {
  try {
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        visiblePanels: config.visiblePanels,
        inspectorDock: config.inspectorDock,
        inspectorWidth: clampInspectorWidth(config.inspectorWidth),
      }),
    )
  } catch {
    // Workspace preferences are optional when browser storage is unavailable.
  }
}

export function loadBrowserWorkspaceConfig(): WorkspaceConfig {
  if (typeof window === 'undefined') return DEFAULT_WORKSPACE_CONFIG
  try {
    return loadWorkspaceConfig(window.localStorage)
  } catch {
    return DEFAULT_WORKSPACE_CONFIG
  }
}

export function saveBrowserWorkspaceConfig(config: WorkspaceConfig): void {
  if (typeof window === 'undefined') return
  try {
    saveWorkspaceConfig(window.localStorage, config)
  } catch {
    // Workspace preferences are optional when browser storage is unavailable.
  }
}
