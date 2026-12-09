# Visual freshness qualification

The manual [qualification workflow](../../../../.github/workflows/lighthouse-visual-freshness-qualification.yml) exercises the published SDLC 0.31.0 capture and publication pipeline against one exact current Lighthouse revision. It starts only for an original and triggering repository-owner actor on `main`. General automation can remain disabled.

The self-hosted capture job needs the operator's existing `LIGHTHOUSE_ENGINE_CONFIG`, its available immutable implementation image, non-root UID, Docker access and admitted runner. The operator owns any admission pause. The workflow never changes that pause, registers a runner, mounts a provider authentication volume or invokes a model. Each product and browser container has CPU, memory, process and swap bounds; the two containers share only an internal network. Capture and write-capable publication run in separate jobs.

After reviewing and merging the workflow, dispatch one run:

```sh
gh workflow run lighthouse-visual-freshness-qualification.yml --repo juangcarmona/lighthouse --ref main
```

The producer checks published package integrity and source identity, runs labeled producer/publisher fixtures, and captures paired source-before and candidate views of the current gallery. The named coverage is the open dialog with its title focused in light appearance at 1440 × 1000 and dark appearance at 390 × 844. Both snapshots use the same admitted revision; this qualifies the evidence pipeline rather than representing an application change.

Real browser negatives refuse the wrong appearance and a missing required state. A further capture changes the gallery CSS after rendering and must be rejected by the producer's input-identity check. The complete tracked source inventory binds the captures to the candidate tree. Ownership journals and a separate interruption-recovery step retain cleanup evidence; unknown ownership or remaining resources fail the run.

The hosted publisher rechecks the owner, run, attempt, current default branch, candidate tree, package identity, required coverage, PNG bytes and source-at-capture bindings. It uses the existing protected evidence branch and immutable `visual/issue-781/runs/<run>/attempt-<attempt>/` publication. Failed capture or cleanup prevents publication. JSON receipts, PNGs and publication proof are retained as separate Actions artifacts for 90 days.

The result qualifies only the named published capture and publication path at its observed revision. Model-worker execution, human visual approval, user acceptance and the historical epic's child or aggregate acceptance remain separate. Missing original receipts in #773/#780 stay unavailable; a new qualification neither repairs those receipts nor marks those issues complete.
