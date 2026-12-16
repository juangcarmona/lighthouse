# Lighthouse CLI

This package is the core Lighthouse harness. It provides the `lighthouse` command, the manifest schema and the generated `LIGHTHOUSE.md` projection.

For delivery actions, labels and workflow upgrades, read the installed SDLC guide at `node_modules/@juangcarmona/lighthouse-sdlc/README.md` from the adopter root. The generated `LIGHTHOUSE.md` links it directly.

## Initialize a repository

Install the exact Lighthouse package artifact selected for the release and run `lighthouse init --name <product>` in a new repository. Add `--profile visual-theme` when the project wants the Lighthouse UI contract. Lighthouse creates the manifest, the `src/`, `docs/`, `infra/` and `scripts/` boundaries, the repository guardrails and the generated `LIGHTHOUSE.md`. Inspect the plan and projection, then run `lighthouse verify` before adding project-specific policy or exceptions.

When the request is expressed in product terms, use the projected `.agents/skills/lighthouse-init/SKILL.md` to prepare a JSON plan that follows `assets/schemas/init-plan.schema.json`. A reference project is optional; the agent asks only the questions needed to resolve the application shape, stacks and profiles. `lighthouse init --plan-file <path>` previews the local operations by default, `--format json` emits the machine-readable plan and `--apply` is required to write it. The CLI does not inspect or copy a reference and performs no remote writes.

For a Lighthouse-owned .NET backend, run `lighthouse create-dotnet <empty-target> --name <PascalCaseProduct>`. The creator seeds the modular backend, Aspire AppHost, CQRS/analyzer sources, tests, profile guidance and deterministic verifier into a new or empty directory. It refuses populated targets and never contacts a remote repository. Run `dotnet restore <Product>.slnx`, then `npm run verify` in the generated product.

The manifest can declare `application.shape` and `application.stacks` when the project has enough information to select compatible profiles. `lighthouse profiles --format json` reports selected profiles, applicability, owned surfaces and verification layers without changing the repository.

Use `lighthouse reconcile` to preview missing Lighthouse-managed paths in an existing adoption. It does not write by default; add `--apply` only after reviewing the plan. Existing files whose content differs from the generated projection are conflicts and are never overwritten by reconciliation.

Use `lighthouse upgrade` to preview a versioned foundation update. The command is dry-run by default, accepts `--scope harness`, `--scope sdlc` or `--scope all`, preserves customized projections and stops when ownership evidence is missing. Add `--apply` only after reviewing the plan, then run `lighthouse verify`.

Agent workers are opt-in through the SDLC package installer. Initialization does not create an entire worker catalog. The shared maintenance workflow and `.lighthouse/housekeeping.json` are managed SDLC assets delivered by init, reconcile and `upgrade --scope sdlc`; installation never enables execution. Upgrading an older adoption releases optional agent-worker ownership while preserving existing files for explicit review and cleanup. Customized or unowned maintenance workflows remain conflicts for review, not replacement targets.

For daily housekeeping, configure an open owner-authored report index in `LIGHTHOUSE_REPORT_INDEX_ISSUE`, review the installed SDLC guide, then explicitly set `LIGHTHOUSE_AUTOMATION_ENABLED=true` and `LIGHTHOUSE_MAINTENANCE_ENABLED=true`. Leave `LIGHTHOUSE_MAINTENANCE_ISSUES` unset for repository coverage. The workflow supports manual `housekeeping: true, dry_run: true` inspection without tracker mutations or continuation. Local installation cannot prove repository-variable configuration, package publication or a complete native daily scan; inspect the retained scan artifact and report index separately.

The harness package owns the baseline command and verification contract. The SDLC package owns lifecycle skills, commands, metacommands, routes and gates, and `lighthouse init` records its selected version in `.lighthouse/sdlc.json`. The UI package owns visual tokens, native recipes, `DESIGN.md` and its agent skill. Selecting `visual-theme` projects the guide and skill into the adopter and enables its deterministic guardrail. Stack profiles own their source templates, guidance and checks; the .NET creator is the packaged entry point for the selected backend profile.

ProductShape, ArcShape and OpenSpec keep their own files and commands. Adopt the required ProductShape authority through its supported integration route; select the other integrations according to the project's contracts. Keep their versions and managed paths visible in the project configuration. In an existing repository, run `lighthouse authorities --adopt-existing` to validate the current ProductShape and ArcShape surfaces without running either initializer; review the dry-run plan and add `--apply` only to record both exact versions in Lighthouse-owned configuration.

Use `lighthouse authorities` to prepare the two baseline authorities through their own CLIs. The command previews both plans by default; `--apply` runs ProductShape's full model initialization and ArcShape's architecture initialization without installing agent capabilities. Provider-owned files remain owned by the provider, and Lighthouse records the exact adopted versions in `lighthouse.json` only after both applications succeed.

The generated manifest enables the public-site route for greenfield repositories. Its build validates ProductShape and ArcShape before creating either snapshot; if the authorities are not ready, the build stops with the repair command instead of publishing a partial site.

Initialization reports missing ProductShape and ArcShape authority inputs as adoption gaps. It does not copy or replace their provider-owned files. The SDLC package remains provider-neutral; an agent host decides where its skills and commands are projected.

Every adopter requires explicit PDaC `v1alpha2`, including when the public site is disabled. The required `foundation.pdac` check validates this contract separately from the provider package version. Follow the [reviewed migration guide](upgrades/pdac-v1alpha2.md) for existing models, active changes and citations; legacy or missing configuration cannot count as compliant adoption.

## Markdown verification

Initialization previews the pinned markdownlint dependency, default paragraph policy, configuration files and local, CI and publication commands. It preserves existing rule files and scripts and reports commands the publisher cannot recognize. Run `npm install --ignore-scripts` after applying the plan to update the lockfile. `lighthouse verify` executes `npm run markdownlint` and blocks on missing adoption, broken configuration or lint failures.

For an existing adoption, including 0.15.2, install the release containing this change, preview `lighthouse reconcile --scope markdown`, then apply with `--apply`, install dependencies and run `lighthouse verify`. Markdown is required by the baseline; an absent adoption record is pending configuration. See [Markdown adoption](upgrades/markdown.md) for preserved custom policy, publisher repairs, generated-file ownership and the empty-directory acceptance command.

## New repository

1. Install the harness and the profile artifacts required by the application.
2. Run `lighthouse init --name <product>` and review the proposed repository boundaries.
3. Review the generated manifest and `LIGHTHOUSE.md`, initialize the required PDaC v1alpha2 authority through `lighthouse authorities --apply` after its dry run, then run `lighthouse verify`.
4. Add the selected profile checks to the repository verification command and CI workflow.
5. Record project-owned exceptions with an owner and review date.

## Existing repository

1. Inventory the current source layout, tools, managed files and CI before editing.
2. Map existing files to the selected Lighthouse contracts and identify collisions.
3. Adopt the manifest and verifier first; the initializer reports conflicts and preserves product-owned guidance and generated outputs.
4. If ProductShape or ArcShape already exists, run `lighthouse authorities --adopt-existing` and repair any provider validation result before applying it.
5. Add profiles one at a time and measure their checks before making a workflow status required.
6. Record each exception in the project-owned documentation and remove it when the product is ready.

## Current command scope

The command supports `init`, `aliases`, `create-dotnet`, `authorities`, `reconcile`, `upgrade`, `capabilities` and `verify`. It checks the manifest, repository boundaries, Conventional Commits metadata, branch naming, the selected SDLC package projection and generated content. `lighthouse aliases --format json` exposes the installed `/lh:*` aliases and their canonical `/lighthouse:*` commands. `lighthouse authorities --adopt-existing` validates existing ProductShape and ArcShape authorities without writing provider-owned files. Lifecycle stages, tracker operations, agent runs and CodeGraph checks require their own configured integrations.

Initialization installs `.husky/commit-msg`, `.husky/pre-push`, `scripts/lighthouse-guard.mjs` and `.github/workflows/lighthouse.yml` when those paths are free. The commit hook and the pull request workflow reject agent harness signatures, such as `Co-Authored-By` trailers naming Claude, Codex or Copilot and "Generated with Claude Code" footers, in commit messages and pull request descriptions. Git hooks never see pull request descriptions, so the workflow checks them on every pull request open, edit and push. Existing files remain project-owned and are reported as conflicts. Reconciliation can add missing managed paths after adoption, but it does not overwrite a path that has drifted or belongs to another tool.

The upgrade route records the ownership hashes in `.lighthouse/upgrade.json`. A missing or stale state file is an adoption gap; reconcile it first instead of allowing a full re-adoption. Upgrade plans report the source and target package and baseline, selected scopes, classifications, preserved paths, verification and recovery action.

The installed SDLC package also publishes a versioned capability catalog. `selected-by-default` capabilities appear as pending until the adopter selects or declines them; `opt-in` capabilities remain available without blocking `upgrade` or `verify`. `lighthouse capabilities select` and `lighthouse capabilities decline` record an explicit local choice, and `lighthouse verify --format json` exposes the adoption status and next command. For the GitHub labels slice, generate a local plan with `lighthouse capabilities plan --id labels --provider github --repo <owner/repo> --plan-file .lighthouse/reconciliation/labels.plan.json`, then apply it only with the plan hash returned by that command.

The package does not contain the repository gallery, provider-owned integrations or reference source. Those remain with the source repository or the profile that owns them.

## Guardrail catalog

The CLI package owns a versioned catalog under `assets/guardrails/`; it describes the guardrails already present in the Lighthouse baseline and their applicability, level, kind, verification method and repair hint.

The profile catalog under `assets/profiles/` describes the application shapes, stacks, owned surfaces and verification layers for each supported profile. A layer can be required, recommended or optional independently of whether its evidence is hard, soft, deterministic, semantic or human.

`level` and `kind` are independent: `level` is `required`, `recommended` or `optional`, while `kind` is `hard` or `soft`; neither dimension selects the verification method.

`lighthouse verify` keeps its existing human-readable success and failure output; `lighthouse verify --format json` exposes the same run for agents and CI without changing the default route.

The catalog uses `passed` when evidence satisfies a check, `failed` when a deterministic check finds a problem, `drift` when managed content differs, `unavailable` when a declared checker cannot run or produce evidence, `unconfigured` when an applicable check or integration is not enabled, `pending-review` when semantic or human judgement is still required, and `not-applicable` when the selected baseline or profiles do not include the guardrail.

Only `passed` and `not-applicable` satisfy a required guardrail; `pending-review` is not evidence of compliance and is distinct from both `unconfigured` and `unavailable`.

To add a future guardrail, the catalog owner adds a JSON entry under the packaged `assets/guardrails/` surface, validates it against `assets/schemas/guardrails.schema.json`, declares its profile applicability and repair hint, and uses an existing checker or an explicit semantic or human verification method; in this delivery the surface belongs to the CLI package, and the CLI core does not change.

The catalog alone does not authorize a new checker or engineering practice. The separately selected standalone CSS checker below implements the accepted profile contract; other mechanisms require their own product authority.

## Optional standalone CSS checking

Consumer CSS checking is **not selected** by `visual-theme`, initialization or upgrade. To select it locally, adopt the visual profile, review its upgrade first, and add this independent field to `lighthouse.json`:

```json
{
  "semanticTokens": {
    "enabled": true,
    "files": ["src/app.css", "dist/generated.css"],
    "exclude": [{"path": "dist/generated.css", "reason": "Generated from src/app.css; inspect authored input instead"}],
    "exceptions": []
  }
}
```

Run `lighthouse verify --format json` and inspect `visual.semantic-tokens`: authority evidence, inspected hashes, exclusions, limitations and diagnostics. A selected failing check blocks verification. Omit the field or set `enabled: false` to leave it unselected; existing visual-profile checks and their consequences remain unchanged. Reviewed upgrades preserve this adopter-owned selection and inventory.

Authority comes from `profiles`, `packages.ui`, the managed `docs/design/DESIGN.md` and UI skill, their `.lighthouse/upgrade.json` ownership hashes and installed UI exports. The guide's `source`, `packages.ui`, `tokenPrefix` and `primitiveTokens` metadata identify the supported token authority. A root `DESIGN.md` never overrides it. Missing, ambiguous or drifted authority fails with a repair hint: review `lighthouse reconcile` or `lighthouse upgrade`, preserve product changes, and apply only the reviewed owned projections. Never replace hashes merely to silence a failure.

### Source and syntax boundary

`files` is an exact, unique list of relative standalone `.css` paths: no globs, automatic traversal, hidden paths, dependencies or symlinks. Every exclusion names an inventory path and a reason. Generated `dist/`, `build/`, `coverage/` and `*.min.css` inputs require explicit exclusions and authored-source inventory. Empty/all-excluded inventories fail. Files outside the list, inline styles, HTML/template style blocks and CSS-in-JS are always reported as uninspected, not verified.

Supported syntax is flat selector rules, declaration lists, comments, quoted strings and grouping `@media`, `@supports` and `@layer` rules. Values support balanced `var()` with recursive fallbacks and structural `calc`, `min`, `max`, `clamp`, `repeat`, `minmax` and `fit-content` functions. Raw `rgb`, `rgba`, `hsl` and `hsla` color functions require exact exceptions. Imports are not followed: list authored sources separately and resolve/remove imports from the selected checking surface. Imports, nesting, escapes/interpolation, unknown at-rules, properties, functions and product aliases are coverage limitations that fail complete checking of that selected file. This is not a browser CSS validator or arbitrary framework checker.

Semantic values are required for colors/background, border/outline colors, fill/stroke, caret/accent color, font family/size, line height, letter spacing, radii, shadows and motion duration/delay. Border/outline shorthands permit numeric pixel widths and line styles alongside semantic colors. `transition` permits semantic duration with color/background-color/border-color/opacity/transform and standard ease/linear keywords. Values and fallbacks must use known nonprimitive `--lh-*` roles; raw colors, font stacks, radii, shadows and durations need exact exceptions. Global inheritance/reset keywords, `transparent`, `currentColor`, `none` and zero are supported literal classes.

Geometry and structure are not universally token-only. Supported literal properties include display/position/insets, sizing, margin/padding/gaps, grid/flex alignment, overflow, box sizing, aspect ratio, object fitting, cursor/pointer/visibility, text alignment/decoration/wrapping, lists/tables, border widths/styles, outline offsets, opacity, color scheme, content, font weight/style, vertical alignment, isolation, appearance, resize, selection and touch action. Every `--lh-*` reference is still validated on these properties. Strings/comments containing token-like text are not references. Unsupported properties are reported rather than silently accepted.

### Product exceptions

Add an exact exception only after the product decision is reviewed. For example, a deliberate branded semantic override can declare:

```json
{
  "path": "src/app.css",
  "property": "--lh-action",
  "value": "#2459a6",
  "selector": ".product-brand",
  "role": "--lh-action",
  "reason": "Approved product action color; retain contrast qualification",
  "owner": "product-owner",
  "review": "2027-01-15"
}
```

`path`, `property` and the complete trimmed source `value` match exactly; optional `selector` and `role` narrow the match. `reason`, `owner` and an ISO review date are required and are reported as evidence. The date records a review checkpoint, not automated approval or expiry. No wildcard exceptions exist. A role definition requires an exception even when its value references another role. An exception permits only that raw value or product override: it never permits undefined roles, primitive references, unrelated declarations or unsupported syntax. Canonical installed token definitions remain authority-owned; do not copy them into component CSS or use palette primitives as semantic roles.

## Optional GitHub repository profile

The recommended `github-profile` capability is opt-in. Adopters declare checks, contribution policy and reasoned exceptions in `.lighthouse/github.json`, then use `lighthouse capabilities plan`, `apply` and `verify --id github-profile` to reconcile live settings. No remote settings change during installation or ordinary upgrades. See the [GitHub profile guide](github-profile.md) for configuration, supported controls, authorization and limitations.

## External user identity

Applications that need sign-in follow the [external identity contract](assets/profiles/identity.md). Reuse a shared OIDC provider; Keycloak is the self-hosted reference. The package ships guidance for application integration and acceptance evidence, while the operator owns provider deployment. Existing adopters receive the guidance through a reviewed harness upgrade.

## License

Lighthouse-authored material in this package is licensed under [Apache-2.0](LICENSE); retain [NOTICE](NOTICE) and the applicable license and attribution when redistributing it. Copied or adapted guidance, workflows, scripts, styles and templates keep those terms. This does not assign a license to unrelated consumer code. External dependencies and integrations retain their own licenses.

## Packaged skill methods

Initialization installs the pinned SDLC skill catalog into `.agents/skills/`, alongside Lighthouse's selection policy and repository preparation composition. Skills supply methods; commands retain their existing inputs, outputs, gates and authority and may compose several methods. The catalog includes all conditional references and per-skill MIT licenses, so delivery does not require personal skills or live downloads.

Existing adopters follow [the catalog upgrade guide](upgrades/agent-skills.md). The dry-run-first script uses recorded ownership, blocks ambiguous or customized skill replacements, removes obsolete managed resources and rolls back failed writes. Root instructions should point to `.agents/skills/lighthouse-audience-guidance/SKILL.md`; existing project-owned instructions require explicit reconciliation.
