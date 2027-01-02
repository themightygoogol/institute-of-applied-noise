import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { createDemoProject } from './demoProject'
import { createProjectStore } from './state/projectStore'
import { createEditorStore } from './state/editorStore'
import './style.css'
import { createTransport } from './audio/transport'
import { PlaybackContext } from './audio/playbackContext'

const projectStore = createProjectStore(createDemoProject())
const editorStore = createEditorStore()

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('INTENT root element was not found')
}

const transport = createTransport(projectStore)
function leave(event: PageTransitionEvent) {
  if (event.persisted) {
    transport.pause()
  } else {
    transport.dispose()
  }
}
window.addEventListener('pagehide', leave)
import.meta.hot?.dispose(() => {
  window.removeEventListener('pagehide', leave)
  transport.dispose()
})

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <PlaybackContext value={transport}>
      <App store={projectStore} editorStore={editorStore} />
    </PlaybackContext>
  </React.StrictMode>,
)
