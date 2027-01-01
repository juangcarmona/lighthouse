---
name: lighthouse-sdlc-review
description: Use after integration to record delivery evidence, findings, follow-up work and process learning for one completed change.
---

# Review

Use [improve-process](../improve-process/SKILL.md) for delivery learning and the audience policy for the result. The command wraps this responsibility; PR candidate review is selected separately when needed.

Close the delivery record and make the next improvement visible.

For human-facing reports, retrospectives or agent-facing instructions, read and apply [the audience policy](../audience-guidance/SKILL.md) before returning the result. Record the pinned method and source revision used.

## Steps

1. Read the change overview, implementation evidence, integration result and review findings.
2. Classify findings as accepted, deferred, fixed or rejected with an owner and follow-up reference.
3. Record the evidence, outcome, useful learning and any product or architecture follow-up.
4. Check the project's final-label policy and the host's current issue/PR observations. Record the intended transition; the trusted publisher applies final labels after validating this result.
5. Return a stage result with `stage: review`, `gate: null`, the review record as output, evidence entries and separate `missingEvidence`, `unavailableChecks` and `pendingReview` arrays without opening another delivery gate.

## Completion

The completed change has a durable review result, classified findings and a clear follow-up owner.

## Task workspace completion

After integration, identify any task-owned Git worktree and disposable resources. The host must verify its authority and the task ownership before cleanup. For a squash merge, verify that the merged pull request targets the intended branch and its exact head matches the worktree HEAD. A merge commit alone does not establish that match.

Before removing a worktree, check for local or untracked work, unpublished commits, locks, active processes, mounts and service dependencies. Check ignored files and task-owned containers and temporary directories. Preserve the main checkout, work owned by another session, persistent or shared resources, and anything with unknown ownership or activity. When authorized and all checks establish safety, use `git worktree remove` without force. Report removed and retained resources and the reason for each retention.

Report space and inode observations, including temporary storage, when the host can obtain them. Respect the host admission state. If the review worker lacks host visibility or authority, report cleanup as pending; do not infer absence from the worker container. Follow any stricter owner instruction before removing existing worktrees.

## Retrospective and continuity

Compare the accepted work item, changed paths, integrated revision and authenticated post-merge checks. Preserve missing and pending evidence. Check instructions affected by the delivered change and report stale or conflicting guidance with file references; an intentional host-specific difference is not drift by itself.

Apply [change continuity](../../change-continuity.md), compare the implementation's retained `instructionReview` with the integrated source and classify unresolved findings with their responsible owner. Product and architecture observations remain separate from approved decisions.

Return `output.retrospective` as Markdown covering what went well, what went wrong, start doing, stop doing and improvement candidates. State when no finding was established. Each proposed improvement identifies the observed failure, supporting evidence, affected owner, smallest useful guard and how to reproduce the failure before checking the correction. Distinguish recurrence across work items from retries of one attempt. Do not invent attention-time or cost measurements. Changes to policy or provider-owned guidance require their own review; this stage only records the finding.

When `request.processGuardReview` is `1`, apply [verified process guards](../../process-guards.md) and return `output.processGuards`. Reuse an existing check where it detects the demonstrated failure. Record a reasoned `no-guard` outcome when no additional recurring control is justified; retain unqualified proposals with their owner in the retrospective.
