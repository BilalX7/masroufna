## Agent skills

### Issue tracker

Issues and specs live under `.scratch/`. For publishing, fetching, or updating tickets, read `docs/agents/issue-tracker.md`.

### Triage labels

Triage uses the five default labels. For assigning or interpreting a ticket's `Status:` value, read `docs/agents/triage-labels.md`.

### Domain docs

This repo uses a single-context layout. Before exploring the codebase, read `docs/agents/domain.md`.

### Ticket learning notes

After each ticket is complete and reviewed, save a learning note for the user at `docs/tickets/<feature-slug>/<NN>-<short-title>.md`. Use the feature slug from the issue tracker and add the note to the [ticket notes index](docs/tickets/README.md). Follow the [Ticket 01 example](docs/tickets/expense-entry/01-open-and-record-expense.md) and use the ticket's diff, commits, spec, and relevant ADRs. Mark undocumented rationale as `reason not recorded` or `inferred`.

### Lovable Design Reference

The approved Lovable prototype is Masroufna's permanent source of truth for visual design. Its source code lives in `docs/design/lovable-reference/`, and the [published prototype](https://masroufna.lovable.app/) provides an interactive reference.

This directory is a read-only design reference, not part of the production application.

- Never modify files inside this directory.
- Never import production components directly from this directory.
- Never initiate a full frontend migration.
- Before implementing UI for an approved feature, consult `docs/design/DESIGN_HANDOFF.md`, the relevant files in `docs/design/lovable-reference/`, and the matching screenshots in `docs/design/screenshots/`. Use the published prototype to inspect interactions and responsive states as needed.
- Match the approved reference for visual identity, layout, typography, colors, spacing, component styling, responsive behavior, and in-scope interactions.
- Use the Masroufna logo in `assets/brand/masroufna-logo.png` as the production brand asset. Follow the production action feedback requirements in `docs/design/DESIGN_HANDOFF.md` for success, failure, and warning states.
- Selectively reuse or adapt visual components that fit the production architecture. Add shared design tokens and reusable components incrementally as the approved feature requires them.
- Follow the existing requirements, domain model, architectural decisions, and tests for functionality. Treat prototype business logic, mock data, authentication, backend logic, and simulated AI as illustrative. Discuss any conflict between the functional requirements and the reference design with the user before deciding how to proceed.
- Preserve the existing Matt Pocock skills-based workflow for requirements clarification, planning, architecture, implementation, testing, review, and refactoring. Implement only the current, explicitly approved feature and follow the existing roadmap.
- Before calling the UI work complete, compare the rendered implementation with the relevant reference screenshots. Check responsive behavior and interaction states against the handoff and prototype where screenshots lack coverage.
