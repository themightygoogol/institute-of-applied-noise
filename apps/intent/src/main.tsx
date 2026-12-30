import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { createDemoProject } from './demoProject'
import { createProjectStore } from './state/projectStore'
import { createEditorStore } from './state/editorStore'
import './style.css'

const projectStore = createProjectStore(createDemoProject())
const editorStore = createEditorStore()

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('INTENT root element was not found')
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <App store={projectStore} editorStore={editorStore} />
  </React.StrictMode>,
)
