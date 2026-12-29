import React from 'react'
import ReactDOM from 'react-dom/client'
import { createProject } from '@ian/music-core'
import App from './App'
import { createProjectStore } from './state/projectStore'
import './style.css'

const projectStore = createProjectStore(
  createProject({ id: 'intent-project', name: 'INTENT.01' }),
)

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('INTENT root element was not found')
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <App store={projectStore} />
  </React.StrictMode>,
)
