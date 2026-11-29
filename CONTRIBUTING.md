# Contributing

Start with the [Windows setup](README.md#set-up-development). Use separate worktrees for independent changes and run the [isolated Electron tests](docs/development.md#parallel-worktrees) from the checkout you changed.

## Branches and review

The app is under development. Promote every change merged into `nightly` to the default branch, `master`, by pull request. Get the user's explicit approval before merging the promotion. See the [development branch policy](AGENTS.md) for when this changes.

Create a dedicated branch from the latest `origin/nightly` for each feature or fix and open one GitHub pull request into `nightly`. Merge after required checks and reviews pass unless the requester asks you to hold it. See [agent instructions](AGENTS.md#git) for held merges, local installs, and nightly releases.

Explain what changed and record the commands and scenarios you verified in the pull request. For visible changes, include English and Arabic screenshots using synthetic records. For scanner changes, say whether you tested with the simulated scanner or the physical reader.

## Before publishing

Follow the [security checks](AGENTS.md#security-before-committing-or-pushing) for lint, dependency audit, and history scanning. Use a [filtered publication clone](README.md#prepare-a-public-source-copy) to publish. Keep credentials, real roster or attendance data, fingerprint templates, and vendor binaries out of commits and review evidence.

Use the [UI design and verification guide](docs/development.md#ui-design) for renderer changes and the [scanner contract](scanner/AGENTS.md) for capture and matching changes.
