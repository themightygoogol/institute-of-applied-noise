import { PPQ } from '@ian/music-core'

export default function App() {
  return (
    <main className="intent-shell">
      <p className="intent-mark">INTENT.01</p>
      <h1>Institute of Applied Noise</h1>
      <p className="intent-note">
        Shared timing resolution: {PPQ} ticks per beat
      </p>
    </main>
  )
}
