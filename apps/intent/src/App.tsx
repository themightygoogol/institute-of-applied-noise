import { useEffect } from 'react'
import { PPQ } from '@ian/music-core'
import { useProject } from './state/useProject'
import { ArrangementWorkspace } from './timeline/ArrangementWorkspace'
import type { ProjectStore } from './state/projectStore'
import { useEditor } from './state/useEditor'
import { coordinateEditorWithProject } from './state/editorStore'
import type { EditorStore } from './state/editorStore'

export default function App({
  store,
  editorStore,
}: {
  store: ProjectStore
  editorStore: EditorStore
}) {
  useEffect(
    () => coordinateEditorWithProject(store, editorStore),
    [store, editorStore],
  )
  const { project, canUndo, canRedo, undo, redo } = useProject(store)
  const editor = useEditor(editorStore)

  return (
    <main className="intent-shell">
      <p className="intent-mark">INTENT.01</p>
      <h1>Institute of Applied Noise</h1>
      <p className="intent-note">
        {project.name} · Shared timing resolution: {PPQ} ticks per beat
      </p>
      <div className="intent-history" aria-label="Project history">
        <button type="button" disabled={!canUndo} onClick={undo}>
          Undo
        </button>
        <button type="button" disabled={!canRedo} onClick={redo}>
          Redo
        </button>
      </div>
      <ArrangementWorkspace
        project={project}
        editor={editor}
        editorStore={editorStore}
      />
    </main>
  )
}
