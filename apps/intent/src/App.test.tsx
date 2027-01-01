import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createDemoProject } from './demoProject'
import { createEditorStore } from './state/editorStore'
import { createProjectStore } from './state/projectStore'
import App from './App'

describe('application workspace shell', () => {
  it('renders the compact header, workspace controls, inspector, and arrangement', () => {
    const markup = renderToString(
      createElement(App, {
        store: createProjectStore(createDemoProject()),
        editorStore: createEditorStore(),
      }),
    )

    expect(markup).toContain('INTENT.01')
    expect(markup).toContain('Workspace')
    expect(markup).toContain('Track inspector')
    expect(markup).toContain('Arrangement workspace')
    expect(markup).toContain('No active track')
    expect(markup).not.toContain('ticks per beat')
    expect(markup).not.toContain('<h1>Institute of Applied Noise</h1>')
  })

  it('switches the inspector to the selected region context without changing the workspace shell', () => {
    const editorStore = createEditorStore()
    editorStore.selectRegion({
      trackId: 'track-lead',
      regionId: 'region-theme',
    })
    const markup = renderToString(
      createElement(App, {
        store: createProjectStore(createDemoProject()),
        editorStore,
      }),
    )

    expect(markup).toContain('aria-pressed="true">Region</button>')
    expect(markup).toContain('Bar 2, Beat 1')
    expect(markup).toContain('2 bars')
    expect(markup).toContain('<dt>Track</dt>')
    expect(markup).toContain('<dt>Notes</dt>')
    expect(markup).toContain('aria-label="Selected region actions"')
    expect(markup).toContain('class="workspace-layout dock-left"')
  })

  it('summarizes cross-track multi-selection in the inspector', () => {
    const editorStore = createEditorStore()
    editorStore.selectRegion({
      trackId: 'track-lead',
      regionId: 'region-theme',
    })
    editorStore.toggleRegion({
      trackId: 'track-drums',
      regionId: 'region-groove-a',
    })
    const markup = renderToString(
      createElement(App, {
        store: createProjectStore(createDemoProject()),
        editorStore,
      }),
    )

    expect(markup).toContain('2 regions selected')
    expect(markup.replaceAll(/<!--.*?-->/g, '')).toContain('2 tracks · 0 notes')
    expect(markup).toContain('Groove A')
    expect(markup).toContain('Theme')
  })
})
