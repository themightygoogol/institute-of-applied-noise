# Working in the Institute of Applied Noise repository

Read [Architecture](docs/ARCHITECTURE.md) for current boundaries and [Roadmap](docs/ROADMAP.md) for proposed changes. Treat future paths as proposals until they exist. See [Vision](docs/VISION.md) for public naming and [Principles](docs/PRINCIPLES.md) for research and design standards.

## Protect MIDI Shift

- Inspect Git status and the affected files before editing. Preserve user changes, existing history and the `genre-changer-v1` tag. Keep moves separate from formatting and behavior changes.
- Preserve routes, public asset URLs, MIDI import and export, previews, transformation logs and saved libraries. Check the deployment origin and IndexedDB compatibility before changing hosting or storage.
- Make one reviewable change at a time. Capture current behavior before refactoring. Isolate intentional corrections with regression tests and explain any changed output.

## Engineering

- Keep musical algorithms independent of React, browser APIs and MIDI libraries. Pass explicit inputs and return testable data. Isolate file conversion, storage, playback and UI effects.
- Use strict TypeScript. Narrow unknown input, check bounds and document timing, channel and pitch-bend units. Avoid unchecked assertions and implicit conversions.
- Keep real-time audio local to the browser and scheduling independent of React renders and network requests.
- Provide keyboard access, visible focus, accessible names and alternatives to dragging. Check error recovery and interaction cost.
- Prefer existing tools and small modules. Introduce dependencies and shared abstractions only for demonstrated needs.
- Record experiment inputs, versions, seeds, methods and limitations. Label hypotheses and observations separately. Never infer causation from correlation alone.

## Verification

Run npm commands from the repository root. Use `npm ci`, `npm test`, `npm run lint`, and `npm run build`. App-specific scripts are available with npm workspace selection. Build output is written under `apps/midi-shift/dist/`.

Exercise affected workflows with bundled samples and report checks run, failures and unverified behavior. Never claim a deployment, test result or research finding without evidence.

## Agent Efficiency

- Inspect only files directly relevant to the current task.
- Do not repeat completed repository audits.
- Read additional documentation only when relevant.
- Avoid unnecessary planning and exploration.
- Do not spawn subagents unless explicitly requested.
- Prefer minimal, targeted changes.
- Run relevant tests rather than unrelated validation.
- Do not generate additional documentation unless requested.
- Keep progress updates and final summaries concise.
- Stop once the acceptance criteria are satisfied.
- Request clarification only when ambiguity materially affects implementation.

## Package Management

- This repository uses npm workspaces declared by the private root package.
- The root package-lock.json is the sole dependency lockfile.
- The MIDI Shift app is the @ian/midi-shift workspace at apps/midi-shift/.
- Run installs and scripts from the repository root unless using an explicit --workspace option.

## Runtime Environment

The standardized Node.js version is 22.24.0.

Before installing dependencies, running tests, linting,
type-checking, or building:

1. Run `node --version`.
2. If the version does not match `.nvmrc`, activate
   the correct version using the available version manager.
3. Verify the active Node version again.
4. If the required version cannot be activated, report
   the environment blocker before proceeding.

Do not silently run validation using an unsupported
Node.js version.

## Code Style and Formatting

- Follow the repository's Prettier configuration and established formatting conventions.
- Follow the Arrange–Act–Assert testing pattern without unnecessarily separating setup and execution.
- Group test declarations and operations together, leaving a blank line before assertions.
- Use additional whitespace to distinguish logical sections in complex tests.
- Avoid unnecessary intermediate variables and comments.
- Avoid unrelated formatting changes to existing files.
- Format newly created and modified source files before completing a task.
