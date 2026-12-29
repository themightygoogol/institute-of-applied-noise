# Engineering and research principles

## Preserve the musician’s work

Keep MIDI Shift usable throughout the migration. Treat access to saved files, familiar routes, playable previews and exported musical data as part of compatibility. Keep original input available for comparison. Explain destructive transformations before users rely on their output.

For example, the Drill pipeline removes all source percussion and adds closed hi-hats. A change that retains kicks may be musically useful, but it changes the arrangement. Review and test that decision separately from moving the generator.

## Keep responsibilities clear

- Write musical analysis and transformations as independently testable functions over explicit data. Inject or record sources of variation such as random seeds and clocks.
- Keep parsing, serialization, browser storage, UI state and audio scheduling at separate boundaries. Avoid exposing library-specific objects through the musical domain.
- Use strict TypeScript and validate external data at runtime. Name units explicitly. Distinguish seconds from ticks, zero-based channels from display numbers and normalized bends from raw MIDI integers.
- Extract a shared module when its responsibility is clear and it can be tested in isolation. Require a concrete use case before adding a package, framework or dependency. Consider maintenance, browser cost and ease of removal.

## Keep audio responsive

Run real-time processing and scheduling in the browser. Use the audio clock for playback. React can display transport state without driving musical timing. Keep network requests, storage and expensive analysis outside the time-critical path. Profile representative projects before adopting workers or specialized processing tools.

## Design for interaction and access

Start with a musical task and observe how people perform it. Give controls accessible names, visible focus and keyboard operation. Provide alternatives to dragging, color-only cues and motion-dependent feedback. Respect reduced-motion preferences and make errors recoverable.

Evaluate task completion, time, mistakes, recovery and perceived effort together. A shorter sequence can still be harder to discover or less precise. Include musicians with different experience levels and access needs.

## Research and evidence

State the question, comparison, expected outcome and evaluation method before interpreting results. The examples below are illustrative and report no completed study.

| Claim                 | Evidence standard                                                                                                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Hypothesis            | Make a testable prediction, such as whether a shortcut reduces time to audition an edit. Define what would count against it.                                                                           |
| Empirical observation | Report what was measured, for whom, under which conditions and with what uncertainty.                                                                                                                  |
| Correlation           | Describe an association, such as shortcut use varying with completion time. Consider experience and other confounders.                                                                                 |
| Causal conclusion     | Explain why the design supports attribution. For a workflow comparison, consider random assignment, order effects, practice and competing explanations. Limit conclusions to the supported conditions. |

For reproducibility, record the code revision, input provenance and permissions, selection criteria, environment and dependency versions, parameters, seeds, procedure, metrics and analysis steps. Include a rerun command, expected outputs or tolerances, limitations and negative results. Distinguish exploratory findings from planned tests.

Obtain consent before collecting participant data. Protect private projects and recordings. Share permitted fixtures or documented substitutes when source data cannot be redistributed.

## Change incrementally

Preserve Git ancestry and release tags. Establish regression examples before extraction, then compare results after each move. Separate relocation, dependency upgrades and algorithm changes so each can be reviewed and reverted independently. Document known defects and test their fixes explicitly. Keep a working deployment and a verified rollback path.
