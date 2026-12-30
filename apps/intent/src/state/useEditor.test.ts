import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createEditorStore } from './editorStore'
import { useEditor } from './useEditor'
import type { EditorStore } from './editorStore'

function EditorProbe({ store }: { store: EditorStore }) {
  const editor = useEditor(store)
  return createElement(
    'output',
    { 'data-active-track': editor.activeTrackId },
    editor.selectedRegions
      .map((region) => `${region.trackId}:${region.regionId}`)
      .join(','),
  )
}

describe('useEditor', () => {
  it('reads current selection snapshots on render and remains store-instance scoped', () => {
    const store = createEditorStore()
    const firstMarkup = renderToString(createElement(EditorProbe, { store }))
    store.selectRegion({ trackId: 'track-lead', regionId: 'region-theme' })
    const updatedMarkup = renderToString(createElement(EditorProbe, { store }))

    expect(firstMarkup).toContain('<output></output>')
    expect(updatedMarkup).toContain('data-active-track="track-lead"')
    expect(updatedMarkup).toContain('track-lead:region-theme')
  })
})
