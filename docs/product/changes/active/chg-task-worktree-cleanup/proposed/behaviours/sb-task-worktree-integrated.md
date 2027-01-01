---
id: SB-TASK-WORKTREE-INTEGRATED
type: structured-behaviour
title: A safely integrated task worktree is completed
status: draft
illustrates: [UC-IMPLEMENT-CHANGE, BR-TASK-WORKTREE-PRESERVATION]
given:
  - A task worktree and its disposable resources have established ownership.
  - The exact task head has been integrated into the intended target and no changes, active work or dependencies remain.
when: An authorized completion is requested for the task.
then:
  - The task worktree and its proven-owned disposable resources are removed.
  - The result reports the completed cleanup and relevant capacity observations.
  - Shared and persistent resources remain intact.
uses-terms: [TERM-GUARDRAIL, TERM-WORKFLOW-STATE]
---

## Intent

Recover task capacity promptly when cleanup is supported by current evidence.

## Boundaries

A squash merge requires a matching pull request head; the merge commit may differ from that head.
