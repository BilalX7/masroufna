# Issue tracker

Issues and specs for this repo live as Markdown files under `.scratch/`.

## Conventions

- Use one directory per feature at `.scratch/<feature-slug>/`.
- Put the spec in `.scratch/<feature-slug>/spec.md`.
- Put each implementation ticket in its own file at `.scratch/<feature-slug>/issues/<NN>-<slug>.md`. Number tickets from `01`.
- Record triage state in a `Status:` line near the top of each issue. Use the strings in `triage-labels.md`.
- Append comments and conversation history under `## Comments` at the bottom.

## Publish or fetch a ticket

- To publish, write the file at the path for its type and create the parent directory as needed.
- To fetch, read the referenced file. If the user gives a ticket number, resolve it within the relevant feature directory.

## Wayfinding operations

- Keep the map in `.scratch/<effort>/map.md` with Notes, Decisions-so-far, and Fog sections.
- Put each child ticket in `.scratch/<effort>/issues/<NN>-<slug>.md`, numbered from `01`. Put the question in the body and use `Type:` for `research`, `prototype`, `grilling`, or `task`.
- Record dependencies as `Blocked by: NN, NN`. A child is unblocked when all listed tickets have `Status: resolved`.
- Pick the lowest-numbered open, unblocked, unclaimed child. Set `Status: claimed` and save before starting.
- To resolve a child, append the answer under `## Answer`, set `Status: resolved`, and add a summary and link to Decisions-so-far in the map.
