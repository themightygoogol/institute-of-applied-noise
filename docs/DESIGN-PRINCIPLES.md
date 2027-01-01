# Design Principles

These principles guide interfaces that connect musical research and practice. They are design commitments and hypotheses; anticipated usability benefits are not empirical findings unless supported by separately documented research.

## Learning in the creative workflow

- Make musical knowledge accessible without sacrificing professional depth.
- Integrate learning into creative workflows, where ideas can be applied to current material.
- Show contextual information when useful and remove it when it is no longer relevant.
- Prefer recognition over unnecessary memorization through clear labels, consistent visual encoding, and curated choices.
- Avoid permanent instructional clutter and keep producers' workflows unobstructed.

## Spatial correspondence and layout stability

- Preserve spatial context during manipulation with stable geometry and temporary previews.
- Keep rulers, grids, regions, and interaction previews on one musical coordinate origin across scrolling, zooming, docking, and panel resizing.
- Keep layout stable as context changes. Inspector contents may follow track or region selection without opening a hidden panel or changing workspace dimensions.
- Preserve musical geometry independently of decorative styling. Borders, focus, selection, and hover must not move musical edges or alter coordinates.
- Keep panel layout preferences separate from musical projects, selection, history, and audio processing. Make the trade-off between dedicated panel space and arrangement visibility user-controlled.

## Predictable and reversible interaction

- Prefer direct manipulation with a temporary preview and one immutable, undoable commit per completed gesture.
- Preserve the original spatial reference while moving objects, and communicate displacement, duration, and position in musical units.
- Make Escape and pointer cancellation discard an unfinished gesture without changing musical state or history.
- Make editing reversible and recoverable. Prefer non-destructive edits that retain musical content unless destructive modification is explicit.
- Make the cursor, hover feedback, and actual hit target agree. Use forgiving targets, consistent CSS-pixel sizing across zoom levels, deterministic narrow-target behavior, and lock the chosen operation once a gesture begins.
- Consider Fitts's law when sizing targets; any expected reduction in precision demand is a hypothesis until validated.
- Apply equivalent interaction rules in both directions and avoid unexpectedly modifying unrelated objects.

## Contextual feedback and visual emphasis

- Use one interaction hierarchy: quiet at rest, clearer on hover, visible on keyboard focus, persistent for selection, and explicit during an active operation.
- Use delayed, compact tooltips for short explanations. Use immediate live feedback for displacement, duration, overlap, and other changing operation details.
- Dismiss ordinary tooltips during direct manipulation and remove temporary feedback when the operation ends.
- Use consistent visual encoding for instrument identity and selection. Selection must remain distinguishable independently of hue.
- Maintain readable contrast and preserve highlighted region beginnings.
- Use curated choices when unrestricted configuration adds unnecessary complexity.

## Accessible presentation

- Maintain visible keyboard focus, native interactive semantics, accessible names, and keyboard access to practical actions.
- Support platform-appropriate keyboard modifiers without overriding browser shortcuts outside the relevant editor context or intercepting shortcuts while users type.
- Preserve the user's point of interest during zoom. Pointer zoom should remain centred under the pointer where scroll bounds permit; keyboard zoom should use the visible timeline centre.
- Define default, hover, focus, selected, active, preview, invalid, disabled, and cancelled states where applicable.
- Preserve established visual hierarchy and design conventions unless a change is explicitly justified.

## Extensibility without speculative abstraction

- Keep persistent configuration and editing tools in dedicated, configurable panels. Reserve floating UI for temporary context.
- Extend stable identities, immutable musical operations, and explicit ownership at their existing boundaries so inspectors, shortcuts, menus, and future computational tools can share behavior.
- Add model fields and abstractions only when concrete musical requirements need them. Do not predeclare speculative fields or build generic infrastructure for hypothetical tools.
- Consider future collaboration and alternative rendering or audio approaches without introducing speculative distributed or platform-specific infrastructure.

The intended benefits include reducing repeated actions, helping users learn in context, preserving orientation, and making mistakes easier to recover from. These remain hypotheses until evaluated with appropriate usability research.
