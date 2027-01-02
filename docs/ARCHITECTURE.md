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

INTENT clips playback to the visible region and releases sustained notes at its end. The compiler lives in the application.

Future MIDI export must likewise represent the region-visible portion, clipping note-offs at the boundary without changing stored notes.

Neither playback nor export behavior is currently implemented in music-core.

## INTENT

INTENT lives in [apps/intent](../apps/intent/) as the `@ian/intent` npm workspace.

INTENT is intended to become a browser-based digital audio workstation that integrates computational music research directly into creative workflows.

The current implementation includes framework-independent project and editor stores, an interactive MIDI arrangement editor, and a curated General MIDI catalogue. The piano roll and [native audio engine](AUDIO.md) support note editing and synthesized playback. Integrated computational tools remain future work.

### Application architecture

INTENT separates musical domain logic, project state management, user interface state, and audio processing.

The intended responsibility boundaries are:

- Music-core defines musical data and pure editing operations.
- The project store manages musical project snapshots and editing history.
- React manages presentation, user interactions, and transient interface state.
- The browser audio engine manages transport, scheduling, and playback independently of React rendering.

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

`useEditor` subscribes to stable editor snapshots with `useSyncExternalStore`. No context/provider or module-level store singleton is needed for the current root. The project store history contract has since been extended for selection-aware musical transactions as described below; music-core remains independent of editor state.

**Current arrangement editing:** The HTML/CSS arrangement uses native track and region buttons with explicit state. Regions inherit track-family colour or a persisted manual palette ID. Track instrument assignments use optional zero-based General MIDI program fields so legacy projects remain valid; percussion is represented as a separate role and omits melodic program assignment. The independent INTENT catalogue contains the complete 128 melodic programs in 16 families. The fallback synth maps program families to simple colours and renders percussion separately. Catalogue names do not imply sampled instrument presets. Twelve muted palette entries use fixed region fill and selected fill colours, keeping the leading edge and selection emphasis independent of timeline geometry.

Track configuration, region creation, rename, duplication, deletion, horizontal movement, resizing, and supported trimming create project transactions. Snap settings and zoom are editor/view state. Bar snapping follows project meter, beat snapping follows the meter denominator, and eighth/sixteenth options use fixed PPQ subdivisions. Disabled snapping rounds to integer ticks. Multi-region movement computes one shared snapped delta and clamps the whole collection at tick zero.

The project store history contract now accepts optional before/after editor snapshot metadata for an update. Its single history-entry stacks remain authoritative; project and selection travel together in each entry, so a second synchronized selection history cannot diverge. When an app binds an editor store, ordinary project updates capture its current selection and transaction callers may supply explicit before/after snapshots. The app restores those snapshots as part of undo/redo transitions. A failed operation restores supplied before-selection metadata and leaves history unchanged. This narrow extension is necessary for edits such as creating or deleting selected regions while keeping selection outside `Project`.

The compact application shell gives the workspace the remaining viewport and keeps history controls in the header. Persistent track configuration lives in a dedicated inspector beside the arrangement, rather than a floating form over lanes. This keeps configuration available while editing and makes its ownership clear, at the cost of less arrangement width. Users can hide it or resize it from 220 to 480 CSS pixels and dock it to either side; the arrangement receives all remaining width. Preferences use a versioned, validated browser-local workspace configuration and never enter project snapshots, editor selection, or musical history. Storage failures fall back safely to the default layout.

The inspector follows the active track and includes deferred track-name commit, family/program selection, auto/manual palette selection, and relevant track facts. Unchanged values do not create transactions. Track deletion remains in a compact action menu with confirmation. Track creation also uses the persistent panel so no configuration workflow floats over the arrangement. A keyboard-accessible separator supports arrow-key resizing as well as pointer resizing.

Double-clicking empty lane space creates a one-measure empty region; dragging across empty lane space previews a custom-length region, and a toolbar action creates one at the end of the arrangement on the active track. Region creation, movement, and both resize edges use pointer capture, a four-pixel movement threshold, snapping, temporary destination overlays, and one project commit on release. Cancelling a gesture discards its preview and restores its prior selection. The ruler's Bar and Beat captions live in the sticky timeline corner; ruler, grid, and region positions retain one tick-derived origin. The corner remains stationary during horizontal scroll while the ruler and track headers remain vertically sticky.

Region boundaries are editable without deleting note content. `MidiRegion.sourceOffsetTicks` is an optional signed integer: existing regions omit it and resolve as zero. Notes remain in their original region-local source coordinates. Their absolute timeline position is interpreted as `region.startTick + note.startTick - sourceOffsetTicks`. Moving a region changes its timeline start without rewriting notes or the source offset. Trimming the left edge advances the source offset by the trimmed amount; extending that edge moves the visible start back and reduces the offset, including below zero when extending into source silence. Right-edge trimming changes duration only. Both boundaries can therefore be extended to recover stored content, and unchanged note arrays use structural sharing.

The moving region takes precedence over stationary same-track regions. Overlap into a stationary region's trailing portion shortens its right edge; overlap into its leading portion advances its left edge and source offset. Preview and commit use the same pure placement calculation, and all boundary changes and movement commit atomically. Moving the region away does not restore trimmed boundaries. Tracks remain independent layers. Complete coverage, containment, overlap on both sides, splitting, multiple movers competing to trim the same region, and ripple editing remain unsupported and are rejected with contextual feedback. Playback respects the visible source window. Future MIDI export must also preserve hidden content in the project.

Resize hit areas are lower-corner zones sized in CSS pixels, with narrow regions split deterministically at their midpoint. The cursor and subtle boundary highlight follow the same hit calculation; the chosen boundary is fixed for the gesture. This follows Fitts's law as a design consideration: larger targets may reduce precision demands, but these expected benefits are hypotheses and have not been validated in user studies. Option/Alt-wheel zoom anchors the musical point beneath the pointer. Cmd/Ctrl plus and minus shortcuts anchor at the visible timeline centre and only apply while the arrangement has focus. The slider uses the same anchor calculation. Zoom remains fractional viewport state and creates no musical history.

The resize cursor uses two mirrored, inline SVG cursors shaped around the corresponding region edge. They are presentation assets with an `ew-resize` fallback; the lower-corner hit zones remain 16 CSS pixels and are independent of zoom. The preview calculation first substitutes the candidate resized region, then checks only actual same-track intersections. A candidate in empty timeline space therefore commits without requiring any overlap operation. This keeps resize semantics independent from overlap handling.

The Add Track action follows the last track row in the sticky header column. Its adjacent timeline cell is an empty layout spacer, not a track or project object, and receives a subtle highlight only while the action is hovered or focused. The sticky ruler corner contains only the Bar and Beat captions. Both labels align with the corresponding ruler rows and remain fixed during horizontal scrolling.

The inspector has explicit Track and Region contexts. A changed active track or region selection determines the default context; a manual context choice applies only while that editor selection identity remains unchanged. Hiding the inspector is independent of selection changes. The Region context shows one region's name, musical start, duration, parent track, and stored note count, or a cross-track selection summary. Duplicate and Delete move into this context while it is active; they remain in the arrangement toolbar when the inspector is hidden or Track context is selected. Rename commits on blur or Enter. This avoids duplicate controls while preserving access to existing actions.

INTENT uses one shared tooltip component for short explanations. It delays pointer and keyboard-focus display by about 300 ms, uses an accessible description on the trigger, and portals its restrained visual surface to `document.body` to avoid panel clipping and stacking contexts. It repositions on viewport and scroll changes, dismisses immediately on pointer leave, and closes during a live drag. Drag displacement, duration, and overlap feedback remain separate live status UI and update without a tooltip delay.

Region duplication and deletion are pure project operations in the timeline editing module, shared by arrangement toolbar and inspector entry points. UI callers still own selection metadata and submit one project-store transaction. Future track and region capabilities should add operations at these boundaries and explicit model data only when a concrete musical requirement needs it; no volume, pan, routing, effects, automation, quantization, transpose, looping, splitting, note editing, or transformation fields are predeclared.

Browser pointer, cursor, wheel, and keyboard interaction behavior has no DOM-driven automated test coverage in this repository. Pure coordinate, preview, model, and history calculations are covered by automated tests; validate the complete interaction paths manually.

The initial workspace configuration is deliberately limited to visibility for the `arrangement` and `track-inspector` panel IDs, one inspector dock side, and inspector width. A generic docking engine was deferred because the current application has one configurable panel and one split; tab groups, nested split trees, drag-and-drop docking, and workspace serialization would add state and interaction complexity without a current consumer. Future per-panel split configuration can extend these IDs without coupling layout to musical data. Future work may add drag-and-drop panel docking, tabbed panel groups, nested split layouts, saved named workspaces, and mixer, instrument/effects, musical analysis, and research panels. These are architectural directions, not current UI placeholders.

**Implemented: multi-region manipulation.** Selected regions act as a temporary collection of independently editable musical objects, not a permanent group. Horizontal movement affects selected regions only, preserves relative temporal distances and track membership, and commits in one atomic musical transaction reversible by one undo. Selection works across tracks. Cross-track dragging is not implemented.

**Implemented: non-destructive direct manipulation.** Region movement retains dashed original-position outlines and temporary destination previews. Drag-to-create previews a new region over empty lane space. Both resize boundaries preview their destination, and supported same-track overlap trims preview affected boundaries. The project remains unchanged until release, when the complete gesture commits as one immutable project update. Escape and pointer cancellation discard previews without changing project state or history. Temporary outlines, destinations, and feedback disappear after commit or cancellation.

**Implemented: symmetric same-track overlap trimming.** When a moving or resized region overlaps one boundary of a stationary region, the affected edge is trimmed while retaining its notes array and stored notes. Left trims advance `sourceOffsetTicks`; right trims shorten duration. Moving or resizing the overlapping region away does not automatically restore a trimmed boundary; manually extending either edge reveals its stored musical content. Regions on different tracks remain independent musical layers. Complete coverage, containment, splitting, and multiple movers competing to trim the same stationary region remain unresolved and are rejected with temporary feedback. Playback clips to these boundaries and future MIDI export should do the same.

**Implemented: selection-aware musical history.** Each project history entry stores before-and-after immutable project snapshots and, when bound to an editor, before-and-after editor snapshots. Undo restores the transaction's before project and selection; redo restores its after project and selection, including across successive transitions. Selection-only changes remain outside history, and selection remains outside the musical project model.

These interaction choices are intended to reduce repeated selection and editing actions, preserve spatial context during manipulation, make edits reversible and recoverable, preserve musical content unless destructive modification is explicit, and support direct manipulation alongside professional capabilities. These usability benefits are design hypotheses, not empirically validated findings.

Musical geometry takes precedence over decorative styling. Region start and end boundaries come from tick coordinates, with adjacent regions deriving their shared edge from the same tick-to-pixel conversion. Region borders and the highlighted leading edge stay inside the region's box. Visually emphasizing musically significant boundaries is an intentional design direction; the leading edge is intended to support visual hierarchy and directionality. These are design hypotheses, not empirically validated usability findings.

Integer musical coordinates and fractional presentation coordinates are compatible. Tick positions and durations remain integer domain values, while zoom and tick-to-pixel results may be fractional CSS pixels. Preserving these fractional coordinates avoids unnecessary rounding drift as the user zooms.

INTENT remains web-first while preserving the option of future desktop packaging through Electron, Tauri, or another suitable platform. Any future native audio engine should remain separate from the presentation layer. No desktop-specific infrastructure is introduced for the timeline foundation.

### Piano roll

Double-click a region or press Enter on its focused button. The bottom panel keeps the track and region IDs and resolves both against each project snapshot. Deletion unmounts the editor. Undo can reveal it again with fresh local selection. Panel height, scroll, zoom, snap, note IDs and gesture previews are transient UI state. Note shortcuts take precedence over arrangement shortcuts while the roll has focus.

The ruler starts at the visible region boundary. Display tick equals source tick minus the signed source offset. Negative source time is hatched and unavailable for drawing. Partially visible notes are clipped and locked until fully revealed. Hidden notes survive edits. Group movement and resizing clamp a shared delta. Duplication places a fresh copy after the selected span only if it fits. Pointer capture keeps the gesture mode stable. Release applies core operations in one store update. Escape, capture loss or a project change discards the preview.

DOM buttons give notes focus, accessible names and CSS interaction states. Sticky keyboard and ruler elements share one scroll surface with the grid. DOM cost grows with note count. Measure dense projects before considering Canvas, which would require separate hit testing and accessible controls. Editing has no playback dependency.

Browser acceptance: open a region, resize the panel and dock the inspector on either side. Check ruler and keyboard alignment after scrolling and zooming. Draw notes, Shift-click a group, drag in both dimensions and resize from the right. Check Escape restores the source and undo reverses each completed gesture once. Adjust velocity, duplicate, delete and redo. Trim across a note, extend again and confirm its full duration returns. Delete and restore the open region.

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

INTENT implements snapshot-based undo and redo using two LIFO (Last In, First Out) stacks of immutable transaction entries. Each entry contains before and after project snapshots and optional before and after editor snapshots. The current project snapshot represents the present state.

Successful editing operations preserve the transaction in the past stack and invalidate redo history.

Undo transfers the most recent entry to the future stack and restores its before project and editor snapshots. Redo transfers the entry back to the past stack and restores its after snapshots.

Failed operations, no-op edits, and unavailable undo or redo operations leave history unchanged.

Immutable project snapshots and structural sharing allow historical states to retain unchanged musical data by reference rather than duplicating entire projects.

History transitions are completed before subscribers are notified, ensuring that subscribers observe consistent project state and history availability.

Snapshot-based history was selected over inverse-command history to simplify implementation and restore exact previous project states without requiring inverse logic for every musical editing operation.

History is currently unlimited. Bounded history, memory management, and grouping continuous editing interactions into individual undoable actions are deferred until editor interaction patterns are established.

## State ownership

- Musical project state, editor selection, workspace configuration
  and audio processing have distinct responsibilities.
- Store selection using identifiers rather than musical object copies.
- Workspace preferences and ordinary selection changes do not
  create musical history entries.
- Preserve immutable project snapshots and structural sharing.
- Group related musical changes into atomic transactions.
- Keep transient interaction previews outside committed project state.

## Musical coordinates

- Musical timing uses integer ticks.
- Presentation coordinates may use fractional pixels.
- Rulers, grids and musical objects must share a coordinate origin.
- Zooming and workspace resizing must not modify musical data.
- Do not conceal coordinate inconsistencies using arbitrary offsets.

## Rendering and audio

- Keep musical operations independent of rendering technology.
- Prefer HTML/CSS, SVG or Canvas according to the actual workload.
- Introduce rendering optimizations based on measured performance.
- Keep real-time audio scheduling independent of React rendering.
- Preserve the ability to introduce alternative audio engines later.

## Architectural evolution

- Introduce abstractions when concrete requirements justify them.
- Preserve explicit ownership and dependency boundaries.
- Consider future collaboration without implementing speculative
  distributed infrastructure.
- Prefer incremental architectural evolution over premature frameworks.

### INTENT transport and playback

The app entry point owns one transport for the project store. The transport compiles immutable snapshots, schedules against the Web Audio clock and invalidates obsolete work on edits. React displays transport state and positions both playheads. Session mix levels, loop state, playback position and diagnostics stay outside project history. Each track routes its AudioWorklet synth through native gain and stereo pan into a shared master.

INTENT uses full-generation cancellation as the live-edit correctness boundary. It clears every track's queued work and fades sounding voices for 5 ms; unchanged sustains are also briefly faded and restarted. Selective invalidation could reduce that audible restart but adds score-to-voice dependency bookkeeping, so it is deferred until a correctness defect requires it. Voice stealing uses a short tail pool to soften slot replacement. Peak indicators expose possible full-scale sums without automatic compression or limiting, preserving the synthesized dynamics. Loop duration is rounded to an integer number of context frames once, so the bounded per-pass rounding error can accumulate against ideal musical time. Measurement details and counter lifetimes are recorded in [INTENT audio](AUDIO.md).

See [INTENT audio](AUDIO.md) for transport semantics, thread boundaries, recovery, instrument options and the browser verification procedure.

## Future architecture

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
