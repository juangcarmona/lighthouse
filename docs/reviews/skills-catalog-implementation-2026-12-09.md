# Skill catalog implementation evidence

The candidate prepares CLI 0.15.0 and SDLC 0.32.0. It vendors 18 methods and 70 upstream resources at `9e712556cf157527961038f8962f81e909df1c44`, including `design-architecture` 0.1.3. The [catalog comparison](skills-catalog-2026-12-09.md) records the selection, overlaps and command boundaries; the [upgrade guide](../../src/packages/cli/upgrades/agent-skills.md) documents installation, retirement, conflicts and recovery.

## Behavior and evidence

| Acceptance | Evidence |
| --- | --- |
| Complete reproducible distribution | Catalog versions and SHA256 hashes, byte-identical projections, corrupt-bundle rejection and packed-resource/license checks in `src/tests/agent-skills.test.mjs`, `sdlc-package.test.mjs` and `distribution-licenses.test.mjs`. |
| Commands remain wrappers | Existing lifecycle command, gate and result contracts retained; shared policy selects methods and stage skills compose them. `review-pr` handles candidates; Lighthouse `/review` retains delivery closure. |
| Lighthouse repository preparation | The packaged composition links layout, configured product root, ArcShape, selected profiles, instruction scope and existing command contracts. Generated LIGHTHOUSE.md and initialization guidance point to it. Native discovery remains host evidence. |
| Safe retirement and installation | Dry runs preserve fixtures; unchanged recorded legacy resources are removed, complete new methods installed and repeat plans converge. Customized, unowned and symbolic-link resources block before mutation. |
| Transaction recovery | Injected write and post-write verification failures restore prior bytes, file modes and ownership state, including removed legacy resources and read-only files. |
| Package and starter consumers | Actual tarballs execute the upgrade script in an isolated adopter; packaged and source .NET creators carry the methods. The package-consumer command completed against a disposable copy of a real adopter. |
| Product traceability | Draft CHG-PINNED-SKILL-CATALOG validates without errors or warnings. The OpenSpec change validates strictly and its 16 citations are current. Canonical product artifacts are unchanged. |

## Completed checks

- Targeted methods, policy, starter, package, license and housekeeping suites: 51 passed.
- CLI upgrade and authority regression selection: 14 passed.
- Packed consumer installation and verification: passed, including its 42 contract tests.
- Final dependency-absence, migration and starter boundary selection: 16 passed; exact tarball inventory and migration selection: 12 passed.
- Markdown checks and local documentation links: passed.
- OpenSpec strict validation and Product Change overlay validation: passed.

The PR checks record full repository verification for each candidate revision. The first complete run found one outdated expected CLI file inventory after 1607 passing tests and 15 skips; the inventory now includes the three new upgrade resources, and its exact comparison passes. The final candidate requires green full-suite checks before readiness. The broad existing OpenSpec citation inventory also contains stale citations and one unclassified document outside this change; the scoped catalog citations are all current, with no tampered or unresolved references.

## Reproduction and boundaries

Maintainers can regenerate the upstream snapshot from a local canonical skills checkout with `node scripts/sync-agent-skills.mjs --source <skills-checkout> --revision 9e712556cf157527961038f8962f81e909df1c44`, then run `npm run verify`. The full catalog is validated by the packaged SDLC verifier. Use `LIGHTHOUSE_CONSUMER_ROOT=<adopter-checkout> npm run verify:package-consumer` for the packed consumer route; that command operates on its own temporary copy.

Self-review applied the packaged `review-pr`, `verify-change`, `write-for-llms` and `write-like-human` methods. This evidence establishes the bounded source and package candidate; independent review, human product approval, merge, npm publication, worker harness selection and native host acceptance retain their separate owners and evidence. Existing project-owned instructions and personal/global installations require explicit reconciliation.
