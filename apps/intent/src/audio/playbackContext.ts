import { createContext } from 'react'
import type { Transport } from './transport'

export const PlaybackContext = createContext<Transport | null>(null)
