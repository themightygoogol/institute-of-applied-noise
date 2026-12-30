import { useSyncExternalStore } from 'react'
import type { EditorStore } from './editorStore'

export function useEditor(store: EditorStore) {
  return useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  )
}
