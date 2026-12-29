# MIDI Shift baseline · IAN Phase 0

Recorded 2026-12-28. **At audit time, local build and lint passed.** Four bundled arrangements were exercised in Node. Browser acceptance, clean installation, live deployment and rollback remain unverified. These findings describe the pre-reconstruction audit state. Keep the [Phase 0 deployment gate](ROADMAP.md) open.

## Current history and baseline

The reconstructed baseline is commit `098813c3631e83990839949083db9a8b1e81f369`. The stable `genre-changer-v1` tag remains the preferred recovery ref; its tree is identical to the baseline tree. The original unrelated roots were consolidated into a linear history, preserving the initial commit, original author dates and equivalent source snapshots. The original pre-reconstruction history is preserved in an external Git bundle backup.

Check the current refs from the repository root with:

```sh
git status --short --branch
git log --oneline --parents --decorate -5
git rev-parse HEAD 'genre-changer-v1^{commit}' 098813c3631e83990839949083db9a8b1e81f369
```

## Audit-time repository state (historical)

The following references describe the repository before history reconstruction. The working tree was clean before the audit on `docs/establish-baseline`. HEAD, local `main`, cached `origin/main` and live GitHub `main` agreed at inspection time.

| Reference                        | Object ID                                  |
| -------------------------------- | ------------------------------------------ |
| HEAD and main                    | `462a2823104507f5e5cec07823ba3071fc5d6747` |
| Annotated tag `genre-changer-v1` | `495a3e3b496b9213075afb360ee3b74024ddface` |
| Commit referenced by the tag     | `ccc39ae0039230b30e1e8e56dde706866e432aeb` |

Fetch and push URL for `origin` is `https://github.com/themightygoogol/institute-of-applied-noise.git`. The first sandboxed lookup failed DNS resolution. A read-only retry reached GitHub and confirmed the tag object, its target and main. The separate tag object ID is expected for an annotated tag.

At audit time, the tagged commit followed merge `0b5f733`, which joined unrelated roots `1f80a47` and `8a6bf43`. HEAD added only AGENTS.md and four IAN documents. The frontend diff against the tag was empty. These are historical findings; the roots were later consolidated into the linear history described above.

## Audit-time local toolchain and scripts (historical)

Darwin arm64, Node.js **v23.7.0**, npm **10.9.2**. Checks used the existing `apps/midi-shift/node_modules`. No installation, upgrades or clean-environment test took place.

| Command in `apps/midi-shift/` | Result                                                                                                                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ls --depth=0`            | Listed all 19 direct packages without dependency diagnostics                                                                                |
| `npm run build`               | Exit 0. `tsc -b && vite build` completed with zero reported errors or warnings. Vite transformed 105 modules in a build reported as 520 ms. |
| `npm run lint`                | Exit 0. `eslint .` reported zero errors or warnings.                                                                                        |

Vite reported 0.65 kB HTML, 89.53 kB CSS, 331.76 kB JavaScript and a 2,707.51 kB walnut image. All 14 tracked public files matched their built copies byte for byte. The ignored build directory also contained local `.DS_Store` files at its root and under `sample-loops/`. Compare tracked assets separately from machine-specific output. Build products and TypeScript cache files are ignored.

**Compatibility risk.** Installed ESLint 10.4.0 declares Node `^20.19.0 || ^22.13.0 || >=24`. Node 23 falls outside this range despite the successful run. No engine warning appeared in these checks. Validate a supported runtime and clean lockfile install before pinning tools or changing CI.

### Configuration inspected

[package.json](../apps/midi-shift/package.json) defines a private ESM package named `frontend` at 0.0.0 with npm lockfile v3. The repository has no root manifest, workspace, pinned runtime or test script. Run npm commands inside `apps/midi-shift/`. The other scripts are `dev` (Vite) and `preview` (Vite preview).

| Group           | Installed direct versions                                                                                                                      |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime         | React and React DOM 19.2.6, react-router-dom 7.18.4, @tonejs/midi 2.0.28, tone 15.1.22, tailwindcss and @tailwindcss/vite 4.3.0                |
| Build and types | Vite 8.3.1, @vitejs/plugin-react 6.0.2, TypeScript 6.0.3, @types/node 24.12.4, @types/react 19.2.14, @types/react-dom 19.2.3                   |
| Lint            | ESLint 10.4.0, @eslint/js 10.0.1, typescript-eslint 8.59.3, eslint-plugin-react-hooks 7.1.1, eslint-plugin-react-refresh 0.5.2, globals 17.6.0 |

[TypeScript](../apps/midi-shift/tsconfig.json) references browser and Vite configuration projects. Both use ES2023, ESNext modules, bundler resolution, no emit, skipped library checking and unused-symbol checks. Strictness is implicit. Preserve separate browser and Node environments when sharing compiler defaults. [Vite](../apps/midi-shift/vite.config.ts) registers only React. [ESLint](../apps/midi-shift/eslint.config.js) applies TypeScript, hooks and refresh rules and ignores dist. No automated suite or CI workflow was found. The root README mentions FastAPI, but no backend is present.

## Executed MIDI checks and sample inventory

A one-off Node check transpiled the existing TypeScript in memory. It ran the parsing and serialization statements from [DrillPage](../apps/midi-shift/src/pages/DrillPage.tsx) outside React, using file bytes in place of browser file reads. It called [transformToDrillWithLog](../apps/midi-shift/src/music/transformDrill.ts) twice per sample, compared output tracks by deep equality and checked the input against a pre-run clone after the first call. All comparisons passed. Timestamps were outside the track comparison.

Each row represents a file under [public/samples](../apps/midi-shift/public/samples/). BPM is rounded for display. The key is the algorithm’s estimate. Counts are tracks / notes / bend events. All four runs chose zero-based source track 2 for bass.

| File                              | BPM | Key estimate | Parsed input | Transformed  | Export reparsed |
| --------------------------------- | --: | ------------ | ------------ | ------------ | --------------- |
| sample_bright_c_major.mid         | 140 | C major      | 4 / 171 / 0  | 4 / 132 / 28 | 4 / 132 / 28    |
| sample_drill_contrast_c_major.mid | 140 | C major      | 4 / 368 / 0  | 4 / 334 / 46 | 4 / 334 / 46    |
| sample_minimal_d_major.mid        | 138 | D major      | 3 / 63 / 0   | 4 / 122 / 29 | 4 / 122 / 29    |
| sample_spacious_g_major.mid       | 142 | G major      | 4 / 167 / 0  | 4 / 131 / 29 | 4 / 131 / 29    |

The check wrote MIDI bytes in memory and reparsed them with the same library. Matching counts cannot establish event timing, bend magnitude, independent DAW compatibility, musical quality or successful browser downloads. Preserve the unrounded parsed tempos for comparisons. Promote these checks to repeatable tests in Phase 1.

**Reproduced defect — pitch-bend loss.** With @tonejs/midi 2.0.28, create a track with a bend at tick 1 of raw value 4096, serialize and parse it. The parsed value was 0.5. Writing 0.5 unchanged into another track and repeating the round trip returned 0. The library normalizes on read and forwards the value on write. The page forwards imported values unchanged, while generated slides use raw integers. None of the four samples has input bends. Add separate imported and generated bend tests before extracting MIDI I/O. Check actual values and resets, beyond event counts.

## Static inspection and migration risks at audit time

The following findings describe code paths and predicted risks. No browser session, listening test or user storage operation was performed.

| Area               | Current code and implications                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Import             | [MidiLibrary](../apps/midi-shift/src/components/transformer/MidiLibrary.tsx) filters .mid and .midi filenames. DrillPage fetches built-in samples and reads user files as buffers. Sample errors have a UI path. The user-file load promise is discarded without a corresponding parse catch. A malformed file may persist and fail again.                                                                               |
| Parsing and export | Empty tracks are discarded. Notes use seconds and the first tempo defaults to 120 BPM if absent. Export constructs a new single-tempo file, `drill-transformed.mid`, with track names, channels, programs, notes and bends. Tempo maps, original tick resolution, meter and sustain controls are not preserved by this mapping. Keep representation changes separate from relocation.                                    |
| Analysis           | Pitch-class counts favor the tonic and exclude percussion. A tie with no pitched evidence yields C major. The lowest average pitched track wins bass selection, even a lone melody. These are heuristics. No dedicated melody classifier was found.                                                                                                                                                                      |
| Drill              | Stages are analysis, tonality, percussion, hats, bass, slides and output. Major thirds, sixths and sevenths are lowered for detected major material. All source percussion including kicks and snares is replaced by alternating eighth-note closed hats on MIDI channel 10. Seeded bass holds and slides retain the source program. Test extreme pitch bounds, channel sharing and the assumed two-semitone bend range. |
| UI and logs        | DrillPage combines I/O, React state and synchronous transformation with 450, 600 and 850 ms presentation delays. Full before/after snapshots increase memory use. [DetailsPanel](../apps/midi-shift/src/components/transformer/DetailsPanel.tsx) offers text and JSON logs. Preserve schema v1, stage IDs and track indices. Exclude generated timestamps from deterministic comparisons.                                |
| Playback           | [PlaybackPanel](../apps/midi-shift/src/components/transformer/PlaybackPanel.tsx) schedules oscillators and noise through Web Audio with master gain. It does not schedule pitch bends or faithfully reproduce instrument programs. Preview cannot validate slide export. Check stopping, switching and cleanup on long arrangements.                                                                                     |
| Storage            | [midiStorage](../apps/midi-shift/src/components/transformer/midiStorage.ts) stores File objects keyed by ID in IndexedDB `midi-shift`, store `midi-library`, version 1. Optimistic updates and console-only persistence errors can leave the UI inconsistent after reload. Preserve scheme, host, port and schema. A different origin cannot directly read the original library.                                         |

## Remaining asset inventory and provenance

Paths below are relative to [frontend/public](../apps/midi-shift/public/). Loop names and creator handles come from [VinylGenreSelector](../apps/midi-shift/src/components/VinylGenreSelector.tsx). [LoopPreviewCredit](../apps/midi-shift/src/components/home/LoopPreviewCredit.tsx) links the filename to the [source map](../apps/midi-shift/src/components/home/genreLoopSources.ts). These are recorded attributions only.

| WAV under `sample-loops/`                  | Recorded Looperman ID | JPEG under `sample-images/` |
| ------------------------------------------ | --------------------- | --------------------------- |
| drill loop sample - EternalProductions.wav | 392454                | drill-sample-image.jpg      |
| heavy metal loop sample - pnnywze.wav      | 433666                | metal-sample-image.jpg      |
| house loop sample - iosdaw.wav             | 428755                | house-sample-image.jpg      |
| lo-fi loop sample - prodessential.wav      | 427853                | lofi-sample-image.jpg       |

The two public icons are `vinyl-favicon.png` and `volume-icon.png`. A separate source asset, `apps/midi-shift/src/assets/home-dark-walnut.png`, is bundled with a hashed name. The loop credits do not establish image provenance.

No repository license, asset permission records or explicit creator credits for the MIDI and images were located. A MIDI metadata check found no copyrightNotice events in the four samples. Source pages and redistribution rights have not been verified. Record authorship, terms and permitted uses before reusing these assets across IAN products.

## Deployment inspection and recovery

[BrowserRouter](../apps/midi-shift/src/App.tsx) uses root routes. Vite has no custom base or output override. The favicon, samples, images and loops use root-relative URLs. A subpath move risks broken links. Direct route refreshes require host fallback to index.html while preserving asset responses. The observed local build output is `apps/midi-shift/dist/`.

No tracked provider configuration, SPA rewrite file, container definition or deployment workflow was found. GitHub main does not establish which revision is deployed. Before changing build roots, record the provider, deployed SHA and artifact ID, production branch, domain and origin, runtime, install and build commands, working directory, output path, environment requirements and rewrite rules. Verify rollback access and a preview against those settings.

### Recovery procedure for a future operator

1. Preserve local changes and existing refs. Verify that the `genre-changer-v1` tree matches baseline commit `098813c3631e83990839949083db9a8b1e81f369`. For isolated source recovery from the repository root, use `git worktree add --detach ../midi-shift-recovery genre-changer-v1` with an unused destination. This baseline predates IAN documentation.
2. In the isolated worktree’s `apps/midi-shift/`, once installation is authorized, restore dependencies with `npm ci` using a validated runtime. Run `npm run build`, `npm run lint` and `npm run preview`. Compare results and complete the checklist. A new worktree does not include ignored dependencies.
3. For a production incident, prefer the host’s previously verified successful artifact and settings. Confirm its deployed SHA first. If rebuilding is necessary, stage the verified deployment revision and validate before promotion. Keep the same origin and database identifiers. Never clear site data as a rollback step.
4. Recheck deep links, assets, existing library access and export on the original origin. Record the restored revision and results. Source rollback alone cannot recover deleted browser data.

These recovery instructions were not executed. No provider-specific rollback has been confirmed.

## Manual regression checklist — pending

Use a dedicated test profile and disposable files. Record revision, browser/version, OS, exact origin, sample, expected and actual result, console/network errors and pass/fail for each run. Repeat against the migration candidate. Test persistence across builds on the same origin and profile.

- [ ] Load `/`, select each genre and check artwork, loop audio, volume and credit links. Check navigation back home.
- [ ] Open and refresh `/transform/drill`. Confirm `/transform/house`, `/transform/lofi` and `/transform/metal` show placeholders. Check for asset 404s.
- [ ] Load each built-in sample. Compare tempo, track and note counts with the table. Switch samples and check that previous results clear.
- [ ] Import disposable .mid and .midi files. Exercise selection and dragging, reload and reopen a saved file. Delete only a test entry and verify deletion after reload.
- [ ] Transform each sample twice. Compare keys, bass index, generated hats, removal of source percussion, stage order and output counts. Check that the original remains available.
- [ ] Compare original and transformed previews. Change volume, stop, restart, switch arrangements and navigate away. Listen for overlapping or lingering audio.
- [ ] Download MIDI and both log formats. Check filenames, schema, snapshots and counts. Reopen MIDI in an independent reader and inspect notes, programs, channels, tempo, bend values and resets.
- [ ] Characterize malformed, empty, percussion-only, melody-only, multi-tempo, sustain, input-bend and large files. Record known losses separately from new regressions. Check recovery after failed loads.
- [ ] Simulate denied storage and unavailable sample assets in the test profile. Compare visible errors with actual persisted state.
- [ ] Check keyboard-only operation, alternatives to dragging, focus visibility, accessible labels, reduced motion and narrow layouts. Record barriers.
- [ ] Before promotion, verify preview deployment paths and rewrites. After an authorized release or rollback, confirm previously saved test files remain available at the original origin.
