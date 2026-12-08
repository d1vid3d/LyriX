## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

Rules:
- Use `graphify query "<question>"` for structural questions (where something lives, what imports what, how modules relate) when graphify-out/graph.json exists. Put this rule in every subagent prompt that explores code. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts.
- If the user named the file or the routing table points to it, read that file directly. Graphify is for not knowing where something is, not a required first step for every edit.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- Run `graphify update .` only after adding, removing, or renaming a module, or changing imports. Value, CSS, documentation, and configuration changes do not change the AST graph.
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.

# Agent workflow (mandatory)

## Before starting
1. Read specs/TechnicalSpecs.md (the index) and the invariants in it.
2. Route to the owning spec with the table and read only that spec. Load a second spec only when a second routing row applies.
3. Classify the change with the table below and state the class before editing.
4. Use graphify for structural questions; do not guess from filenames.

## Change classes

The fast gate is required for every change:

`npm run verify:fast` (format check, lint, both typechecks, unit tests)

| Class | Use when | Then run |
| --- | --- | --- |
| Cosmetic | A local value with no test assertion and no geometry impact: one component's color, spacing, radius, type size, icon swap, or unasserted copy. No DOM structure, breakpoints, class names consumed by JS, logic, IPC, types, or persisted data. | Run `npm run test:e2e:visual` when the visual suite covers the area. Otherwise capture a screenshot or ask the user to eyeball it. No separate build or Tier 1. |
| Logic | Pure model, parser, validator, or controller logic with unit coverage. No DOM, IPC, shared types, persistence, or security change. | `npm run build`. Add or update unit tests for the changed behavior (`verify:fast` runs them). |
| UI | Renderer DOM or controller wiring, keyboard/ARIA behavior, asserted copy, a shared token, a layout/geometry value, or any value a test asserts. One surface. No IPC, shared types, persistence, or security change. | `npm run test:e2e` (it builds). Run `npm run test:e2e:visual` when appearance also changed. |
| Contract | IPC/preload/shared types, persistence, scanning, media protocol, settings schema, security invariants, new/moved/removed module, cross-module refactor, toolchain, CI, verification scripts, or dependencies. | `npm run verify:strict` (fast gate, build, Tier 1, and Tier 2). Run the visual suite if UI changed. Update the routing table and run `graphify update .` when modules moved. |

Rules:
- If a change spans classes, use the highest class. If you are unsure, go up one class.
- Run the cheapest suite that can observe the change. Unit tests cover pure logic; Tier 1 covers UI wiring and app flows; Tier 2 covers lifecycle, relaunch, persistence, and virtualization.
- Do not run checks outside the row unless you can name the failure mode they catch.
- If the diff grows past its class, stop and re-classify before continuing.
- Stop when the row passes and the diff matches the request. Do not add speculative tests, spec edits, or refactors.

## While working
- Respect the invariants in the index. If a change would violate one, stop and ask instead of working around it.
- Keep modules small and single-purpose. Do not grow existing files into monoliths; add a new module instead.
- Pure logic stays DOM-free and gets unit tests.

## Specs
- Behavior, contracts, flows, and invariants: update the one owning spec in the same change.
- Value-only cosmetic changes: do not edit a spec. Specs own rules and contracts; source owns exact cosmetic values. Exception: the value is an asserted contract, or the rule itself changed.
- Module added, moved, or removed: update the routing table.
- Volatile numbers (test counts, file counts) belong only in specs/testing-and-verification.md.

## Manual checks
Manual checks are for surfaces the CDP suites cannot drive: media keys, native dialogs, packaging, and OS integration. Do not repeat flows that a suite already covers by hand.

## Issue tracking (Linear, on demand)

Linear is connected through MCP, but it is not part of the default loop. Use it only when the user's
current request asks for an issue action. Do not poll, list, triage, or sync issues in the background.

Triggers: "make/create/file a ticket", "read/look at LIN-123", "status of LIN-123",
"comment on/update/close LIN-123", "link this to LIN-123", "search Linear for X".

Rules:
- Do not create tickets from TODOs, incidental bugs, or completed work unless the user asks.
- Linear is not part of the definition of done. A change is complete without a ticket unless the user asked for one.
- If the Linear tools are unavailable in the current harness, say so and continue the code task. Never invent ticket data.

Creating a ticket:
- Check for an existing match with `list_issues` first when the request is to file a ticket.
- Use `save_issue` without `id`. `team` is required; use the team the user named, or resolve it with `list_teams` when one choice is obvious. If it is still ambiguous, ask instead of guessing.
- Write a short title, the problem and context, the expected outcome, and acceptance criteria. Include repo-relative paths and the change class when they are known.
- Do not include secrets, tokens, absolute local paths, or full logs.

Reading a ticket:
- Use `get_issue` for the description and `list_comments` for discussion.
- Summarize the request, constraints, and acceptance criteria. Do not start implementing unless the user asked for that too.
- When the ticket is the task, follow the normal change-class workflow and include the issue ID in the handoff.

Updating a ticket:
- Only when the user asks. Use `save_issue` with `id` for fields and `save_comment` for discussion.
- Do not change status, assignee, priority, or labels unless the user explicitly asks.

Linking work:
- Use the human-readable identifier (`LIN-123`) in the handoff. Add it to a commit message only when the user asks.
- Do not add Linear links to code, specs, or docs unless the user asks.

## Handing work back
Report: the change class, what changed, the owning spec (or "none: cosmetic"), the commands you ran, the checks you skipped and why, anything you could not verify, and any spec/code mismatch you noticed. Never claim a check passed without running it.
