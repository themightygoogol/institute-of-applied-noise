import { PPQ } from '@ian/music-core'
import { useProject } from './state/useProject'
import { ArrangementWorkspace } from './timeline/ArrangementWorkspace'
import type { ProjectStore } from './state/projectStore'

export default function App({ store }: { store: ProjectStore }) {
  const { project, canUndo, canRedo, undo, redo } = useProject(store)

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
      <ArrangementWorkspace project={project} />
    </main>
  )
}
