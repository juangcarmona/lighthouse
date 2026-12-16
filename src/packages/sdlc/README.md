# Lighthouse delivery

For optional network restrictions, see the [hardened executor](execution-environments.md#optional-hardened-executor). The operator selects exact destinations; a repository can require the profile without changing its provider or model.

For optional worker command presentation, see [compact output and complete diagnostic recovery](compact-output.md). Operators explicitly select it in their private configuration; ordinary and trusted check output keeps its existing behavior.

For original intent, source decisions and affected instruction evidence, see [change continuity](change-continuity.md). New implementation admissions require that assessment; unresolved guidance conflicts need their named owner before completion.

In an instruction review, `sources` lists guidance files in the authenticated candidate repository inventory. Required installed guides, workflow prompts and skills must still be inspected; cite their exact reference and pinned package version or revision in `reason` or a relevant candidate source's `evidence`. A tracked `LIGHTHOUSE.md` can supply the candidate pointer to an ignored installed guide. The [instruction-review example](change-continuity.md) shows that representation; an ignored `node_modules` file or `/harness` path remains outside the candidate source list.

Final reviews use [verified process guard dispositions](process-guards.md) to separate demonstrated guards, unqualified proposals and reasoned no-guard outcomes, retaining their evidence and maintenance owner.

Use GitHub labels to request work. The router authenticates the owner, dispatches one worker and publishes its result. Installed policy can continue delivery automatically; questions, `future`, human reservations and required approvals stop it.

## Check the installed version first

Before explaining or changing an adopter's process, read its installed `@juangcarmona/lighthouse-sdlc/package.json`, this guide and `.github/workflows/lighthouse-sdlc-router.yml`. Check the router's pinned Lighthouse commit, enabled stages, `LIGHTHOUSE_AUTO_IMPLEMENT`, repository variable `LIGHTHOUSE_AUTOMATION_ENABLED` and current Git branch. Package installation, workflow installation and successful execution are separate facts. An older checkout cannot establish what is deployed on GitHub.

## Writing and review

Read the [method policy](skills/audience-guidance/SKILL.md) for the pinned skills appropriate to the task. Human prose uses `write-like-human`, agent instructions use `write-for-llms`, implementation uses `write-maintainable-code`, and interface work uses `design-interfaces` under the accepted UI contract. The complete 18-skill snapshot, references and MIT licenses ship offline with the package; [the catalog](skill-catalog.json) records every resource hash and [the source register](skills/audience-guidance/sources.json) records entrypoint provenance.

Commands are wrappers that may compose several skills. Their inputs, outputs, gates and authority remain stable while their selected methods evolve. The lifecycle skills compose the relevant analysis, design, quality, security, PR and learning methods. Availability does not require invoking all methods on every task. A missing required resource remains unavailable; personal installations and network downloads cannot silently replace the selected version.

Initialization and upgrade project the methods into the adopter and preserve ownership hashes. Read the CLI migration guide in the source checkout or the installed CLI package's `upgrades/agent-skills.md` for removal and installation. Workers receive the methods only after their package or immutable harness source pin is upgraded. Installation and native activation are separate evidence.

For optional FF/hotfix assessments of sensitive surfaces, exact scope and evidence, see [risk-bound continuation](risk-delegation.md).

## Delivery measurements

Use the optional [versioned measurements](measurements.md) to derive repository-scoped observations with explicit source coverage and missing-data states.

## Delivery acceptance

Use the optional [owner delivery-decision producer and source verifier](delivery-acceptance.md) to record acceptance of an exact candidate. It requires separate adoption and a new explicit owner decision.

## GitHub Actions

These actions require installed workers, enabled automation and the repository owner as actor. Opening an issue alone starts no agent. Every result links to its execution; an Actions success can contain a blocked assessment.

| Owner action or event | Requirement | Result and continuation | Source |
| --- | --- | --- | --- |
| Add `triage` | Open issue; external authors need owner admission | Assess request and estimate; publish `triaged` or `needs-info`. Stop for owner decision. | [Intake](request-triage.md) |
| Add `refine` | Open issue; no active reservation | Define acceptance criteria; publish `ready` or a question. With implementation enabled, continue automatically unless `future` or another blocker pauses it. | [Refinement](workflows/lighthouse-sdlc-refine.md) |
| Add `propose` | Proposal worker installed; `ready` and current successful refinement evidence; no existing proposal PR | Create a separate OpenSpec proposal PR and set `waiting-review`. No implementation or merge. | [Proposal](workflows/lighthouse-sdlc-propose.md) |
| Add `implement` | Implementation enabled, current owner authorization and repository checks configured; no `future` | Create the OpenSpec plan, implement and verify in one workspace. Publish plan and code together in a draft PR. A separate proposal PR is optional. | [Implementation](skills/implement/SKILL.md) |
| Add `integrate` | Completion installed; one current bot implementation PR, complete receipt, owner approval of that head and passing required checks | Assess integration and publish a retained result. The label grants no merge permission. Missing prerequisites are reported on the issue. | [Completion](completion.md) |
| Add `future` | Issue not yet admitted for implementation | Pause implementation, including continuation after refinement. Triage, refinement and proposal remain available. Removing it resumes a pending `implement` request. | [Event routing](src/issue-actions.mjs) |
| Answer the issue's pending question | Owner reply to the latest trusted blocked result | Resume that same stage. An unrelated comment grants no new work or approval. | [Reply admission](src/issue-actions.mjs) |
| Comment or request changes on a proposal/implementation PR | Eligible bot-created PR and current owner feedback | `apply review` updates the same PR and retains its original stage. | [Corrections](workflows/lighthouse-sdlc-apply-review.md) |
| Approve a proposal PR | Current proposal head | Record design approval. No implementation or merge starts. | [Proposal feedback](src/issue-actions.mjs) |
| Run `product-change` from the router | Install with `--with-product-change`; use an open issue that records the idea | Prepare or refine a bounded ProductShape Product Change and publish its decision request on the issue delivery PR. The explicit `/product-change approve <name> <review-key>` action starts a separate credential-free provider apply and publisher. Idea preparation never authorizes implementation. | [Product Change worker](workflows/lighthouse-sdlc-product-change.md), [apply worker](workflows/lighthouse-sdlc-apply-product-change.md) |
| Required CI passes for a complete implementation candidate | Current PR head and adopted checks | Mark the PR ready and project `pr-ready`; wait for merge authorization. | [PR state](src/pr-state-actions.mjs) |
| Approve the implementation PR | Completion installed; owner approval for current head and passing required checks | `integrate` assesses and performs the authorized merge. After successful post-merge CI, `review` records the retrospective and closes the issue if passed. | [Completion](completion.md) |

When `future` pauses a manual implementation request, the router publishes a blocked handoff on the issue without dispatching a worker or publishing a candidate. Reobserving that request does not duplicate the handoff. Remove `future` when ready: an existing `implement` label remains the explicit continuation request; without it, request implementation again. Other authorization and publication failures still fail the execution.

For direct implementation, the host scaffolds OpenSpec metadata before the agent starts. The agent preserves those fields and declares `skip_specs: true` only for a plan without specification changes. Before independent checks, the host materializes the final metadata while preserving existing provider bytes and completed implementation tasks.

Before implementation invokes a model, the host checks explicit required verification files against the admitted source. An absent file requires an exact correction reason and authorized write scope for its creation. Repositories declaring Lighthouse or ProductShape adoption also need explicit, provider-valid PDaC v1alpha2 configuration and a valid accepted model. Prerequisite failures retain the source-bound preflight diagnostic, start no agent and cannot receive an automatic technical retry. Repair the adopter policy or product prerequisite, then request implementation again. Historical SDLC-only consumers without an adoption declaration remain unconfigured for this product check. The full candidate verification and independent checks still run after implementation; preflight grants no product approval or migration authority.

When the admitted source already contains one completed, issue-bound archived implementation plan, the host validates its provider metadata, planning artifacts and task completion without recreating an active change. Incomplete evidence, multiple matching archives, active/archive conflicts or candidate rewrites stop requalification with a repair reason. The archive is planning evidence, not a completion receipt: independent checks, required review, forge checks and the original correction/deadline limits still apply. Adopters need the released SDLC correction and an updated workflow source/package-mode installation before retrying a real candidate; a source fix alone does not establish installed adoption.

The generated independent plan check runs from the read-only harness against the materialized candidate. It strictly validates the selected archive under its original active identity only in a disposable provider workspace, leaving the candidate unchanged. Without an applicable archive it retains strict active-plan validation; missing plans fail rather than skipping the check.

An owner correction can revalidate an existing implementation PR without editing source. The host runs independent checks, rechecks the current head, intent, policy and feedback, and publishes fresh completion evidence for that same head. Initial implementations still require source changes; failed checks and pending decisions remain blockers.

When GitHub retains a test merge against an older base, a successful correction can publish a verification commit with the exact checked tree. The host waits for GitHub to recompute the merge subject and requests its normal CI. Integration requires approval of the resulting head; source files and the completed product apply remain unchanged.

For a verification-only correction, an adopter can opt into `verification.synchronizeBase: true` in its implementation policy. Before execution, the host incorporates admitted default-branch changes where the PR has not changed the same path; conflicts block the run. The agent must preserve that complete input. Publication requires passing independent checks and commits the checked tree with both source and base as parents. Receipts bind those inputs, and the resulting head requires fresh approval. The option is disabled by default and does not apply to epic children or product-resumption workers.

Before publication, the host reads `repository.conventions.branchPattern` from the admitted source manifest. New implementation and proposal branches use `chore/<issue>-lighthouse-implement-<digest>` or `docs/<issue>-lighthouse-propose-<digest>`. An explicitly permitted legacy prefix remains supported; consumers without `lighthouse.json` retain legacy names. Existing PRs keep their branch identity. A rejecting or malformed declared pattern blocks publication before remote writes, including from detached workspaces.

Answer correction questions on the existing PR. The issue directs the owner there; the PR reply requests a correction of the same branch under the current head and discussion checks. Issue-stage questions keep the reply destination stated in their handoff.

For design-only work, add `future` before `refine`, then add `propose` after refinement passes. For delivery, request `implement` directly or let successful refinement continue under the installed implementation policy. Planning still happens before code changes. Gates are evidence and decision checks; only gates configured for a human require a human stop.

The eight Actions names are `router`, `triage`, `refine`, `propose`, `implement`, `integrate`, `review` and `apply review`. `integrate` also accepts the owner assessment label; `review` and `apply review` start from the documented completion or feedback events. Manual router dispatch is available for recovery. [Triggers](workflows/lighthouse-sdlc-router.yml), [admission](src/issue-actions.mjs) and [continuation](src/stage-transition.mjs) define the executable behavior.

Equivalent events reuse the existing authenticated request or implementation PR before another worker starts. A changed scope, stale candidate proof or unconfirmed dispatch produces an explicit blocker and link; it does not create a second implementation. Correct or revalidate an existing candidate through its PR. A matching completed outcome consumes a duplicate command label only after a fresh scope, source and reservation check. The durable dispatch receipt records admitted requests; duplicate events reuse that receipt and handoff. A confirmed blocked or failed assessment may receive a fresh owner request; uncertain effects require reconciliation first.

When an authorized issue stage identifies a missing product prerequisite, the optional Product Change workflow uses the recorded issue scope and retains the parent checkpoint. A product question waits for an owner answer; only a separate approval of the current proposal authorizes provider apply. After apply, the host rechecks the parent, issue, baseline and PR before requesting the original stage on the same branch. A design-only request does not authorize implementation.

Product Change apply failures are reported on the issue and, while the approved PR head is current, on that PR. If publication may have started, the outcome remains unknown until the maintainer inspects its effects. A failure notice does not authorize a retry.

The `future` overlay pauses delivery, not an explicitly approved Product Change apply. It remains on the issue after apply and blocks parent continuation. To recover an approval rejected before dispatch, the owner can manually run the router with `issue`, `stage: propose`, `workflow: stage`, `pull_request` and `product_decision_comment` identifying the original approval comment. The router requires an unedited owner approval and rechecks its current review binding, baseline and later objections. It never rewrites or creates an approval. A malformed Product Change command reports an invalid-command error instead of entering implementation review.

Product preparation checks out the adopter's current source separately from the harness. The pinned ProductShape core supplies read-only inspection, impact and citation reports for the accepted model; the host validates candidate files in a temporary workspace before publishing them. The adopter does not need a Node project or preinstalled dependencies for this worker.

Planning and Product Change workers select detailed evidence from artifact IDs in the admitted issue and owner context, plus direct graph neighbours. The index retains every artifact and citation. Scope metadata records unmatched references and detail that exceeds report or aggregate byte limits; unselected reports explicitly mark detail unavailable. Workers use the accepted source model for further discovery. These limitations do not establish absent product intent or grant product approval.

Product Change workers can also [compose retained structured draft objects](skills/product-change/retained-composition.md) through two bounded local tools. The adapter projects their configuration only for Product Change preparation; ordinary literal candidates remain supported. The operation selects admitted source/path/hash identities, requires explicit latest-per-path replacement or omission, and atomically writes the complete envelope with provider validation pending. It adds no shell, arbitrary filesystem or approval capability and retains the 64-file/64-KiB-file/512-KiB-candidate limits.

The same inspection tool accepts supported inert MCP metadata separately from strict tool arguments: optional `progressToken` (string or finite number) and `ai.opencode/sessionID` (string). Unknown metadata and malformed supported values still refuse. When whole-answer transport is active, its exclusive `history` argument retrieves original indexed answer bodies in at most 1024 UTF-8 bytes per call, bound to the raw read-only audit digest, current request and whole-answer source/hash/byte identity. Follow `nextOffset` and verify the complete decoded body before reviewing its decisions; a truncated single-line audit read is not inspection. See the retained-composition guide for exact arguments, integrity checks and refusal handling. The owner captured the session/progress request shape in an operator native probe; synthetic protocol, adapter and packed-server regressions are not native qualification.

Adopt this correction through a released package and the normal workflow installer with a reviewed immutable source pin or exact package mode. Do not patch installed modules or a live image policy. Source tests and local transport execution do not establish installed qualification: after integration/publication, record registry/tarball/source provenance, clean-consumer installation, and an actual invocation of both tools on the pinned OpenCode 2.1.0 planning runtime with one complete synthetic candidate. A `configured` runtime receipt is not invocation evidence. If local MCP is incompatible, the maintainer must build/review/repin a compatible image through its owning installation path; report an actionable technical blocker rather than adding general planning permissions. Product approval, apply, parent continuation, merge and release keep their separate gates.

See [workflow handoffs](handoffs.md) for outcome meanings, publication order, interruption reconciliation and bounded retry evidence.

## Visual work

For UI/UX issues, refinement and proposal produce concrete proposed examples. Implementation captures the actual running candidate and, for changed existing views, the admitted source for comparison. [Visual evidence](skills/visual-evidence/SKILL.md) records the view, state and viewport, distinguishes mockups from actual captures and binds retained images to their source and checked candidate tree. Required missing evidence blocks the current stage; configured human visual acceptance remains a separate decision.

The publisher embeds images in the issue and delivery PR using commit-pinned GitHub URLs. It reuses the explicitly adopted `.lighthouse/github.json` evidence branch, `completion.publishEvidence` and enforced deletion/non-fast-forward protection. Images and a provenance report survive disposable workspace cleanup; historical captures remain available after corrections. Repository access rules still apply to private images. The agent receives no GitHub credentials. Updated refinement workflows grant `contents: write` only to the separate publisher so it can retain images on that adopted branch; source remains read-only during refinement.

This follows the content-addressed asset publication used by [GitHub Agentic Workflows 1.2.2](https://github.com/github/gh-aw/blob/v1.2.2/actions/setup/js/upload_assets.cjs). Lighthouse's custom engine adapter retains its own trusted publisher rather than invoking safe-output tools from the agent. Upgrading the package and workflow source is required for installed workers to receive this behavior; this change does not upgrade the adopter's `gh-aw` compiler or enable automation.

## Label catalog

[capabilities.json](capabilities.json) contains the exact names, roles, colors and descriptions. A matching label name does not prove Lighthouse created it. Existing labels and custom descriptions are preserved by reconciliation.

| Category | Labels | Meaning |
| --- | --- | --- |
| Requests | `triage`, `refine`, `propose`, `implement`, `integrate` | Owner-added commands consumed by the native router; presence alone is not authorization. |
| Results | `triaged`, `ready`, `needs-info`, `waiting-review`, `execution-failed`, `pr-draft`, `pr-ready` | Read the linked result or PR for outcome, question or required decision. |
| Overlays | `future`, `agent-working`, `human-working` | Pause implementation, show an agent reservation or reserve work for a human. The host owns the lock. |
| Compatibility states | `wip`, `review` | Available to configured trackers; adding them does not dispatch a native worker. |
| Size | `size-s`, `size-m`, `size-l`, `size-xl` | Relative work-item size. Point estimates use the separate [estimate contract](request-triage.md#estimate-contract). |
| Urgency | `urgency-normal`, `urgency-asap`, `urgency-now` | Normal, soon or immediate attention. |
| Impact | `impact-low`, `impact-medium`, `impact-high` | Expected impact. |
| Risk | `risk-low`, `risk-medium`, `risk-high` | Delivery risk. |
| Affected surface | `blast-radius-low`, `blast-radius-medium`, `blast-radius-high` | Extent of potentially affected components and consumers. |

Use at most one classification value per dimension. Repository labels such as `bug` or `documentation` are outside this catalog unless the adopter declares them. `planned` and `done` are gate results, not shipped labels. Labels capability version 2 corrects request roles and removes the obsolete `triage → refine` state-transition example; generic triage CLI callers must declare their own state transitions. Native Actions uses its authenticated result and continuation rules. Labels capability version 3 adds `execution-failed`; version 4 adds the `integrate` assessment request. Existing adopters review and reconcile the new capability version before depending on it. Reconciliation creates missing labels and preserves customized colors and descriptions; the installed guide and router define admission.

During native proposal review, `ready` retains the revocable refinement gate while `waiting-review` points to the proposal. Generic triage reports this pair as a pending review and cannot apply label changes until the review is resolved.

## Install or update workflows

Installing or upgrading npm packages does not install or update Actions workflows. Use the [workflow installer](src/install-workflows.mjs) from the selected package:

```sh
node node_modules/@juangcarmona/lighthouse-sdlc/src/install-workflows.mjs . <immutable-lighthouse-commit> --with-completion
```

The default installs `triage` and `refine`. `--with-propose` adds proposal and corrections; `--with-implement` adds implementation and automatic refinement continuation; `--with-completion` also adds integration and review. `--with-product-change` separately installs the idea preparation and trusted apply workers. The product worker installs the pinned `@prodshape/integration-openspec@0.6.6` bridge in trusted preparation and publication jobs; adopters still own their ProductShape model, OpenSpec schema integration and credentials. Maintenance is a separate `--with-maintenance` opt-in.

Use `package` instead of the commit argument to load the exact installed SDLC version from NPM in each job. This mode installs the harness in an isolated `.lighthouse-harness` prefix and preserves adopter checkouts, provider files, hooks and guidance. Runtime and completion receipts report package version and available lockfile integrity; an installed package has no claimed source Git revision. Package mode requires the selected version to have been published before dispatch. It does not activate automation or grant product approval, merge or deployment authority.

Review the preview, then repeat with `--apply`; updating differing existing workflows also requires `--replace-reviewed`. Use gh-aw v0.93.2. Commit the source Markdown, router, compiled locks and action pins together. Reconcile [labels](commands/github-labels.md) through the [capability plan/apply commands](commands/capabilities.md); retain adopter customizations. Existing declarations need an explicit review when adopting labels capability version 3. Provision the runner and disable older routers before setting `LIGHTHOUSE_AUTOMATION_ENABLED=true`. See [operator setup and recovery](github-actions.md) and [completion configuration](completion.md).

The installer subscribes the router to selected continuation workers and the workflow names resolved from `.lighthouse/github.json` → `completion.postMergeWorkflows`. CI files must exist and use a static single-line `name`, or omit it to use the workflow path. Review and reinstall workflows after renaming CI or changing this list. Runtime admission still verifies paths, repository, revision and candidate subject. Unrelated workflow completions are excluded; explicit bot wake-ups and scheduled PR-state reconciliation remain available.

Required PR checks must come from an event [GitHub accepts for PR rules](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks?plain=1). A green `workflow_dispatch` job supports execution evidence but cannot satisfy those rules. Lighthouse authenticates the native run, SHA and check suite before counting a job; unavailable origin or an ineligible event blocks integration with its execution link. Configure eligible CI for bot publications separately; dispatch alone does not establish unattended merge readiness. Post-merge verification can still use dispatch.

## Daily repository housekeeping

The shared maintenance workflow includes daily deterministic inspection at `23 3 * * *` UTC and retains its existing half-hour recovery schedule. The normal daily inspection needs no model. `lighthouse init`, `lighthouse reconcile` and reviewed `lighthouse upgrade --scope sdlc` generate the package-mode workflow and `.lighthouse/housekeeping.json` from this package; the explicit workflow installer still supports `--with-maintenance`. Installing files does not activate them. Package-mode execution requires the exact selected SDLC version to be published first.

Configure `LIGHTHOUSE_REPORT_INDEX_ISSUE` as an open owner-authored issue and explicitly enable `LIGHTHOUSE_AUTOMATION_ENABLED` and `LIGHTHOUSE_MAINTENANCE_ENABLED`. Leave `LIGHTHOUSE_MAINTENANCE_ISSUES` unset for repository-wide coverage; a selected issue subset is reported separately and cannot advance repository freshness. The inventory covers open owner issues and retained final-review recovery subjects within the existing 100-issue bound, their published PRs, native blockers and child tracking. Missing or inaccessible relationship or execution evidence makes coverage incomplete. Other authors and older closed issues outside that inventory are not claimed as inspected.

To inspect the whole repository while keeping recovery restricted to `LIGHTHOUSE_MAINTENANCE_ISSUES`, explicitly set `LIGHTHOUSE_HOUSEKEEPING_REPOSITORY=true`. This affects only the daily inspection; the existing recovery scope remains in force.

An operator may retire monitoring of a terminal historical execution after inspecting every attempt and its possible publication effects. Record an unedited owner comment on the report index with one `<!-- lighthouse-housekeeping-reconciliation:{...} -->` marker per request. The JSON requires `schemaVersion: 1`, `repository`, `issue`, `requestCommentId`, `requestId`, `requestDigest`, `workerRunId`, `runAttempt`, `disposition: "retire"`, a nonempty `reason` and an `evidence` array of same-repository issue, PR or execution URLs. IDs and attempt numbers are positive integers; request ID and digest must match the original bot receipt. The native execution must still be terminal at the recorded attempt and predate the owner comment. Edited comments, changed attempts and mismatched bindings cannot reconcile coverage.

Retirement records `owner-retired` alongside the original observation and owner decision in the scan artifact. Unknown outcomes remain unknown. It authorizes no retry, reservation release, publication, merge or lifecycle completion; existing issue blockers and candidate PRs remain actionable. Missing relationships and other unreconciled observations still make coverage incomplete. Deleting or editing the decision makes that historical monitoring incomplete again.

After a repository rename, an old receipt may no longer validate under its current namespace. Inspection reports that receipt as `receipt-invalid` while preserving other observations. To retire its monitoring, add `requestRepository` with the former owner/name and `repositoryId` with the current numeric GitHub repository ID to the owner decision. The former namespace must retain the same owner, the original receipt must validate under that namespace, and both its fetched comment and terminal native run must belong to the current repository. This compatibility applies only to inspection retirement; it cannot authenticate a dispatch or admit recovery under an old name.

For a manual dry-run, dispatch maintenance with `housekeeping: true` and `dry_run: true`. It retains `lighthouse-daily-housekeeping-<attempt>/daily-housekeeping.json` without tracker, reservation or continuation effects; it is not scheduled-operation evidence. Set `dry_run: false` only after activation to update the existing report index. The index preserves owner notes, newer observations and the last complete repository scan. Existing issue-serialized maintenance remains responsible for legal reservation cleanup, bounded recovery and lifecycle completion; resolved dependencies and merged PRs grant no new authority. A daily inspection does not claim those effects succeeded.

The Lighthouse operator can run `node scripts/reconcile-worker-maintenance.mjs --report-index <issue>` to assess actual complete daily coverage independently of half-hour recovery freshness. The daily pointer must match a native run, attempt and complete inspection artifact. Missing, disabled, skipped, partial, inaccessible and overdue coverage remain unhealthy or unconfirmed. A cron expression is not a latency guarantee. Installation, activation, package publication, complete native scans and verified effects require separate evidence; no fleet registration or named pilot is required.

## Typed issue controls

The optional [issue-control SDK](issue-control.md) provides authenticated observation, stage-only Refine/Propose, ordinary comments and explicit continuation of a verified pending question. Install with `--with-issue-control` to enable the existing router's typed entry and capability declaration. Caller-owned credentials and a durable atomic intent journal are required; source receipts distinguish submission, worker admission and validated results. Native actual-user qualification and release remain separate from this source implementation.

## Bounded unattended routes

Install `--with-unattended` explicitly to add fast-forward and test-first hotfix compositions. [Configuration and execution](unattended.md) describes admission, separate model review, regression proof, scope limits, merge delegation and recovery. Existing supervised routes retain their stops. The bounded `lighthouse-unattended-<run>-<attempt>` artifact contains delivery receipts; full engine and check logs are retained separately as `lighthouse-unattended-diagnostics-<run>-<attempt>`.

## Epic delivery contracts

[Epic delivery contracts](epic-delivery.md) define the confirmed greater-than-eight decomposition boundary, shared epic-branch planning and dependency/base/owner-decision eligibility. Use `--with-epic` to install the optional owner-driven serial workflow and completion workers. Configure enforced checks and evidence publication before enabling `LIGHTHOUSE_EPIC_ENABLED`; installation alone does not establish native acceptance.

## References

- [Lifecycle stages](stages.json), [gates](gates.json) and [routes](routes.json): provider-neutral contracts. Native worker compositions are described above; an implementation worker includes planning.
- [Commands](contract.json) and [aliases](command-aliases.json): CLI utilities and agent commands; the configured host exposes aliases.
- [Operator reference](github-actions.md): installation, credentials, receipts, runtime limits, maintenance and recovery.
- [Execution environments](execution-environments.md) and [model profiles](model-profiles.md): optional runtime configuration.
- [Execution cleanup](src/execution-cleanup.md): workspace ownership, interrupted recovery and local retention limits.
- [External host contract](host-contract.md): legacy host integration; enable only one router for the same events.
- [Evidence](commands/evidence.md) and [browser evidence](commands/browser-e2e.md): validation contracts. Missing evidence, unavailable checks and pending review remain separate from success.
- [Scoped memory](commands/memory.md): opt-in host-side SQLite retention and selective recall, independent of worker storage and approval authority.

ProductShape, ArcShape and OpenSpec own their artifacts. Lighthouse supplies delivery contracts and the optional GitHub adapter; the operator supplies runtime and credentials.

### Bounded CI correction

Automatic CI correction uses the existing `apply-review` worker and updates the existing implementation PR. It is disabled unless the adopted `.lighthouse/github.json` explicitly selects issues:

```json
{
  "completion": {
    "postMergeWorkflows": ["ci.yml"],
    "ciRepair": { "enabled": true, "maxAttempts": 2, "issues": [47] }
  }
}
```

Only a failed adopted CI workflow on the current same-repository candidate branch can request correction. The original authenticated implementation receipt must still match the issue, owner answers, write scope and check policy. Diagnostic logs are untrusted input. A changed commit does not reset the two-attempt budget for that PR identity; duplicate CI events and unconfirmed dispatch cannot start another worker. Cancellation, unrelated runs, owner objections and unavailable authority require an explicit stop or no action. Operational interruption retry remains separate.

The host checks local links before publication and runs a declared pinned `markdownlint` command with its adopted style configuration. It does not select a new Markdown style policy for adopters without that command. ProductShape and OpenSpec retain their validators and ownership. A product proposal needing a repair must be validated and published again through its trusted provider path, with a new current-head review binding and the required renewed owner decision; CI correction never rewrites a stale approval or grants merge authority.

The Lighthouse adopter also runs `npx --no-install prodshape citations verify --provider openspec --format json` as an independent implementation check after `npm ci`; its provider version is pinned by the package lock. Missing scope declarations or invalid citations cannot be replaced by a generic green repository check. Other adopters select their applicable provider checks in their own implementation policy.

When GitHub omits a CI completion event, the existing scheduled PR reconciliation detects the latest failed adopted CI for a selected current candidate and signals the same router. The router authenticates the completed CI attempt and original grant before dispatch. A pending PR-workflow approval is distinct from an executed branch check; superseded failures, cancellations and current owner draft holds cannot request correction. This reuses the installed reconciliation schedule and adds no scheduler or lifecycle stage.

For immediate failed-CI continuation, the trusted pinned CI reconciliation job runs with `always()` and invokes `issue-actions.mjs signal-ci-failure` with `LIGHTHOUSE_CI_RESULT` set from its actual failed dependency and `actions: write`. The callback checks the current CI run, attempt, head, failed jobs and selected repository-owned PR before signalling. The router waits for terminal CI and rechecks current authority; the callback itself cannot authorize correction or merge. Lighthouse installs this callback in its own CI; adopters retain ownership of their CI definitions.

For immediate post-merge review, a trusted pinned CI job runs after successful verification on the default branch and invokes `issue-actions.mjs signal-post-merge-review` with `LIGHTHOUSE_CI_RESULT` set from its actual dependency and `actions: write`. It wakes the existing router, which waits for terminal adopted CI and authenticates the exact merge and retained integration. Native completion and explicit signals share dispatch identity. Adopters own this CI callback; scheduled maintenance remains a recovery path.

Automatic continuations select the current default-branch workflow revision while retaining their original router identity. An exact worker revision mismatch fails admission and records the rejected execution. Scoped maintenance can retry a final review once after a documentation-only default-branch advance (excluding product definitions), provided native jobs confirm no agent or publication ran and the accepted head, owner intent, reviews, checks and policy are unchanged. Other changes or uncertain effects require a fresh decision; direct owner workflow references are preserved.

For lifecycle- and structured-behaviour-derived scenarios, test traceability, external evidence verification and stale citations, follow [product-derived verification](product-verification.md). Model coverage, test existence, actual execution and acceptance remain separate evidence.

## License

Lighthouse-authored material in this package is licensed under [Apache-2.0](LICENSE); retain [NOTICE](NOTICE) and the applicable license and attribution when redistributing it. Copied or adapted guidance, workflows, scripts, styles and templates keep those terms. This does not assign a license to unrelated consumer code. External dependencies and integrations retain their own licenses.

## Runner telemetry

The [telemetry contract](telemetry.md) covers collection from first startup, native OpenCode activity, opt-in Claude Code usage metrics, resource observations, hosted workflow artifacts, per-stream replay and optional OTLP export. Independent applications and collectors own presentation. Existing installations adopt the runner wrapper and refreshed workflow projection through their documented update routes.

## Engineering practice evidence

The [practice evidence contract](practice-evidence.md) defines versioned source observations and common cumulative levels. Measurement integrity, native execution, hosting enforcement and current certification remain separate checks.

## Required visual capture coverage

New implementation admissions use visual request version 2. Before requesting visual work, the maintainer commits `.lighthouse/visual-evidence.json` with `schemaVersion: 1` and either `defaults` or `issues` keyed by issue number. Each selected plan has `server: {command, port}` and `required`, an independent list of one to six before/candidate captures. The port is 1024–65535; the server must listen on `0.0.0.0` in its isolated container. For example, an issue entry can contain:

```json
{
  "schemaVersion": 1,
  "issues": {
    "18": {
      "server": {"command": ["node", "server.mjs", "--host", "0.0.0.0", "--port", "4173"], "port": 4173},
      "required": [{
        "id": "items-new-wide",
        "kind": "candidate",
        "view": "/items",
        "route": "/items/",
        "state": "Empty list",
        "viewport": {"width": 1280, "height": 720},
        "appearance": "light",
        "themeSelector": "html",
        "steps": [],
        "assertions": [{"selector": "main", "text": "No items yet"}]
      }]
    }
  }
}
```

Each required identity includes all fields shown above. `appearance` is `light`, `dark`, `system-light` or `system-dark` and sets the browser's preferred color scheme. The required `themeSelector` identifies the product's Lighthouse-themed root; the trusted driver verifies its actual `data-lh-theme` is `light`, `dark` or `system` as declared. This initial route requires that existing UI appearance contract; a preferred browser color scheme alone is insufficient. Use bounded `click`, `select` or `fill` steps with a CSS `selector` and, for selection/input, `value`; assert the product's actual theme attribute or control state when relevant. Assertions require a visible selector and can additionally match an exact `attribute`/`value` or contained `text`. There are at most twelve steps and twelve assertions per capture. Routes stay on the isolated product origin. Declare a matching `before` item for an existing view; the host captures it from the admitted source, and the candidate declares `baseline: existing`. New views instead give a concrete `baselineReason`. Product-specific state and appearance choices remain product-owned.

The host ignores agent-supplied PNGs for version-2 implementation evidence and captures the actual source/candidate snapshots through separate credential-free server and Chromium containers on an internal network. The browser uses a trusted Node/Chromium driver without importing candidate dependencies. Source, styles, scripts, relevant configuration/assets, modes and planning files contribute to the capture-time identity; the publisher compares it against the assessed Git trees before writing. Only exact host-generated OpenSpec scaffold bytes at this issue's metadata path may be inert. Missing required identities, failed browser/state execution, stale inputs or unavailable protected-branch publication prevent complete visual evidence and retain the existing failure handoff/history.

This initial route supports tracked source runnable with the selected image. Ignored dependencies, generated builds, authentication, auxiliary services, remote fonts/assets and additional interaction actions are outside its capture surface. Their absence cannot be reported as a successful capture. Nonvisual implementations can still explain not-applicability when no required plan is admitted. A visual implementation without independently admitted requirements blocks until the maintainer configures them and requests a fresh execution. Read-only planning still uses isolated proposed examples. Earlier requests and receipts remain readable with their original agent-declared provenance. Source implementation, release, workflow adoption, native qualification, visual judgement and owner acceptance remain separate.

## Markdown publication checks

Markdown publication requires the admitted repository's `scripts.markdownlint` in the exact `npx -y markdownlint-cli2@<version>` or `npx --yes markdownlint-cli2@<version>` format. Missing commands now stop publication with an actionable diagnostic. Existing custom commands need an equivalent pinned publication policy; they are never executed as arbitrary shell commands by the publisher. Use `lighthouse reconcile --scope markdown` to preview adoption and a concrete repair. Read `upgrades/markdown.md` in the installed `@juangcarmona/lighthouse` package for configuration support and generated-file ownership.
