---
id: FR-TASK-WORKTREE-COMPLETION
type: functional-requirement
title: Complete proven-owned integrated task worktrees safely
status: draft
derived-from: [UC-IMPLEMENT-CHANGE, BR-TASK-WORKTREE-PRESERVATION, BR-FAIL-CLOSED]
verification:
  - scenario: A proven-owned worktree with a verified integrated head and no remaining changes or dependencies is removed along with its proven-owned disposable resources.
  - scenario: A mismatch, active work, unavailable host observation or unknown ownership preserves the worktree and reports the reason.
uses-terms: [TERM-GUARDRAIL, TERM-WORKFLOW-STATE]
---

## Requirement

Lighthouse MUST support completion of task-owned worktrees after verified integration, including squash merges whose integrated pull request head exactly matches the task worktree. Completion MUST enforce BR-TASK-WORKTREE-PRESERVATION and report the observed result, preserved resources and reasons. It MUST account for storage space and inodes and respect the host's admission state.

## Rationale

An adopter needs a repeatable completion path that reclaims task resources while preserving work whenever the evidence is insufficient.
