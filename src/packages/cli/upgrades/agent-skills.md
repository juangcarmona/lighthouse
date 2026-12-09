# Upgrade to the packaged skill catalog

Lighthouse CLI 0.15.0 and SDLC 0.32.0 distribute the 18 reviewed `juangcarmona/skills` methods with their complete references, licenses, versions and resource hashes. Commands remain wrappers over the existing lifecycle; `/review` retains its integrated-delivery responsibility, while `review-pr` reviews a candidate.

## Prerequisites

Commit or back up the adopter working tree. Install the selected CLI release and its pinned SDLC dependency using the project's package manager. Keep `lighthouse.json` and `.lighthouse/upgrade.json`: the latter is the ownership evidence for an existing installation. Review the dry run before applying.

```sh
npx lighthouse upgrade --scope all --dry-run
npx lighthouse upgrade --scope all --apply
npx lighthouse verify
```

The small packaged script delegates to the same transactional implementation:

```sh
node node_modules/@juangcarmona/lighthouse/upgrades/agent-skills.mjs --dry-run
node node_modules/@juangcarmona/lighthouse/upgrades/agent-skills.mjs --apply
```

## Expected changes

The plan adds `.lighthouse/skills.json`, the upstream resources under `.agents/skills/`, the Lighthouse audience policy and the Lighthouse repository preparation composition. It updates the generated pointers and managed inventory. Package installation alone does not migrate an adopter's files.

Only files recorded in the existing ownership state and matching their recorded hash can be removed from the retired local directories: `plain-english`, `humanizer`, `writing-for-agents`, `ponytail`, `taste`, `taste-skill` and `design-taste-frontend`. An unowned resource, customization, unsafe path or symbolic link blocks apply before any write. Missing ownership state is an adoption gap requiring explicit reconciliation. Empty retired directories may remain; their entrypoints and recorded resources are removed.

Inspect conflicts individually. Preserve needed local changes in project-owned guidance, or resolve their ownership explicitly, then preview again. Do not delete the ownership record to force adoption. Personal/global skill installations, root AGENTS.md customizations and provider-managed ProductShape and ArcShape files require their owner's separate reconciliation; the upgrade does not claim their migration.

## Verification and recovery

Check that the recorded source revision and hashes agree with the installed package, all projected resources are present, retired managed entrypoints are absent, and a second dry run proposes no further catalog changes. Run `lighthouse verify`; provider adoption or runtime gaps remain separate findings. Projected files do not prove native host activation, worker image deployment or connected-user acceptance. Worker operators must build and select a new immutable harness revision through their existing deployment route.

Apply snapshots changed files and ownership state, verifies written bytes and restores the previous bytes and modes if writing or verification fails. Keep the failed command output with the reviewed plan. After a successful apply, use the pre-upgrade commit or backup to restore the previous installation if needed. No package is published or execution enabled by this script.

Standalone .NET starters contain a local catalog copy. Updating that starter requires refreshing its Lighthouse tooling and bundled resources from a reviewed release before invoking its local upgrade command; updating an unrelated global CLI does not change the copied tool.
