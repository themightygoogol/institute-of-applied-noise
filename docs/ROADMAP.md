# Roadmap

MIDI Shift is the working prototype. The [architecture audit baseline](ARCHITECTURE.md) is `098813c3631e83990839949083db9a8b1e81f369`. The stable `genre-changer-v1` tag is the preferred recovery ref and has the same tree. The original unrelated roots were consolidated into linear history, preserving the initial commit, original author dates and equivalent source snapshots. The original history is preserved in an external Git bundle backup. The work below is proposed. Phases describe dependencies and acceptance checks, without release dates.

## 0. Confirm the baseline

- Verify that the `genre-changer-v1` tree matches the documented baseline tree and inspect current branch ancestry.
- Record Node and npm versions, build and lint results, hosting root, install and build commands, output path, production branch, origin and SPA rewrites.
- Inventory bundled asset provenance and permissions. Document manual smoke checks and how to redeploy the known working revision.

**Ready when** the current application can be reproduced, deployment settings are known and rollback is documented.

## 1. Capture behavior before moving code

- Add focused unit and integration tests, initially considering Vitest. Compare structured results for all four bundled samples, excluding volatile timestamps. Check input immutability, deterministic output, pitches, velocities, durations and stage order.
- Cover empty, percussion-only, single-track, malformed and multi-tempo inputs. Record existing limitations. Add separate cases for imported and generated bends.
- Automate browser checks for import, library restoration, sample loading, transformation, playback controls, MIDI and log downloads, deletion and deep links. Consider Playwright. Include keyboard operation and a manual listening check.
- Run build, lint and tests in CI. Record known failures separately from expected musical behavior.

**Ready when** regression checks can detect changes in musical results and critical user workflows.

## 2. Introduce npm workspaces in place — complete

Registered `apps/midi-shift/` as the first workspace. Add root commands and ignore rules, pin compatible tooling and consolidate the npm lockfile. Review resolution changes. Keep dependency upgrades separate.

**Ready when** a clean root install, application build, regression suite and preview deployment succeed with the existing application path.

## 3. Move MIDI Shift — complete

Relocated the app to `apps/midi-shift/` in a dedicated move. Update workspace references and coordinate host settings before production promotion. Keep the previous deployment available.

**Ready when** the preview serves assets and direct routes, the production origin and IndexedDB identifiers are preserved, previously saved files remain accessible on the original origin and Git history is traceable. Roll back the deployment if compatibility checks fail.

## 4. Extract reusable TypeScript

Move domain types, utilities, analysis, generators, transformations and logs into `@ian/music-core` in small steps. Extract parsing and serialization into `@ian/midi-io`. Leave browser downloads, storage and application state in MIDI Shift.

**Ready when** core tests run without React or DOM APIs, the app uses public package exports and baseline outputs still match.

## 5. Correct fidelity and reliability issues

Address the pitch-bend discrepancy in an isolated change. Verify exported events by reparsing bytes. Prioritize explicit import errors, storage failure recovery and range checks. Define tempo-map and controller preservation requirements before expanding the data model. Profile large files and log memory use before optimizing.

**Ready when** each intentional behavior change has a focused regression test, documented compatibility impact and a passing application check.

## 6. Establish the research and public platform

Introduce the IAN site and Department of Music tooling as independent projects when needed. Start with a reproducible comparison of a current heuristic against an alternative. Record permissions, methods, uncertainty and limitations under the [research principles](PRINCIPLES.md#research-and-evidence).

**Ready when** another contributor can reproduce the comparison and the public description distinguishes evidence from hypotheses.

## 7. Prototype INTENT

Observe musicians completing a defined editing task in existing DAWs. Prototype importing MIDI, selecting and editing notes, auditioning changes, undoing edits, applying a shared transformation and exporting. Compare completion, precision, effort and recovery across iterations.

**Ready when** the workflow can be evaluated end to end, including keyboard access and browser-local playback. Use findings to define the scope of INTENT.01. Professional desktop parity and removing financial barriers remain long-term ambitions.

## 8. Add services only when justified

Evaluate ASP.NET Core when a concrete feature requires shared state, such as optional project synchronization. Specify data ownership, offline behavior, failure recovery and API compatibility first.

**Ready when** the feature warrants operating a service and its unavailability leaves local editing and playback usable.
