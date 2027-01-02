# Working in the Institute of Applied Noise repository

Read [Architecture](docs/ARCHITECTURE.md) for current boundaries and [Roadmap](docs/ROADMAP.md) for proposed changes. Treat future paths as proposals until they exist. See [Vision](docs/VISION.md) for public naming, [Principles](docs/PRINCIPLES.md) for research standards, and [Design Principles](docs/DESIGN-PRINCIPLES.md) for reusable product and interface decisions.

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

Use the Node.js version specified in `.nvmrc`.

Before dependency installation or validation, verify
the active version using `node --version`.

If the version differs, initialize nvm and run
`nvm use` from the repository root.

If another Node installation takes precedence,
explicitly prepend the required nvm installation's
bin directory to PATH and verify again.

Shell invocations may not preserve environment
changes. Repeat activation when necessary.

Runtime mismatches must not prevent source editing.
If activation ultimately fails, complete the
implementation and report validation as blocked.

Do not run validation using an unsupported version.

## Code Style and Formatting

- Follow the repository's Prettier configuration and established formatting conventions.
- Follow the Arrange–Act–Assert testing pattern without unnecessarily separating setup and execution.
- Group test declarations and operations together, leaving a blank line before assertions.
- Use additional whitespace to distinguish logical sections in complex tests.
- Avoid unnecessary intermediate variables and comments.
- Avoid unrelated formatting changes to existing files.
- Format newly created and modified source files before completing a task.

### Readability and logical spacing

Prettier compliance is the minimum formatting standard, not a substitute for readable code organization.

- Separate distinct logical operations with blank lines.
- Separate guard clauses from subsequent operations.
- Separate independent conditional and iteration blocks.
- Leave blank lines between methods, constructors,
  functions and independent type declarations.
- Use braces for conditional and iteration bodies,
  including single-statement bodies.
- Avoid nested single-line control flow.
- Avoid chained assignments.
- Prefer descriptive variable names over unnecessary
  abbreviations.
- Separate CSS rule sets with blank lines.
- Group related CSS properties logically, separating
  distinct property groups where helpful.
- Keep related declarations and operations together.
- Do not insert blank lines mechanically between
  every statement.
- Prioritize readability and maintainability over
  minimizing source line count.

## UI implementation requirements

- Preserve visual hierarchy across resting, hover, focus, selected, and active interaction states.
- Preserve spatial correspondence, musical geometry, and layout invariants through scrolling, zooming, docking, and resizing.
- Keep cursors, hover feedback, and hit targets in agreement; provide accessible names, keyboard focus, and practical keyboard access.
- Use consistent contextual tooltips for explanations and immediate live feedback for active operations; reset unintended native browser styling.
- Include observable browser acceptance criteria and do not redesign unrelated interface elements.

## Implementation workflow

- Work autonomously through routine implementation decisions.
- Stop only for significant architectural decisions, conflicting
  requirements, new dependencies or genuine blockers.
- Inspect relevant files rather than repeatedly auditing the repository.
- Preserve existing uncommitted work.
- Reuse established components, utilities and patterns.
- Avoid speculative abstractions and unrelated refactoring.
- Prefer complete, usable features over infrastructure-only milestones.
- Run targeted tests during development and full repository
  validation once implementation is complete.
- Verify the pinned Node version before validation.
- Do not commit or push without explicit authorization.

## Documentation and reporting

- Document significant architectural and interaction decisions.
- Explain alternatives considered, trade-offs and future implications.
- Distinguish established research from unvalidated design hypotheses.
- Do not duplicate documentation unnecessarily.
- Report changed functionality, validation results, limitations
  and necessary manual verification steps.
- Keep implementation reports concise.
