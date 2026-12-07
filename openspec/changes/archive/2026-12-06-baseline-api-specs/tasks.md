# Tasks

## 1. Project setup

- [x] 1.1 Replace the example in `openspec/config.yaml` with project context and rules for proposals, specs, designs, tasks and archiving. Verify `openspec instructions proposal --change baseline-api-specs` prints the context without a parse warning.
- [x] 1.2 Add `AGENTS.md` with the commit convention and the OpenSpec section, and a `CLAUDE.md` that points to it.

## 2. Baseline specs

- [x] 2.1 Write the 14 capability specs listed in proposal.md from the code and tests at 2c6e3ed, with exact values, status codes and error messages.
- [x] 2.2 Record each suspected bug found while reading in design.md instead of fixing it.

## 3. Verification

- [x] 3.1 Run `openspec validate baseline-api-specs --strict` and confirm it passes.
- [x] 3.2 Archive the change with `openspec archive baseline-api-specs -y` and confirm `openspec validate --all --strict` passes on the resulting `openspec/specs/`.
