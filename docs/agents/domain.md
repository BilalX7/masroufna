# Domain docs

This repo uses a single-context layout. The glossary lives at the root in `GLOSSARY.md`. Architecture decision records live in `docs/adr/`.

## Before exploring the codebase

1. Read the root `GLOSSARY.md` if it exists.
2. Read the ADRs in `docs/adr/` that touch the area you are working in.

If either location is absent, proceed silently. The `domain-modeling` skill creates these docs when terms or decisions are settled.

## Use domain vocabulary

Use the glossary's terms in issues, proposals, hypotheses, and tests. If a term is missing, check existing project usage and note any genuine gap for `domain-modeling`.

## Flag ADR conflicts

If a proposal conflicts with an ADR, identify the ADR and explain why the decision may need to be revisited.
