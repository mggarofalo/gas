# AGENTS.md

Gas Tracker records fuel fill-ups, derives fuel economy, and syncs with YNAB and Paperless-ngx. The design docs are in `docs/design/`; the behaviour specs are in `openspec/specs/`.

## Commits and pull requests

Commit messages and PR titles use [Conventional Commits](https://www.conventionalcommits.org/). release-please computes each release version from them. PRs target `main` and are squash-merged.

## OpenSpec

Specs live in `openspec/specs/<capability>/spec.md`; proposed changes in `openspec/changes/<change>/`. `openspec/config.yaml` holds the rules every change follows. The OpenSpec skills (`/openspec-propose`, `/openspec-apply-change`, `/openspec-archive-change`, …) are in `.claude/skills/` and `.agents/skills/`; the `openspec` CLI does the same from a shell.

- **Spec before code.** A `feat` or `fix` issue that changes behaviour starts with an OpenSpec change (proposal, delta specs, design if needed, tasks) committed on the issue branch before the implementation. Pure refactoring, docs, tooling, CI and dependency bumps don't need one.
- **Naming.** One change per Plane issue, named `gas-<n>-<slug>` (e.g. `gas-42-export-csv`), matching the branch `<type>/gas-<n>-<slug>` so change, branch and PR line up.
- **Validate.** `openspec validate <change> --strict` passes before the PR is opened.
- **Archive on the branch.** When every task is done, run `openspec archive <change> -y` as the last commit on the implementing branch, before the squash-merge, so code and specs land in one commit. Never archive in a separate PR after merge.
