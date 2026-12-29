# Agent Guidelines

Bundle-specific rules for `@miorin/dsh-atlas-profile`, supplementing the enclosing workspace `AGENTS.md`,
`AGENTS.local.md`, `plugins/AGENTS.md`, and `.agents/skills/`.

## Documentation and locales

- Read [DESIGN.md](DESIGN.md) before changing product behavior, and index implementation notes
  and verification records in [docs/README.md](docs/README.md).

## Catalog snapshots

- Plugin metadata comes from each plugin's `package.json` (`name` only),
  `atlas/settings.json`, `locale/*.json`, and `icon.svg`.
  Compatible leaf versions are queried dynamically during install review rather than embedded in `catalog-data.ts`.
  `catalog.json` only lists the core and tweak packages this Profile release selects.
- After changing a selected plugin or `catalog.json`, regenerate from the workspace root
  with `node tools/dsh-release/cli.mts catalog` (or verify with `--check`) and commit `src/lib/catalog-data.ts`
  and `src/client/preset-icons.ts`.
