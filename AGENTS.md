# Lighthouse contributor and adopter entrypoint

Lighthouse is the juangcarmona engineering baseline. Start with [the harness package guide](src/packages/cli/README.md). For a backend, read [the .NET profile](src/dotnet/profile/README.md), then its architecture, use-case and guardrail contracts. For interface work, read the UI package's [design guide](src/packages/ui/DESIGN.md).

For delivery, labels or GitHub workflows, read [the SDLC delivery guide](src/packages/sdlc/README.md) first. Confirm the installed package version, workflow source pin and current branch before describing deployed behavior.

Keep implementation under `src/`, including packages and examples. Package documentation stays with its owning package; repository documentation belongs under `docs/`; repository automation stays in the conventional `scripts/` root. Root-level tool directories (`.agents/`, `.github/`, `.product/`, `.vscode/`, `openspec/`) and package entrypoint metadata are integration contracts; do not relocate them without checking their owning tool. The optional .NET profile and its guidance are scoped under `src/dotnet/` and do not make the repository a root-level .NET solution.

- For human explanations, agent instructions or UI/visual changes, read [the audience policy and offline reviews](src/packages/sdlc/skills/audience-guidance/SKILL.md): use the packaged `write-like-human` for human prose, `write-for-llms` for agent instructions, and `design-interfaces` for interface work under the accepted UI contract. Preserve evidence and authority.

- For implementation, design and review, select the packaged `write-maintainable-code`, `design-software`, `design-architecture`, `review-pr` and `verify-change` methods according to the task. Commands compose skills and retain their existing contracts.

- Keep documentation concise, original and consistent with executable examples.
- Keep client, downstream client and employer project identities, repository paths, domains, assets and source provenance outside this repository. General engineering patterns may be documented without attribution to those sources.
- Product decisions belong to the product; record exceptions instead of silently universalizing a convention.
- ProductShape and ArcShape retain their own installation and managed-file ownership. Adopters operate their own factories; Lighthouse defines the adoptable baseline.
- Run `npm run verify` for repository checks, `npm run verify:dotnet` for backend changes and `npm run test:visual` for changes to themes or the visual gallery. `npm run verify:all` runs all three.
- Run `npm run markdownlint` for Markdown checks. Keep each logical prose paragraph on one source line; do not hard-wrap prose at a fixed column. Provider-owned generated Markdown is excluded by `.markdownlint-cli2.jsonc` and must be changed through its owning tool.
- Edit generated projections through their source and verify drift. Changes to theme tokens require light/dark, contrast, keyboard and narrow-viewport checks.
- A workflow failure fails a check. Only configured hosting rules make that check mandatory for merge; never assume branch protection is active.
