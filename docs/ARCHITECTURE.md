# Architecture

## Existing system at baseline `098813c3631e83990839949083db9a8b1e81f369`

At the original `genre-changer-v1` baseline, MIDI Shift lived in `frontend/`. The original unrelated Git roots were later consolidated into linear history, preserving the initial commit, original author dates and equivalent source snapshots. The original history is preserved in an external Git bundle backup.

MIDI Shift now lives at [apps/midi-shift](../apps/midi-shift/) as the `@ian/midi-shift` npm workspace. It runs in the browser. The repository also contains the INTENT application at [apps/intent](../apps/intent/) and the shared `@ian/music-core` package. There is no backend or research environment. npm workspaces are configured at the repository root.

| Responsibility           | Current implementation                                                                                                                                                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build                    | [frontend/package.json](../apps/midi-shift/package.json), npm lockfile, TypeScript project references, Vite and ESLint. Run scripts from `apps/midi-shift/`. The build runs `tsc -b && vite build` and targets `apps/midi-shift/dist/`. |
| Navigation               | [App.tsx](../apps/midi-shift/src/App.tsx) uses React Router. The home page and `/transform/drill` work. House, Lo-Fi and Metal routes are placeholders.                                                                                 |
| Application coordination | [DrillPage.tsx](../apps/midi-shift/src/pages/DrillPage.tsx) manages selection, sample loading, parsing, transformation, presentation timing and downloads.                                                                              |
| Musical domain           | [music/](../apps/midi-shift/src/music/) contains track types, analysis, generators, transformations and versioned logs. Most modules already operate independently of React.                                                            |
| Playback                 | [PlaybackPanel.tsx](../apps/midi-shift/src/components/transformer/PlaybackPanel.tsx) schedules native Web Audio oscillators and noise. It approximates instruments and does not render pitch bends.                                     |
| Persistence              | [midiStorage.ts](../apps/midi-shift/src/components/transformer/midiStorage.ts) stores browser File objects by ID in IndexedDB database `midi-shift`, store `midi-library`, version 1.                                                   |

### Data flow and fidelity

1. A bundled sample or user file enters through `@tonejs/midi`. The page maps nonempty tracks into notes timed in seconds, instrument metadata, channels and pitch bends. It uses the first tempo or 120 BPM.
2. [The Drill pipeline](../apps/midi-shift/src/music/transformDrill.ts) scores major and minor scales using pitch-class counts and extra tonic weight. For detected major input it lowers thirds, sixths and sevenths relative to the root.
3. It removes source percussion and generates eighth-note closed hats. The lowest average pitched track becomes the bass source, even if it is the only melody. Seeded generators rebuild bass holds and add selected slides.
4. The application retains original and transformed tracks. The version 1 log includes stage descriptions, snapshots and a timestamp. The page creates a new MIDI file for export.

The export model omits tempo maps, meter changes and controllers such as sustain. Imported bends are normalized while generated bends use raw integers. An audit check with the installed library found that a raw bend of 4096 parsed as 0.5 and became zero after another write and read. Test both paths before changing units. The preview cannot verify exported bend fidelity.

### Deployment and testing limits

Public assets use root-relative paths. BrowserRouter deep links depend on host fallback rules. IndexedDB access depends on the browser origin. Preserve the current origin and storage schema while moving source directories.

Hosting settings are external or undocumented. The audit did not verify a live deployment or production build. No automated tests or CI workflow were tracked at the baseline. Four [bundled MIDI samples](../apps/midi-shift/public/samples/) are available for characterization.

## Package boundaries

The app relocation and npm workspace setup are complete. Validate deployment settings before changing hosting.

| Proposed location      | Responsibility                                                                                                                                                    |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/midi-shift/`     | Independently buildable React application. Own routes, presentation, library persistence and browser downloads.                                                   |
| `packages/music-core/` | Implemented strict TypeScript musical data types, timing utilities and pure project, track and region editing. Keep React, DOM and MIDI library dependencies out. |
| `packages/midi-io/`    | Convert between MIDI bytes and domain data. Own library conventions, validation, unit conversion and documented fidelity limits. Depend on music-core.            |

Applications consume package public APIs. Packages never import applications. Share strict compiler defaults while keeping DOM types in browser targets. Split analysis or generators into more packages only when independent consumers or dependencies justify it.

### Music-core validation and snapshots

Music-core model properties and nested arrays are readonly in TypeScript. Pure project, track and region editing operations require valid project snapshots, validate only operation inputs and local invariants, and structurally share unchanged values. Moving a region changes only its project-relative start tick; note timing remains region-relative. Overlapping regions are allowed. Callers must treat supplied model objects as immutable; readonly types do not freeze runtime objects. External data boundaries must validate incoming data and establish ownership before exposing it as a project. Editing operations do not deep-clone or freeze project data.

### Non-destructive region boundaries

Notes may extend beyond their containing region's duration. A region's start and duration define its visible extent; notes outside that extent remain stored and can become visible again when the region is extended. Current music-core editing preserves note data but does not implement region-aware playback or export.

Intended future playback must play only the portion inside the region and release active notes at the region end, including sustained notes. Intended MIDI export must likewise represent the region-visible portion, clipping note-offs at the boundary without changing the stored notes. Neither behavior is currently implemented.

### Project state management

INTENT uses a synchronous, framework-independent project store that manages immutable project snapshots and exposes a subscription-based interface.

The store delegates musical editing to music-core and notifies subscribers only when the project reference changes. Failed editing operations leave the current snapshot unchanged.

Subscriber failures are isolated and reported through an injectable error handler. A failing subscriber does not invalidate a committed state transition or prevent subsequent subscribers from being notified under normal error-reporting conditions.

Reentrant updates are explicitly prohibited during operation execution and subscriber notification. This maintains predictable state transitions and notification ordering while simplifying future undo/redo integration.

Queued updates were considered but would complicate the synchronous return contract. Unrestricted reentrant updates were rejected because of inconsistent snapshot observation and potential recursive update cycles.

Subscribers observe project changes rather than synchronously initiate additional edits.

## Longer-term options

- **INTENT** could live in `apps/intent/` as a separate React application. Design a project model with stable event identities, clips, beat-relative timing, tempo maps and reversible edits. Use adapters for MIDI Shift data.
- **Audio** should have a browser-local transport and scheduler independent of React and server availability. Evaluate AudioWorklet or WebAssembly against measured needs. Share an engine only when its responsibilities stabilize.
- **IAN** could host its public site in `apps/ian-web/` with an independent build and deployment.
- **Department of Music** experiments could use Python under `research/department-of-music/` with a locked environment, scripts, notebooks and permitted fixtures. Compare implementations through versioned data and documented tolerances.
- **ASP.NET Core** could support optional services such as project synchronization under `services/ian-api/` if required. Use explicit API contracts and NuGet. Keep Python and .NET dependency management separate from npm.

See the [roadmap](ROADMAP.md) for the checks that govern each transition.\
