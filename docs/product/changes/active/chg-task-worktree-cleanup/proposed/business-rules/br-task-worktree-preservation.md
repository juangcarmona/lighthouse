---
id: BR-TASK-WORKTREE-PRESERVATION
type: business-rule
title: Preserve task work when safe completion is uncertain
status: draft
applies-to: [BC-FOUNDATION]
uses-terms: [TERM-GUARDRAIL, TERM-WORKFLOW-STATE]
---

## Rule

Lighthouse MUST remove a task worktree only when it establishes the task's ownership, its integration into the intended target and the absence of local changes, unpublished work, active sessions, locks, mounts and service dependencies. A squash merge MUST be bound to the exact integrated pull request head. A missing, inaccessible or uncertain observation MUST preserve the worktree and identify the reason. The main checkout and other sessions' work MUST NOT be removed.

Task-owned disposable resources MAY be removed only when their ownership and lack of active dependencies are established. Persistent, shared or unknown resources MUST be preserved.

## Rationale

A merged pull request does not by itself prove that local work or host resources are disposable.

## Examples

A merged squash pull request with a head different from the worktree preserves it. A worktree with an active process, an untracked file or unknown ownership is retained for inspection.

## Exceptions

None.
