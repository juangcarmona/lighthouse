# Adopt Markdown verification

Lighthouse now requires an explicit, working Markdown check. Earlier releases could initialize a repository and pass foundation verification without installing markdownlint. Updating the npm package alone does not configure an existing adoption.

## New repository

Install the exact released Lighthouse version selected for the project, then inspect the preview before applying initialization:

```sh
npm install --save-dev --save-exact @juangcarmona/lighthouse@<release-version>
npx --no-install lighthouse init --name Example --dry-run
npx --no-install lighthouse init --name Example
npm install --ignore-scripts
npx --no-install lighthouse authorities --dry-run
npx --no-install lighthouse authorities --apply
npx --no-install lighthouse verify
```

The preview has a `markdown` section in both text and JSON. It shows the exact `markdownlint-cli2` version, package edits, files, local command, PR workflow and publisher behavior. The version comes from Lighthouse's exact dependency pin, currently `0.23.3`. Initialization writes the dependency declaration; the following `npm install --ignore-scripts` updates the consumer lockfile. Commit both package files.

For a repository without a Markdown policy, initialization creates `.markdownlint-cli2.jsonc`, `.markdownlint-rules.cjs`, `.lighthouse/markdown.json` and `.github/workflows/lighthouse-markdown.yml`. It adds `scripts.markdownlint` and an exact development dependency. It adds `scripts.verify` only when that script is missing. Existing scripts remain unchanged.

The default policy enables markdownlint's standard rules, disables fixed line length, permits repeated headings under different parents and permits an explicit H1 alongside an ArcShape frontmatter title. The custom `no-hard-wrapped-prose` rule keeps each logical prose paragraph on one source line.

## Existing adoption, including 0.15.2

Install the release containing this change using your normal package update process, then run:

```sh
npx --no-install lighthouse reconcile --scope markdown
npx --no-install lighthouse reconcile --scope markdown --apply
npm install --ignore-scripts
npx --no-install lighthouse verify
```

The scoped reconciliation previews by default and touches only Markdown adoption. It works even when other Lighthouse projections have drifted. Ordinary `lighthouse reconcile` includes the same Markdown plan alongside its existing managed-file checks. `lighthouse upgrade` continues to manage foundation projections; use the scoped reconciliation for this new adoption requirement.

Package updates can also change versioned foundation projections. If verification reports that drift, review `lighthouse upgrade --scope all` and apply the accepted plan with `--apply`; scoped Markdown reconciliation deliberately preserves those files.

Existing rule files and working scripts are preserved. When only a `.markdownlint.json`, JSONC or YAML rule file exists, reconciliation adds a CLI2 file containing discovery globs and generated/build exclusions; it leaves the existing rule file intact. Review the proposed coverage before applying it. Reconciliation is idempotent and stops on conflicting files or symbolic links. Package edits detected during application stop the operation.

An existing `.markdownlint-cli2.jsonc` or `.markdownlint-cli2.yaml` policy must declare at least one affirmative `globs` entry. Empty or exclusion-only discovery patterns can make the pinned command exit successfully without linting any files, so preview and verification stop until a maintainer adds a reviewed Markdown glob. Reconciliation preserves the policy file, including its rules and exclusions; it does not guess the intended coverage.

The baseline requires this check and does not offer a decline switch. Missing `.lighthouse/markdown.json` means `unconfigured`, including repositories with older working scripts that have not completed adoption. A record with `schemaVersion: 1` and `enabled: true` declares adoption; it does not prove that lint passes. A declared policy with missing configuration, script or PR workflow is `failed`. A command that exits unsuccessfully is `failed`; a checker that cannot start is `unavailable`. Each failure includes a repair command. `verify --format json` exposes the result as `repository.markdown` and blocks foundation verification until it passes.

## Local, CI and publication

Run `npm run markdownlint` locally. `lighthouse verify` also runs that script. The generated PR workflow runs `npm ci --ignore-scripts` followed by `npm run markdownlint` on pull requests and pushes. Existing `verify` scripts and CI workflows remain intact; projects can compose the same command into them. Hosting rules determine whether the workflow check is required for merge.

The SDLC publisher reads policy from the admitted base revision and checks proposed Markdown before writing it. Its supported script format is deliberately bounded:

```json
{
  "scripts": {
    "markdownlint": "npx -y markdownlint-cli2@0.23.3"
  }
}
```

`npx --yes` is also supported. A custom shell wrapper, unpinned executable or command with additional arguments is preserved by reconciliation but blocks adoption with a repair: retain it as `markdownlint:local`, review equivalent rules in the root configuration and declare the pinned script above. A missing script now stops Markdown publication with the reconciliation command instead of silently omitting lint.

The publisher copies root `.markdownlint-cli2.jsonc`, `.markdownlint-cli2.yaml`, `.markdownlint.json`, `.markdownlint.jsonc`, `.markdownlint.yaml`, `.markdownlint.yml` and `.markdownlint-rules.cjs` from trusted policy. Executable CJS/MJS configuration needs an equivalent supported JSONC policy before adoption; the preview identifies it. Preserve the original under a `.local` suffix while reviewing that translation. Additional custom-rule imports or nested configuration need separate publisher support; passing the local command alone does not prove those publication policies are supported.

## Generated content and ownership

The default exclusions cover dependencies, build/test output, installed agent methods, OpenSpec schema projections and .NET analyzer release projections. Team-authored product models, Product Changes and architecture chapters stay under lint.

ProductShape `0.26.1` generates four hard-wrapped paragraphs in `docs/product/README.md`. That template belongs to ProductShape. Lighthouse excludes only that generated README until the provider template is fixed; it does not disable prose checking across `docs/product`. If the team takes over that README, remove its exclusion and join the wrapped paragraphs. ArcShape `0.4.0` chapters and Lighthouse's generated documents pass the adopted default policy. Existing adopter configuration keeps its own exclusions and rules.

## Reproduce acceptance

From the Lighthouse source checkout, run `npm run verify:markdown-adoption`. This packs and installs the CLI, SDLC and UI packages in an empty consumer directory, previews and applies initialization, installs the resulting dependencies, initializes both authorities and verifies the result. It reproduces ProductShape's four template violations separately, introduces hard-wrapped prose in a team architecture chapter, proves failure in the actual PR command and publisher, then fixes the chapter and proves recovery. Finally it removes the script and adoption record to exercise the old-adopter reconciliation path. The unit regressions also cover custom rules, incompatible commands, invalid configuration and preserved concurrent edits.
