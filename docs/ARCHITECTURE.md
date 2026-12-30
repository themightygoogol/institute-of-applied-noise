# Architecture

## Historical baseline

The original MIDI Shift application is preserved at the `genre-changer-v1` tag, referencing commit `098813c3631e83990839949083db9a8b1e81f369`.

At this baseline, MIDI Shift lived in `frontend/` as a standalone browser application. The original unrelated Git roots were later consolidated into linear history, preserving the initial commit, original author dates, and equivalent source snapshots. The original history is preserved in an external Git bundle backup.

No automated tests or CI workflows were tracked at the baseline. The original architecture and characterization results are documented in [BASELINE.md](BASELINE.md).

## Current architecture

The Institute of Applied Noise uses a monorepo organized through npm workspaces. Applications are independently buildable and consume shared packages through their public interfaces.

The repository currently contains MIDI Shift, the INTENT application foundation, and the shared music-core package. There is no backend or dedicated research environment.

### Package boundaries

| Location               | Status                 | Responsibility                                                                                                                |
| ---------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `apps/midi-shift/`     | Implemented            | Standalone MIDI transformation application, visualization, playback, library persistence, and browser downloads.              |
| `apps/intent/`         | In development         | Digital audio workstation application, project state management, and future editing interfaces.                               |
| `packages/music-core/` | Implemented foundation | Framework-independent musical data types, timing utilities, and immutable editing operations.                                 |
| `packages/midi-io/`    | Proposed               | Conversion between MIDI bytes and shared musical domain data, including validation, unit conversion, and fidelity management. |

Applications consume package public APIs. Packages must never import applications.

Shared packages should remain independent of React, browser APIs, and application-specific state. Compiler defaults and development tooling should be shared where appropriate, while DOM types remain scoped to browser targets.

Additional packages should be introduced only when independent responsibilities, consumers, or dependencies justify their separation.

### Development infrastructure

The repository uses shared ESLint and Prettier configurations, TypeScript type-checking, Vitest, and GitHub Actions for continuous integration.

Node 22.24.0 is the standardized development runtime. Workspace dependencies and the shared lockfile are managed from the repository root.

## MIDI Shift

MIDI Shift lives in [apps/midi-shift](../apps/midi-shift/) as the `@ian/midi-shift` npm workspace. It remains an independently deployable browser application.

| Responsibility           | Current implementation                                                                                                                                                                              |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build                    | [package.json](../apps/midi-shift/package.json), TypeScript project references, and Vite. The application build runs `tsc -b && vite build` and targets `apps/midi-shift/dist/`.                    |
| Navigation               | [App.tsx](../apps/midi-shift/src/App.tsx) uses React Router. The home page and `/transform/drill` are functional. House, Lo-Fi, and Metal routes are placeholders.                                  |
| Application coordination | [DrillPage.tsx](../apps/midi-shift/src/pages/DrillPage.tsx) manages selection, sample loading, parsing, transformation, presentation timing, and downloads.                                         |
| Musical domain           | [music/](../apps/midi-shift/src/music/) contains track types, analysis, generators, transformations, and versioned logs. Most modules operate independently of React.                               |
| Playback                 | [PlaybackPanel.tsx](../apps/midi-shift/src/components/transformer/PlaybackPanel.tsx) schedules native Web Audio oscillators and noise. It approximates instruments and does not render pitch bends. |
| Persistence              | [midiStorage.ts](../apps/midi-shift/src/components/transformer/midiStorage.ts) stores browser File objects by ID in IndexedDB database `midi-shift`, store `midi-library`, version 1.               |

### Data flow and fidelity

1. A bundled sample or user file enters through `@tonejs/midi`. The application maps nonempty tracks into notes timed in seconds, instrument metadata, channels, and pitch bends. It uses the first tempo or defaults to 120 BPM.
2. [The Drill pipeline](../apps/midi-shift/src/music/transformDrill.ts) scores major and minor scales using pitch-class counts and additional tonic weighting. For detected major input, it lowers thirds, sixths, and sevenths relative to the root.
3. The pipeline removes source percussion and generates eighth-note closed hats. The lowest average pitched track becomes the bass source, even if it is the only melody. Seeded generators rebuild bass holds and add selected slides.
4. The application retains original and transformed tracks. The version 1 transformation log includes stage descriptions, snapshots, and a timestamp. A new MIDI file is constructed for export.

### Known limitations

The export model omits tempo maps, meter changes, and controllers such as sustain.

Imported pitch bends are normalized, while generated bends use raw integers. A baseline audit found that a raw bend of 4096 parsed as 0.5 and became zero after another write and read. Both paths must be tested before changing pitch bend units. The preview cannot verify exported pitch bend fidelity.

Four [bundled MIDI samples](../apps/midi-shift/public/samples/) are available for characterization.

### Deployment constraints

Public assets use root-relative paths. BrowserRouter deep links depend on host fallback rules. IndexedDB access depends on the browser origin.

Preserve the existing deployment origin and storage schema when modifying application infrastructure. Validate hosting configuration before changing deployment settings.

## Music core

The [music-core](../packages/music-core/) package provides the shared musical domain foundation for INTENT and future applications.

It contains strict TypeScript data types, musical timing utilities, and pure editing operations for projects, tracks, MIDI regions, and notes.

Existing MIDI Shift transformation algorithms have not yet been migrated into music-core.

### Musical data model

The musical hierarchy consists of projects containing tracks, tracks containing MIDI regions, and regions containing notes.

Musical timing uses integer ticks at a resolution of 960 pulses per quarter note (PPQ). Region positions are project-relative, while note positions are region-relative.

The current model supports a project-level tempo and time signature. Tempo maps and more advanced timing structures remain future extensions.

### Validation and immutable snapshots

Music-core model properties and nested arrays are readonly in TypeScript.

Editing operations require valid project snapshots, validate operation inputs and local invariants, and structurally share unchanged values. No-op operations preserve the original project reference.

Moving a region changes only its project-relative start tick. Contained note timing remains region-relative. Overlapping regions are allowed.

Callers must treat supplied model objects as immutable. TypeScript readonly properties do not freeze runtime objects.

External data boundaries must validate incoming data and establish ownership before exposing it as a project. Internal editing operations do not repeatedly validate, deep-clone, or freeze entire projects.

This approach avoids unnecessary traversal and allocation while preserving predictable state transitions.

### Non-destructive region boundaries

Notes may extend beyond their containing region's duration. A region's start and duration define its visible extent; notes outside that extent remain stored and can become visible again when the region is extended.

Current music-core editing preserves note data but does not implement region-aware playback or export.

Future playback must play only the portion inside the region and release active notes at the region end, including sustained notes.

Future MIDI export must likewise represent the region-visible portion, clipping note-offs at the boundary without changing stored notes.

Neither playback nor export behavior is currently implemented in music-core.

## INTENT

INTENT lives in [apps/intent](../apps/intent/) as the `@ian/intent` npm workspace.

INTENT is intended to become a browser-based digital audio workstation that integrates computational music research directly into creative workflows.

The current implementation consists of the application foundation and framework-independent project state management. A functional timeline, piano roll, audio engine, and integrated computational tools have not yet been implemented.

### Application architecture

INTENT separates musical domain logic, project state management, user interface state, and audio processing.

The intended responsibility boundaries are:

- Music-core defines musical data and pure editing operations.
- The project store manages musical project snapshots and editing history.
- React manages presentation, user interactions, and transient interface state.
- A future audio engine manages transport, scheduling, and playback independently of React rendering.

The user interface should consume project state through explicit interfaces rather than directly mutating musical data.

React consumes the store through `useProject`, which uses `useSyncExternalStore` for the project snapshot and undo/redo availability. This keeps React as a subscriber to the store rather than a second owner of project state. The application entry point creates a store before rendering and passes it to the root component; `useProject` requires that store explicitly. Explicit ownership was selected over a module-scoped singleton so independent application instances can have isolated state and history lifecycles.

Project state and history availability use separate external-store snapshots so each remains a primitive, stable value for React's consistency checks. Store notifications update all three subscriptions after the same completed transition. A context/provider was deferred because the current root can pass its store directly without an intermediate ownership layer. The present test environment supports server rendering but has no DOM renderer, so hook tests verify snapshots across renders and the store's history transitions rather than scheduling client-side rerenders.

Future server-side rendering must create a request-specific store and provide a hydration snapshot consistent with the rendered HTML. Future collaboration should synchronize musical document state while keeping selection, zoom, scrolling, and other transient editor state local to each editor instance. Collaborative undo will need semantics that avoid reverting contributions made by other users; the current single-user snapshot restoration is not suitable for that behavior.

### Arrangement timeline

The initial arrangement uses HTML and CSS for native event handling, accessibility, React integration, text layout, styling, and implementation simplicity. Timeline regions are positioned HTML elements, while repeating CSS backgrounds draw regular beat and bar grids. Track headers stay aligned with their lanes in the same scrollable grid, and the ruler and regions share tick-derived pixel coordinates.

SVG was considered for its explicit coordinate system, vector graphics, paths, and transformations. Canvas was considered for dense graphical rendering, but it requires manual hit testing and redraw management, plus additional accessibility infrastructure. INTENT will use a hybrid rendering strategy where appropriate rather than mandate one rendering technology. SVG may suit region previews, automation curves, and specialized visualizations; Canvas remains a candidate for dense piano rolls and audio waveforms. Rendering performance choices will be based on profiling and empirical measurements.

Musical time remains independent of screen coordinates. Renderer-independent utilities convert integer ticks to pixels using pixels per quarter note as zoom, and convert positions back to the nearest tick with half ticks rounded toward the next greater tick. Zoom and the scroll viewport are local presentation state and never enter project snapshots or undo history. This boundary allows rendering technologies to change without redesigning the musical domain or project store.

### Editor selection and state separation

**Implemented:** INTENT owns framework-independent editor selection state in an app-created editor store. Its immutable snapshot contains a nullable active track ID and a readonly collection of selected `{ trackId, regionId }` references. The active track and selected regions are independent: activating a track does not clear selection, and clearing selection does not clear the active track. Region identity compares both IDs because region IDs are scoped to their parent tracks.

Selection uses identifiers rather than musical object references. Immutable project updates may replace track and region objects, so object references could become obsolete even when musical identity remains. The editor resolves identifiers against the current project instead of retaining stale objects. This adds lookup work during reconciliation and rendering; correctness and separation from musical data are the primary reasons for the choice. Identifiers are not inherently faster or always smaller than object references.

Musical project state, editor selection state, and viewport state have separate owners. The project store owns musical snapshots and undo/redo; the editor store owns selection and active track; the arrangement component owns its zoom and scroll viewport. Selection-only changes do not modify the project or create musical history entries. The application passes both stores explicitly. An effect-scoped coordinator subscribes to completed project transitions, reconciles selection, and returns its unsubscribe function on cleanup. Reconciliation filters missing region and track identifiers while preserving valid identifiers across immutable object replacement. It therefore also runs after project undo and redo. A removed selection is discarded; restoring transaction-associated selection on undo/redo is a future requirement described below.

`useEditor` subscribes to stable editor snapshots with `useSyncExternalStore`. No context/provider or module-level store singleton is needed for the current root. The existing project store contract and music-core remain unchanged.

**Planned: multi-region manipulation.** Selected regions should act as a temporary collection of independently editable musical objects, not a permanent group. Future movement should affect only selected regions except where explicitly defined overlap resolution applies, preserve relative temporal distances, support selection across tracks, and commit as one atomic musical transaction reversible by one undo.

**Planned: non-destructive drag previews.** A future drag should retain an original-position outline as a spatial reference, show temporary destination previews, and preview any resulting overlap trimming. The project remains unchanged until release, when the gesture commits as one immutable project update. Escape cancels without changing project state or history. The original-position outline disappears after commit or cancellation.

**Planned: same-track overlap trimming.** When a moved region overlaps the trailing portion of another region on the same track, shorten the affected region to the overlap boundary while preserving its original MIDI notes, including notes beyond the new playable boundary. Structural sharing should retain the original notes array where possible. Moving the overlapping region away does not automatically extend the trimmed region; manually extending it reveals its original content. Future playback and MIDI export must honor playable region boundaries without deleting stored notes. Regions on different tracks remain independent musical layers. Leading-edge overlap, complete coverage, containment, and non-destructive splitting need further design decisions. Overlap resolution is not implemented in the editor foundation.

**Planned: selection-aware musical history.** Future musical editing transactions must associate before-and-after selection metadata with their corresponding musical snapshots. Undo restores both the transaction's before-state and its selection; redo restores its after-state, including across successive undo and redo operations. Selection-only changes remain outside history, and selection remains outside the musical project model. This should extend the existing immutable project history architecture without changing the musical data boundary. It is not implemented in this milestone.

These interaction choices are intended to reduce repeated selection and editing actions, preserve spatial context during manipulation, make edits reversible and recoverable, preserve musical content unless destructive modification is explicit, and support direct manipulation alongside professional capabilities. These usability benefits are design hypotheses, not empirically validated findings.

Musical geometry takes precedence over decorative styling. Region start and end boundaries come from tick coordinates, with adjacent regions deriving their shared edge from the same tick-to-pixel conversion. Region borders and the highlighted leading edge stay inside the region's box. Visually emphasizing musically significant boundaries is an intentional design direction; the leading edge is intended to support visual hierarchy and directionality. These are design hypotheses, not empirically validated usability findings.

Integer musical coordinates and fractional presentation coordinates are compatible. Tick positions and durations remain integer domain values, while zoom and tick-to-pixel results may be fractional CSS pixels. Preserving these fractional coordinates avoids unnecessary rounding drift as the user zooms.

INTENT remains web-first while preserving the option of future desktop packaging through Electron, Tauri, or another suitable platform. Any future native audio engine should remain separate from the presentation layer. No desktop-specific infrastructure is introduced for the timeline foundation.

### Project state management

INTENT uses a synchronous, framework-independent project store that manages immutable project snapshots and exposes a subscription-based interface.

The store accepts project operations, typically implemented through music-core, and notifies subscribers after successful state transitions. No-op editing operations preserve the current snapshot and do not notify subscribers.

Failed editing operations leave the current snapshot and history unchanged.

Subscriber failures are isolated and reported through an injectable error handler. A failing subscriber does not invalidate a committed state transition or prevent subsequent subscribers from being notified under normal error-reporting conditions.

### Reentrancy protection

Reentrant mutations are explicitly prohibited during operation execution and subscriber notification.

Editing, undo, and redo share a common mutation guard. The guard is released after successful, failed, and no-op mutations.

This maintains predictable state transitions, consistent notification ordering, and coherent editing history.

Queued mutations were considered but would complicate the synchronous return contract. Unrestricted reentrant mutations were rejected because of inconsistent snapshot observation and potential recursive update cycles.

Subscribers observe project changes rather than synchronously initiate additional mutations.

### Undo and redo history

INTENT implements snapshot-based undo and redo using two LIFO (Last In, First Out) stacks representing past and future project states. The current project snapshot represents the present state.

Successful editing operations preserve the previous snapshot in the past stack and invalidate redo history.

Undo transfers the current snapshot to the future stack and restores the most recent past snapshot. Redo transfers the current snapshot to the past stack and restores the most recent future snapshot.

Failed operations, no-op edits, and unavailable undo or redo operations leave history unchanged.

Immutable project snapshots and structural sharing allow historical states to retain unchanged musical data by reference rather than duplicating entire projects.

History transitions are completed before subscribers are notified, ensuring that subscribers observe consistent project state and history availability.

Snapshot-based history was selected over inverse-command history to simplify implementation and restore exact previous project states without requiring inverse logic for every musical editing operation.

History is currently unlimited. Bounded history, memory management, and grouping continuous editing interactions into individual undoable actions are deferred until editor interaction patterns are established.

## Future architecture

### Audio engine

INTENT should use a browser-local audio engine with transport, scheduling, and playback responsibilities independent of React rendering and server availability.

The audio engine should maintain its own playback state and use the audio clock as the authoritative source for playback timing.

Evaluate AudioWorklet and WebAssembly against measured performance requirements. Extract a shared audio package only when its responsibilities and interfaces stabilize.

### MIDI interoperability

A dedicated MIDI I/O package may provide adapters between MIDI files and the shared musical data model.

The package should own parsing, serialization, external data validation, library-specific conventions, unit conversion, and documented fidelity limitations.

### Computational music research

Department of Music experiments may use Python under `research/department-of-music/` with a locked environment, scripts, notebooks, and permitted fixtures.

Research implementations should be evaluated using reproducible experiments, versioned data, and documented tolerances.

Validated computational techniques may be integrated into INTENT as native creative tools rather than disconnected research demonstrations.

### Public website

The Institute of Applied Noise may host its public website in `apps/ian-web/` with an independent build and deployment.

The website should communicate research, document experiments, present products, and support interactive research demonstrations where appropriate.

### Backend services

ASP.NET Core may support optional services under `services/ian-api/` when concrete requirements emerge, such as project synchronization, authentication, collaboration, or remote computational processing.

Backend services should expose explicit API contracts and use NuGet for dependency management.

Core musical editing and real-time playback should remain browser-local and should not depend on server availability.

Keep Python and .NET dependency management separate from npm.

## Roadmap

See the [roadmap](ROADMAP.md) for the development phases and validation requirements governing each architectural transition.
